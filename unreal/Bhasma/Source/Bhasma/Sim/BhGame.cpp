#include "BhGame.h"
#include <algorithm>

namespace bh {

// ============================ data ============================
void Track::sample(double time, V3* out) const {
	int i0 = 0, i1 = n - 1; // the two samples around `time`
	while (i1 - i0 > 1) { const int mid = (i0 + i1) / 2; if (t[size_t(mid)] <= time) i0 = mid; else i1 = mid; }
	const double u = i1 > i0 ? clampd((time - t[size_t(i0)]) / (t[size_t(i1)] - t[size_t(i0)]), 0, 1) : 0;
	const size_t p = size_t(i0) * 3, q = size_t(i1) * 3;
	for (int k = 0; k < TP_count; k++) {
		const std::vector<double>& a = pts[k];
		out[k] = V3(a[p] + (a[q] - a[p]) * u, a[p + 1] + (a[q + 1] - a[p + 1]) * u, a[p + 2] + (a[q + 2] - a[p + 2]) * u);
	}
}

static void rigToWorld(const Track* tr, double t, const V3& pos, double yaw, V3* out) {
	if (!tr) return;
	const double c = std::cos(yaw), s = std::sin(yaw);
	V3 local[TP_count];
	tr->sample(t, local);
	for (int k = 0; k < TP_count; k++) out[k] = V3(pos.x + local[k].x * c + local[k].z * s, pos.y + local[k].y, pos.z - local[k].x * s + local[k].z * c);
}

static std::pair<double, double> pairOf(const Json& a) { return std::make_pair(a[size_t(0)].n(), a[size_t(1)].n()); }
static TextPair textPair(const Json& a) { return TextPair{ a[size_t(0)].s(), a[size_t(1)].s() }; }

bool GameData::load(const Json& jl, const Json& jc, const Json& js, const Json& jt, std::string* err) {
	if (!level.load(jl, err)) return false;
	// weapon and hand tracks
	static const char* const names[TP_count] = { "wBase", "wTip", "handR", "handL", "lTip", "chestPos", "headPos" };
	for (const auto& kv : js["kinds"].obj) {
		RigTracks& r = rigs[kv.first];
		r.scale = kv.second["scale"].n(1); r.weaponLen = kv.second["weaponLen"].n();
		for (const auto& cv : kv.second["clips"].obj) {
			Track& tr = r.clips[cv.first];
			tr.n = int(cv.second["n"].n());
			for (const Json& v : cv.second["t"].arr) tr.t.push_back(v.n());
			if (tr.n < 1 || tr.t.size() != size_t(tr.n)) { if (err) *err = "sweeps.json: bad sample times in " + kv.first + "/" + cv.first; return false; }
			for (int k = 0; k < TP_count; k++) {
				const Json& a = cv.second[names[k]];
				tr.pts[k].reserve(a.arr.size());
				for (const Json& v : a.arr) tr.pts[k].push_back(v.n());
				if (tr.n < 1 || tr.pts[k].size() != size_t(tr.n) * 3) { if (err) *err = "sweeps.json: bad track " + kv.first + "/" + cv.first; return false; }
			}
		}
	}
	const RigTracks* pr = rigs.count("player") ? &rigs["player"] : nullptr;
	if (!pr) { if (err) *err = "sweeps.json: no player tracks"; return false; }
	pBase = pr->find("base"); pGuard = pr->find("GUARD"); pRoll = pr->find("ROLL"); pBack = pr->find("BACK"); pHeal = pr->find("HEAL"); pStag = pr->find("STAG");
	pGBreak = pr->find("GBREAK"); pKd = pr->find("KD"); pDeath = pr->find("DEATH"); pRest = pr->find("REST"); pKindle = pr->find("KINDLE"); pWake = pr->find("WAKE");
	if (!pBase || !pGuard || !pRoll || !pBack || !pHeal || !pStag || !pGBreak || !pKd || !pDeath || !pRest || !pKindle || !pWake) { if (err) *err = "sweeps.json: a player clip is missing"; return false; }

	// player tables
	const Json& p = jc["player"];
	pRadius = p["radius"].n(); pHeight = p["height"].n(); pMaxHp = p["maxHp"].n(); pMaxStam = p["maxStam"].n(); pSomaMax = int(p["somaMax"].n());
	walk = p["speeds"]["walk"].n(); run = p["speeds"]["run"].n(); sprint = p["speeds"]["sprint"].n();
	const auto rollOf = [](const Json& r) { RollDef d; d.dur = r["dur"].n(); d.iframe0 = r["iframe"][size_t(0)].n(); d.iframe1 = r["iframe"][size_t(1)].n(); d.cancel = r["cancel"].n(); d.stam = r["stam"].n(); d.dist = r["dist"].n(); return d; };
	roll = rollOf(p["roll"]); back = rollOf(p["backstep"]);
	for (const auto& kv : p["attacks"].obj) {
		const Json& a = kv.second; PlayerAttack o;
		o.name = kv.first; o.clip = a["clip"].s(); o.next = a["next"].s();
		o.dur = a["dur"].n(); o.active0 = a["active"][size_t(0)].n(); o.active1 = a["active"][size_t(1)].n(); o.combo = a["combo"].n(); o.cancel = a["cancel"].n();
		o.stam = a["stam"].n(); o.dmg = a["dmg"].n(); o.poise = a["poise"].n(); o.hitstop = a["hitstop"].n(); o.kb = a["kb"].n(); o.heavy = a["heavy"].truthy();
		o.lunge0 = a["lunge"][size_t(0)].n(); o.lunge1 = a["lunge"][size_t(1)].n(); o.lungeDist = a["lunge"][size_t(2)].n();
		o.track = pr->find(o.clip);
		if (!o.track) { if (err) *err = "no track for player attack " + o.name; return false; }
		attacks[o.name] = o;
	}
	if (!attacks.count("light1") || !attacks.count("heavy") || !attacks.count("run")) { if (err) *err = "combat.json: player attacks missing"; return false; }

	// enemy tables
	for (const auto& kv : jc["enemies"].obj) {
		const Json& e = kv.second; EnemyDef d;
		d.kind = kv.first; d.rig = e["rig"].s(); d.name = e["name"].s();
		d.hp = e["hp"].n(); d.speed = e["speed"].n(); d.walk = e["walk"].n(); d.turn = e["turn"].n(); d.radius = e["radius"].n(); d.aggro = e["aggro"].n();
		d.poise = e["poise"].n(); d.tejas = e["tejas"].n(); d.circle0 = e["circle"][size_t(0)].n(); d.circle1 = e["circle"][size_t(1)].n(); d.hitR = e["hitR"].n();
		d.guard = e["guard"].n(); d.height = e["height"].n(); d.scale = e["scale"].n(1);
		d.bounce = e["bounce"].truthy(); d.stationary = e["stationary"].truthy(); d.heavy = e["heavy"].truthy(); d.boss = e["boss"].truthy();
		if (!d.boss && level.tierHp != 1) d.hp = std::floor(d.hp * level.tierHp + 0.5); // a later level's foes are tougher (enemies.js: Math.round)
		if (!rigs.count(d.rig)) { if (err) *err = "no tracks for rig " + d.rig; return false; }
		d.tracks = &rigs[d.rig];
		d.trBase = d.tracks->find("base"); d.trKneel = d.tracks->find("kneel"); d.trStag = d.tracks->find("stag"); d.trBroken = d.tracks->find("broken"); d.trDeath = d.tracks->find("death");
		d.trSit = d.tracks->find("sit"); d.trRise = d.tracks->find("rise"); d.trRoar = d.tracks->find("roar"); d.trStun = d.tracks->find("stun");
		if (!d.trBase || !d.trStag || !d.trDeath) { if (err) *err = "rig " + d.rig + " lacks base, stag or death"; return false; }
		for (const Json& a : e["attacks"].arr) {
			EnemyAttack o;
			o.id = a["id"].s(); o.dur = a["dur"].n(); o.dmg = a["dmg"].n(); o.range = a["range"].n(); o.track = a["track"].n(); o.w = a["w"].n();
			o.hasStam = a.has("stam"); o.stam = a["stam"].n(); o.hasKb = a.has("kb"); o.kb = a["kb"].n();
			o.hasMin = a.has("min"); o.minRange = a["min"].n();
			o.hasTrack2 = a.has("track2"); o.track2a = a["track2"][size_t(0)].n(); o.track2b = a["track2"][size_t(1)].n();
			o.hasTrack3 = a.has("track3"); o.track3a = a["track3"][size_t(0)].n(); o.track3b = a["track3"][size_t(1)].n();
			o.hasSpin = a.has("spin"); o.spin0 = a["spin"][size_t(0)].n(); o.spin1 = a["spin"][size_t(1)].n(); o.spinAngle = a["spin"][size_t(2)].n();
			for (const Json& b : a["bolts"].arr) o.bolts.push_back(b.n());
			o.cdLo = a["cd"][size_t(0)].n(); o.cdHi = a["cd"][size_t(1)].n();
			o.shootAt = a["shootAt"].n(); o.wave = a["wave"].n();
			o.hasLeap = a.has("leap"); o.leap0 = a["leap"][size_t(0)].n(); o.leap1 = a["leap"][size_t(1)].n();
			o.hasAir = a.has("air"); o.air0 = a["air"][size_t(0)].n(); o.air1 = a["air"][size_t(1)].n();
			o.heavyHit = a["heavyHit"].truthy(); o.closeOnly = a["close"].truthy(); o.phase = int(a["phase"].n());
			for (const Json& w : a["act"].arr) o.act.push_back(pairOf(w));
			for (const Json& l : a["lunge"].arr) o.lunge.push_back(Lunge{ l[size_t(0)].n(), l[size_t(1)].n(), l[size_t(2)].n() });
			for (const Json& h : a["hands"].arr) o.hands += h.s().empty() ? 'R' : h.s()[0];
			if (a.has("aoe")) {
				const Json& x = a["aoe"]; o.hasAoe = true;
				o.aoe.t = x["t"].n(); o.aoe.r = x["r"].n(); o.aoe.dmg = x["dmg"].n(); o.aoe.stam = x["stam"].n(); o.aoe.kb = x["kb"].n();
				o.aoe.atTip = x["at"].s() == "tip"; o.aoe.heavyHit = x["heavyHit"].truthy();
			}
			o.clip = d.tracks->find(o.id);
			if (!o.clip) { if (err) *err = "no track for " + d.kind + "/" + o.id; return false; }
			d.attacks.push_back(o);
		}
		enemies[d.kind] = d;
	}
	for (const SpawnDef& s : level.spawns) if (!enemies.count(s.kind)) { if (err) *err = "spawn of unknown kind " + s.kind; return false; }

	// text: the level's own words, then what every level shares
	const Json& lt = jl["text"];
	for (const Json& a : lt["areas"].arr) areas.push_back(textPair(a));
	bigSlain = textPair(lt["slain"]); bossKn = lt["bossKn"].s(); phase2Hint = lt["phase2"].s();
	for (const Json& h : lt["hints"].arr) hints.push_back(HintDef{ h["x"].n(), h["z"].n(), h["r"].n(), h["t"].s() });
	endText = TextPair{ lt["end"]["kn"].s(), lt["end"]["title"].s() }; endLore = lt["end"]["lore"].s();
	bigKindled = textPair(jt["big"]["kindled"]); bigDeath = textPair(jt["big"]["death"]);
	titleText = TextPair{ jt["title"]["kn"].s(), jt["title"]["h1"].s() };
	pauseText = TextPair{ jt["pause"]["kn"].s(), jt["pause"]["h2"].s() };
	for (const Json& l : jt["levels"].arr) levels.push_back(LevelName{ int(l["id"].n()), l["num"].s(), l["kn"].s(), l["name"].s(), l["lore"].s() });
	for (size_t i = 0; i + 1 < levels.size(); i++) if (levels[i].id == level.id) nextLevel = levels[i + 1].id;
	if (areas.size() != 3) { if (err) *err = "level.json: expected three area names"; return false; }
	if (!enemies.count(level.bossKind) || !enemies[level.bossKind].boss) { if (err) *err = "level.json: boss kind " + level.bossKind + " is not a boss in combat.json"; return false; }
	// the flow and the bot count on a boss and on at least one fire
	bool bossSpawn = false;
	for (const SpawnDef& s : level.spawns) if (s.kind == level.bossKind) bossSpawn = true;
	if (!bossSpawn) { if (err) *err = "level.json: the boss has no spawn"; return false; }
	if (level.shrines.empty()) { if (err) *err = "level.json: no fires"; return false; }
	return true;
}

// ============================ player ============================
Player::Player(World& world) : w(world) {
	const GameData& d = w.data;
	radius = d.pRadius; height = d.pHeight; maxHp = hp = d.pMaxHp; maxStam = stam = d.pMaxStam; somaMax = soma = d.pSomaMax;
	pos = V3(0, 0, 5.5);
	pos.y = w.level.height(pos.x, pos.z);
	state = PState::Wake;
	track = d.pWake;
}

bool Player::isInvulnerable() const {
	if (invuln > 0 || dead || state == PState::Rest || state == PState::Wake) return true;
	if (state == PState::Roll) return t >= rollDef->iframe0 && t <= rollDef->iframe1;
	return false;
}

void Player::setState(PState s) { state = s; t = 0; }

void Player::startRoll(double mx, double mz) {
	const double mag = std::hypot(mx, mz);
	if (mag > 0.25) { rollDef = &w.data.roll; rollDir = V3(mx / mag, 0, mz / mag); yaw = yawOf(mx, mz); }
	else { rollDef = &w.data.back; rollDir = V3(-std::sin(yaw), 0, -std::cos(yaw)); }
	setState(PState::Roll);
	backstep = rollDef == &w.data.back;
	spend(rollDef->stam); stats.rolls++;
	buf = 0;
}

void Player::startAttack(unsigned kind, double mx, double mz) {
	const std::map<std::string, PlayerAttack>& T = w.data.attacks;
	std::string name;
	if (kind == A_heavy) name = "heavy";
	else if (sprinting && state == PState::Move) name = "run"; // as in the web game, sprinting is always false here
	else if (!lastAtk.empty() && lastAtkT < 0.5 && !T.at(lastAtk).next.empty() && lastAtk != "heavy") name = T.at(lastAtk).next;
	else name = "light1";
	const PlayerAttack& A = T.at(name);
	atk = &A; atkName = name;
	// aim: lock target > stick direction > nearest enemy in front (soft magnetism)
	if (Enemy* lk = w.lock) yaw = yawOf(lk->pos.x - pos.x, lk->pos.z - pos.z);
	else {
		if (std::hypot(mx, mz) > 0.3) yaw = yawOf(mx, mz);
		Enemy* best = nullptr; double bs = 0.5;
		for (const auto& ep : w.enemies) {
			Enemy& e = *ep;
			if (e.dead || !e.active) continue;
			const double dx = e.pos.x - pos.x, dz = e.pos.z - pos.z, d = std::hypot(dx, dz);
			if (d > 3.6 + e.radius || std::fabs(e.pos.y - pos.y) > 1.6) continue;
			const double dot = (dx * std::sin(yaw) + dz * std::cos(yaw)) / (d != 0 ? d : 1);
			const double sc = dot - d * 0.06;
			if (dot > 0.35 && sc > bs) { bs = sc; best = &e; }
		}
		if (best) yaw = yawOf(best->pos.x - pos.x, best->pos.z - pos.z);
	}
	aimYaw = yaw;
	spend(A.stam);
	hitSet.clear(); hadPrev = false;
	setState(PState::Attack);
	buf = 0;
}

void Player::startHeal() {
	buf = 0;
	if (soma <= 0) { w.emit(GameEvent::DeniedSoma, pos); return; }
	healed = false; setState(PState::Heal);
}

void Player::startScripted(PState s, std::function<void()> done) { onDone = std::move(done); vel = V3(); setState(s); }

HitRes Player::takeHit(const HitInfo& h) {
	if (dead) return HitRes::None;
	if (isInvulnerable()) {
		if (state == PState::Roll && !dodgeFlag) { dodgeFlag = true; stats.dodged++; }
		return HitRes::Dodged;
	}
	const double fx = std::sin(yaw), fz = std::cos(yaw);
	const bool frontal = -(h.dir.x * fx + h.dir.z * fz) > 0.2;
	if (guarding && frontal && !h.unblockable && (state == PState::Move || state == PState::BlockHit)) {
		stats.blocked++;
		stam -= h.hasStam ? h.stam : h.dmg * 1.1; stamDelay = 0.7;
		w.emit(GameEvent::Blocked, rig[TP_handL]);
		w.shake(0.22); w.hitstop(0.05); w.rumble(0.5, 0.3, 90);
		vel += h.dir * ((h.hasKb && h.kb != 0 ? h.kb : 3.0) * 0.75);
		if (stam <= 0) {
			stam = 0; guarding = false; sprintLock = true;
			w.emit(GameEvent::GuardBreak, pos); w.shake(0.4); setState(PState::GBreak); invuln = 0;
			return HitRes::Broken;
		}
		state = PState::BlockHit; t = 0;
		return HitRes::Blocked;
	}
	hp -= h.dmg; stats.hitsTaken++;
	w.shake(h.heavy ? 0.6 : 0.4); w.hitstop(h.heavy ? 0.13 : 0.09);
	w.rumble(0.9, 0.9, h.heavy ? 260 : 170);
	w.emit(GameEvent::PlayerHit, rig[TP_chest], h.heavy ? 1 : 0, h.dmg);
	flash = 0.7;
	vel = h.dir * (h.hasKb ? h.kb : 4.0); vel.y = 0;
	atk = nullptr; buf = 0; lastAtk.clear();
	if (hp <= 0) { hp = 0; die(); return HitRes::Dead; }
	if (h.heavy) { yaw = yawOf(-h.dir.x, -h.dir.z); setState(PState::Kd); invuln = 1.25; }
	else { setState(PState::Stagger); invuln = 0.3; }
	return HitRes::Hit;
}

void Player::die() { dead = true; setState(PState::Dead); vel = V3(); w.onPlayerDeath(); }

void Player::revive(double x, double z, double yawIn) {
	dead = false; hp = maxHp; stam = maxStam; soma = somaMax;
	pos = V3(x, w.level.height(x, z), z); vel = V3(); yaw = yawIn;
	setState(PState::Move); invuln = 0.5; buf = 0;
}

void Player::update(double dt, const Input& inp) {
	const Level& lv = w.level;
	const GameData& D = w.data;
	t += dt; lastAtkT += dt;
	invuln = maxd(0, invuln - dt);
	if (dead) { vel = vel * std::exp(-8 * dt); animate(dt); return; }

	for (const unsigned a : { unsigned(A_dodge), unsigned(A_light), unsigned(A_heavy), unsigned(A_heal) }) if (inp.pressed & a) { buf = a; bufT = 0.42; }
	bufT -= dt; if (bufT <= 0) buf = 0;

	const double cy = w.cam.yaw, fx = std::sin(cy), fz = std::cos(cy);
	const double mx = fx * inp.moveY - fz * inp.moveX, mz = fz * inp.moveY + fx * inp.moveX;
	const double mag = mind(1, std::hypot(mx, mz));
	Enemy* lk = w.lock;
	sprinting = false;
	bool regen = false;

	const auto act = [&]() -> bool { // consume a buffered action if possible; true if the state changed
		if (!buf) return false;
		const unsigned b = buf;
		if (b == A_heal) { startHeal(); return state == PState::Heal; }
		if (stam <= 0) { if (!denied) { w.emit(GameEvent::DeniedStamina, pos); denied = true; } return false; }
		if (b == A_dodge) { startRoll(mx, mz); return true; }
		if (b == A_light || b == A_heavy) { startAttack(b, mx, mz); return true; }
		return false;
	};
	if (!buf) denied = false;

	switch (state) {
	case PState::Move:
	case PState::BlockHit: {
		if (state == PState::BlockHit && t > 0.22) state = PState::Move;
		if (state == PState::Move && act()) break;
		guarding = inp.block && stam > 0;
		if (!inp.sprint) sprintLock = false;
		sprinting = inp.sprint && mag > 0.5 && !guarding && !sprintLock && stam > 0;
		double sp = mag > 0.55 ? D.run : D.walk * maxd(mag / 0.55, 0);
		if (sprinting) { sp = D.sprint; stam -= 11 * dt; stamDelay = 0.35; if (stam <= 0) { stam = 0; sprintLock = true; } }
		if (guarding) sp = mind(sp, 2.5);
		if (lk && !sprinting) sp = mind(sp, 3.9);
		const double tx = mag > 0.05 ? (mx / mag) * sp : 0, tz = mag > 0.05 ? (mz / mag) * sp : 0;
		const double k = 1 - std::exp(-(mag > 0.05 ? 15.0 : 11.0) * dt);
		vel.x += (tx - vel.x) * k; vel.z += (tz - vel.z) * k;
		if (lk && !sprinting) yaw = turnToward(yaw, yawOf(lk->pos.x - pos.x, lk->pos.z - pos.z), 13 * dt);
		else if (mag > 0.1) yaw = turnToward(yaw, yawOf(mx, mz), (sprinting ? 9.0 : 13.0) * dt);
		regen = !sprinting;
		break;
	}
	case PState::Roll: {
		const RollDef& R = *rollDef; const double u = t / R.dur;
		const double sp = (R.dist / R.dur) * (u < 0.7 ? 1.32 : 1.32 * maxd(0, 1 - (u - 0.7) / 0.3) * 0.8 + 0.25);
		vel.x = rollDir.x * sp; vel.z = rollDir.z * sp;
		if (t >= R.cancel && act()) break;
		if (t >= R.dur) { dodgeFlag = false; setState(PState::Move); }
		break;
	}
	case PState::Attack: {
		const PlayerAttack& A = *atk;
		// slight steering during the wind-up, none once the blade is live
		if (t < A.active0) {
			double ty = aimYaw;
			if (lk) ty = yawOf(lk->pos.x - pos.x, lk->pos.z - pos.z); else if (mag > 0.3) ty = yawOf(mx, mz);
			yaw = turnToward(yaw, ty, (lk ? 9.0 : 5.0) * dt);
		}
		double sp = 0;
		if (t >= A.lunge0 && t <= A.lunge1) { const double u = (t - A.lunge0) / (A.lunge1 - A.lunge0); sp = (A.lungeDist / (A.lunge1 - A.lunge0)) * std::sin(u * kPi) * 1.571; }
		// don't lunge through the thing you're hitting
		if (sp > 0) for (const auto& ep : w.enemies) {
			const Enemy& e = *ep;
			if (e.dead || !e.active) continue;
			const double dx = e.pos.x - pos.x, dz = e.pos.z - pos.z, d = std::hypot(dx, dz);
			if (d < e.radius + radius + 0.75 && (dx * std::sin(yaw) + dz * std::cos(yaw)) > 0) sp *= sat((d - e.radius - radius - 0.25) / 0.5);
		}
		vel.x = std::sin(yaw) * sp; vel.z = std::cos(yaw) * sp;
		if (t >= A.combo && buf && (buf == A_light || buf == A_heavy || buf == A_dodge)) {
			lastAtk = atkName; lastAtkT = 0;
			if (act()) break;
		}
		if (t >= A.cancel && mag > 0.3) { lastAtk = atkName; lastAtkT = 0; setState(PState::Move); break; }
		if (t >= A.dur) { lastAtk = atkName; lastAtkT = 0.2; setState(PState::Move); }
		break;
	}
	case PState::Heal: {
		const double sp = mag > 0.05 ? 1.25 : 0, k = 1 - std::exp(-10 * dt);
		vel.x += ((mag > 0.05 ? mx / mag : 0) * sp - vel.x) * k; vel.z += ((mag > 0.05 ? mz / mag : 0) * sp - vel.z) * k;
		if (lk) yaw = turnToward(yaw, yawOf(lk->pos.x - pos.x, lk->pos.z - pos.z), 8 * dt);
		if (!healed && t > 0.52) { healed = true; soma--; healLeft = 48 + level * 2; }
		if (healed && healLeft > 0) { const double h = mind(healLeft, 110 * dt); healLeft -= h; hp = mind(maxHp, hp + h); }
		if (t > 1.2 && buf == A_dodge && stam > 0) { startRoll(mx, mz); break; }
		if (t >= 1.45) setState(PState::Move);
		break;
	}
	case PState::Stagger: brake(dt, 7); if (t >= 0.5) setState(PState::Move); break;
	case PState::GBreak: brake(dt, 6); if (t >= 1.0) setState(PState::Move); break;
	case PState::Kd:
		brake(dt, 4.5);
		if (t >= 1.1 && buf == A_dodge && stam > 0) { startRoll(mx, mz); break; }
		if (t >= 1.4) setState(PState::Move);
		break;
	case PState::Rest: case PState::Kindle: case PState::Wake: {
		brake(dt, 12); regen = true;
		const double dur = state == PState::Rest ? 2.5 : state == PState::Kindle ? 1.35 : 3.6;
		if (t >= dur) { std::function<void()> cb = std::move(onDone); onDone = nullptr; setState(PState::Move); if (cb) cb(); }
		break;
	}
	case PState::Dead: break;
	}

	// stamina
	stamDelay -= dt;
	if (regen && stamDelay <= 0) stam = mind(maxStam, stam + (guarding ? 14.0 : 46.0) * dt);
	if (state != PState::Move && state != PState::BlockHit) guarding = false;

	// integrate + collide
	const double px = pos.x, pz = pos.z;
	pos.x += vel.x * dt; pos.z += vel.z * dt;
	for (const auto& ep : w.enemies) {
		const Enemy& e = *ep;
		if (e.dead || !e.active || e.airborne) continue;
		const double dx = pos.x - e.pos.x, dz = pos.z - e.pos.z, m = radius + e.radius, d2 = dx * dx + dz * dz;
		if (d2 < m * m && std::fabs(e.pos.y - pos.y) < 1.5) {
			const double q = std::sqrt(d2), d = q != 0 ? q : 1e-3, push = (m - d) * (e.def.heavy ? 1.0 : 0.6);
			pos.x += dx / d * push; pos.z += dz / d * push;
		}
	}
	lv.resolve(pos.x, pos.z, radius);
	const double gy = lv.height(pos.x, pos.z);
	groundY = gy; pos.y = dampd(pos.y, gy, 22, dt);
	moved = std::hypot(pos.x - px, pos.z - pz);

	animate(dt);
	if (state == PState::Attack) hits();
	else hadPrev = false;
}

void Player::hits() {
	const PlayerAttack& A = *atk;
	const bool live = t >= A.active0 && t <= A.active1;
	const V3 wBase = rig[TP_wBase], wTip = rig[TP_wTip];
	if (live && hadPrev) {
		for (const auto& ep : w.enemies) {
			Enemy& e = *ep;
			if (e.dead || !e.active || std::find(hitSet.begin(), hitSet.end(), &e) != hitSet.end()) continue;
			if (e.pos.distSqTo(pos) > (4 + e.radius) * (4 + e.radius)) continue;
			const V3 e0(e.pos.x, e.pos.y + 0.2, e.pos.z), e1(e.pos.x, e.pos.y + e.height, e.pos.z);
			bool hit = false; V3 at;
			for (int k = 1; k <= 4 && !hit; k++) {
				const double u = k / 4.0;
				if (segSegDist(V3::lerp(prevBase, wBase, u), V3::lerp(prevTip, wTip, u), e0, e1, &at) < e.radius + 0.2) hit = true;
			}
			if (!hit) continue;
			hitSet.push_back(&e); stats.hitsDealt++;
			HitInfo h; h.dmg = A.dmg * dmgMul; h.poise = A.poise; h.kb = A.kb; h.hasKb = true; h.heavy = A.heavy; h.point = at;
			h.dir = V3(e.pos.x - pos.x, 0, e.pos.z - pos.z).normalized();
			const HitRes res = e.takeHit(h);
			w.hitstop(res == HitRes::Blocked ? 0.05 : A.hitstop); w.shake(A.heavy ? 0.42 : 0.2);
			w.rumble(A.heavy ? 0.9 : 0.5, A.heavy ? 0.8 : 0.3, A.heavy ? 150 : 80);
			w.cam.punch(A.heavy ? 1 : 0.5);
		}
	}
	prevBase = wBase; prevTip = wTip; hadPrev = true;
}

void Player::animate(double dt) {
	const GameData& D = w.data;
	guardK = dampd(guardK, guarding ? 1 : 0, 16, dt);
	flash = maxd(0, flash - dt * 7);
	const Track* tr = D.pBase; double tt = t;
	switch (state) {
	case PState::Move: case PState::BlockHit: tr = guarding ? D.pGuard : D.pBase; tt = 0; break;
	case PState::Roll: tr = backstep ? D.pBack : D.pRoll; break;
	case PState::Attack: tr = atk ? atk->track : D.pBase; break;
	case PState::Heal: tr = D.pHeal; break;
	case PState::Stagger: tr = D.pStag; break;
	case PState::GBreak: tr = D.pGBreak; break;
	case PState::Kd: tr = D.pKd; break;
	case PState::Dead: tr = D.pDeath; break;
	case PState::Rest: tr = D.pRest; break;
	case PState::Kindle: tr = D.pKindle; break;
	case PState::Wake: tr = D.pWake; break;
	}
	track = tr; trackT = tt;
	rigToWorld(tr, tt, pos, yaw, rig);
}

// ============================ enemies ============================
Enemy::Enemy(World& world, const EnemyDef& d, const SpawnDef& s) : w(world), def(d), spawn(s), kind(d.kind) {
	radius = d.radius; height = d.height;
	dmgK = d.boss ? 1 : w.level.tierDmg;
	strafe = w.rnd() < 0.5 ? 1 : -1;
}

void Enemy::reset() {
	pos = V3(spawn.x, w.level.height(spawn.x, spawn.z), spawn.z); yaw = spawn.yaw;
	vel = V3(); knock = V3();
	hp = def.hp; poise = def.poise; guardHp = def.guard; poiseT = 0;
	state = EState::Idle; t = 0; ts = 1; dead = false; gone = false; aggro = false; active = false;
	cd = w.rnd(0.2, 0.7); cur = nullptr; next = nullptr; pickT = 0; hasToken = false; airborne = false;
	stuckT = 0; sideT = 0; strafeT = w.rnd(1, 3);
	phase = 1; stunned = false; shrink = 1;
	w.tokenDel(this);
	animate();
}

void Enemy::release() { if (hasToken) { w.tokenDel(this); hasToken = false; } }

void Enemy::alert(bool) {
	if (aggro || dead) return;
	aggro = true; setState(EState::Alert);
	for (const auto& ep : w.enemies) {
		Enemy& e = *ep;
		if (&e != this && !e.dead && !e.aggro && e.spawn.hasGroup && spawn.hasGroup && e.spawn.group == spawn.group) { e.alertSoon = 0.25 + w.rnd() * 0.5; e.hasAlertSoon = true; }
	}
}

const EnemyAttack* Enemy::pick(double dist) {
	std::vector<std::pair<const EnemyAttack*, double>> opts;
	for (const EnemyAttack& A : def.attacks) {
		if (A.phase && phase < A.phase) continue;
		if (A.hasMin && (dist < A.minRange || dist > A.range)) continue;
		double wt = A.w;
		if (A.closeOnly) wt = dist < A.range ? 3.5 : 0;
		if (A.id == "wave" || A.id == "bolts") wt = 2.6;
		if (A.id == lastId) wt *= 0.45;
		if (wt > 0) opts.emplace_back(&A, wt);
	}
	if (opts.empty()) return &def.attacks[0];
	double tot = 0; for (const auto& o : opts) tot += o.second;
	double r = w.rnd() * tot;
	for (const auto& o : opts) { r -= o.second; if (r <= 0) return o.first; }
	return opts[0].first;
}

void Enemy::startAttack(const EnemyAttack& A, double dist) {
	cur = &A; lastId = A.id; next = nullptr; atkSeq++;
	hitDone.assign(A.act.size(), 0); evBolt.assign(A.bolts.size(), 0); evShoot = evWave = evAoe = false;
	hadPrev = false;
	if (A.hasLeap) leapDist = clampd(dist - (def.boss ? 2.2 : 1.3), 0.5, def.boss ? 15 : 6.5);
	if (!def.boss && !hasToken) { w.tokenAdd(this); hasToken = true; }
	setState(EState::Attack);
}

HitRes Enemy::takeHit(const HitInfo& hIn) {
	if (dead || gone) return HitRes::None;
	if (invulnerable) return HitRes::Blocked;
	HitInfo h = hIn;
	if (!aggro) { aggro = true; h.dmg *= 1.6; h.poise = 999; }
	// shield guard (sentinel): frontal hits are absorbed until the guard breaks
	if (def.guard > 0 && guardHp > 0 && (state == EState::Fight || state == EState::Alert || state == EState::Idle)) {
		const bool frontal = -(h.dir.x * std::sin(yaw) + h.dir.z * std::cos(yaw)) > 0.25;
		if (frontal) {
			guardHp -= h.poise;
			w.emit(GameEvent::Blocked, h.point);
			knock += h.dir * (h.kb * 0.5);
			if (guardHp <= 0) { release(); setState(EState::Broken); w.emit(GameEvent::GuardBreak, pos); poise = def.poise; }
			else { hp -= h.dmg * 0.15; blockJolt = 1; }
			if (hp > 0) return HitRes::Blocked;
		}
	}
	const double dmg = h.dmg * (state == EState::Broken || stunned ? 1.3 : 1.0) * dmgTaken;
	hp -= dmg; if (!stunned && state != EState::Broken) poise -= h.poise; poiseT = 4;
	flash = 1;
	w.emit(GameEvent::EnemyHit, h.point, h.heavy ? 1 : 0, dmg);
	knock += h.dir * (h.kb * (def.boss ? 0.12 : def.heavy ? 0.35 : 1.0));
	w.onEnemyHit(*this);
	if (hp <= 0) { die(h.dir); return HitRes::Killed; }
	if (poise <= 0) onPoiseBreak();
	return HitRes::Hit;
}

void Enemy::onPoiseBreak() {
	poise = def.poise; release(); airborne = false;
	if (state != EState::Broken) setState(EState::Stagger);
	cd = maxd(cd, w.rnd(0.2, 0.6));
}

void Enemy::die(const V3& dir) {
	dead = true; release(); airborne = false;
	setState(EState::Dead); knock += dir * 2.5;
	w.emit(GameEvent::EnemyDied, pos);
	w.onEnemyDeath(*this);
}

void Enemy::update(double dt) {
	if (gone) return;
	Player& p = w.player; const Level& lv = w.level; const EnemyDef& d = def;
	const double dx = p.pos.x - pos.x, dz = p.pos.z - pos.z, dist = std::hypot(dx, dz), dy = p.pos.y - pos.y;
	active = dist < 52;
	if (!active) return;
	t += dt * ts; cd -= dt;
	flash = maxd(0, flash - dt * 7);
	if (poiseT > 0) { poiseT -= dt; if (poiseT <= 0) poise = d.poise; }
	const double toP = yawOf(dx, dz);
	double mvx = 0, mvz = 0;
	strafing = false;

	if (dead) {
		const double t0 = d.boss ? 4.6 : 1.7;
		if (t > t0) {
			const double k = (t - t0) / (d.boss ? 1.6 : 0.9);
			shrink = maxd(0.02, 1 - k);
			if (k >= 1) { gone = true; return; }
		}
	} else switch (state) {
	case EState::Idle: {
		if (hasAlertSoon) { alertSoon -= dt; if (alertSoon <= 0) { hasAlertSoon = false; alert(true); } }
		const double R = spawn.hasAggroR ? spawn.aggroR : d.aggro;
		const bool facing = std::fabs(angDiff(yaw, toP)) < 1.9;
		if (!p.dead && std::fabs(dy) < 2.7 && dist < R && (facing || dist < R * 0.45 || p.sprinting)) alert();
		break;
	}
	case EState::Alert:
		yaw = turnToward(yaw, toP, d.turn * 1.5 * dt);
		if (t > (spawn.kneel ? 0.9 : 0.5)) setState(EState::Fight);
		break;
	case EState::Fight: {
		if (p.dead) { setState(EState::Return); aggro = false; break; }
		const double home = std::hypot(pos.x - spawn.x, pos.z - spawn.z);
		if (!d.boss && !d.stationary && home > (spawn.hasLeash ? spawn.leash : 24.0) && dist > 6) { setState(EState::Return); aggro = false; break; }
		if (d.stationary) {
			yaw = turnToward(yaw, toP, d.turn * dt);
			if (cd <= 0 && dist < d.attacks[0].range && std::fabs(dy) < 7) startAttack(d.attacks[0], dist);
			break;
		}
		pickT -= dt;
		if (!next || pickT <= 0) { next = pick(dist); pickT = 1.1; }
		const EnemyAttack& A = *next;
		const bool ready = cd <= 0 && (d.boss || hasToken || w.tokens.size() < 2);
		const double ferr = std::fabs(angDiff(yaw, toP));
		strafeT -= dt; if (strafeT <= 0) { strafe *= -1; strafeT = w.rnd(1.4, 3.4); }
		if (ready) {
			if (dist <= A.range && ferr < 0.55 && std::fabs(dy) < 1.8) { startAttack(A, dist); break; }
			yaw = turnToward(yaw, toP, d.turn * dt);
			if (dist > A.range * 0.9) { const double sp = d.speed * (ts > 1 ? 1.12 : 1.0); mvx = std::sin(yaw) * sp; mvz = std::cos(yaw) * sp; }
		} else {
			yaw = turnToward(yaw, toP, d.turn * dt);
			const double c0 = d.circle0, c1 = d.circle1;
			const double rad = dist > c1 + 2 ? 1 : dist > c1 ? 0.5 : dist < c0 ? -0.8 : 0;
			const double sp = dist > c1 + 2 ? d.speed : d.walk;
			const double fx = std::sin(toP), fz = std::cos(toP);
			const double tang = dist < c1 + 2 ? strafe * 0.75 : 0;
			mvx = (fx * rad + fz * tang) * sp; mvz = (fz * rad - fx * tang) * sp;
			strafing = true;
		}
		// unstick: sidestep when blocked
		if (sideT > 0) { sideT -= dt; const double c = std::cos(1.2 * sideDir), sn = std::sin(1.2 * sideDir); const double x = mvx * c - mvz * sn, z = mvx * sn + mvz * c; mvx = x; mvz = z; }
		break;
	}
	case EState::Attack: {
		const EnemyAttack& A = *cur;
		if (t < A.track || (A.hasTrack2 && t >= A.track2a && t <= A.track2b) || (A.hasTrack3 && t >= A.track3a && t <= A.track3b)) yaw = turnToward(yaw, toP, d.turn * (phase > 1 ? 1.25 : 1.0) * dt);
		double sp = 0;
		for (const Lunge& L : A.lunge) if (t >= L.a && t <= L.b) {
			const double reach = dist - radius - p.radius; // don't run through the player
			sp = (L.d / (L.b - L.a)) * ts * sat((reach - 0.2) / 0.6);
		}
		if (A.hasLeap && t >= A.leap0 && t <= A.leap1) sp = (leapDist / (A.leap1 - A.leap0)) * ts;
		airborne = A.hasAir && t >= A.air0 && t <= A.air1;
		if (A.hasSpin && t >= A.spin0 && t <= A.spin1) yaw += (A.spinAngle / (A.spin1 - A.spin0)) * dt * ts; // a full turn with the weapon held out
		for (size_t i = 0; i < A.bolts.size(); i++) if (!evBolt[i] && t >= A.bolts[i]) { evBolt[i] = 1; bolt(int(i)); }
		mvx = std::sin(yaw) * sp; mvz = std::cos(yaw) * sp;
		if (A.shootAt != 0 && !evShoot && t >= A.shootAt) { evShoot = true; shoot(); }
		if (A.wave != 0 && !evWave && t >= A.wave) { evWave = true; w.proj.waveFrom(rig[TP_wTip], yaw, pos.y); }
		if (A.hasAoe && !evAoe && t >= A.aoe.t) { evAoe = true; areaHit(A.aoe); }
		if (t >= A.dur) {
			release(); airborne = false;
			cd = w.rnd(A.cdLo, A.cdHi) * (phase > 1 ? 0.72 : 1.0);
			setState(EState::Fight);
		}
		break;
	}
	case EState::Stagger: if (t >= 0.62) setState(EState::Fight); break;
	case EState::Broken: if (t >= 1.6) { guardHp = d.guard; setState(EState::Fight); } break;
	case EState::Return: {
		const double hx = spawn.x - pos.x, hz = spawn.z - pos.z, hd = std::hypot(hx, hz);
		hp = mind(d.hp, hp + d.hp * 0.3 * dt);
		if (!p.dead && dist < d.aggro * 0.6 && std::fabs(dy) < 2.5) { aggro = true; setState(EState::Fight); break; }
		if (hd < 0.4) { yaw = turnToward(yaw, spawn.yaw, 4 * dt); if (std::fabs(angDiff(yaw, spawn.yaw)) < 0.1) setState(EState::Idle); }
		else { yaw = turnToward(yaw, yawOf(hx, hz), d.turn * dt); mvx = std::sin(yaw) * d.walk * 1.4; mvz = std::cos(yaw) * d.walk * 1.4; }
		break;
	}
	default: updateExtra(dt, dist, toP); break;
	}

	// ---- motion ----
	const double k = 1 - std::exp(-12 * dt);
	vel.x += (mvx - vel.x) * k; vel.z += (mvz - vel.z) * k;
	if (state == EState::Attack) { vel.x = mvx; vel.z = mvz; }
	const double kf = std::exp(-7 * dt); knock.x *= kf; knock.z *= kf;
	const double ox = pos.x, oz = pos.z;
	pos.x += (vel.x + knock.x) * dt; pos.z += (vel.z + knock.z) * dt;
	if (!dead && !airborne) {
		for (const auto& ep : w.enemies) {
			const Enemy& e = *ep;
			if (&e == this || e.dead || !e.active || e.gone) continue;
			const double ex = pos.x - e.pos.x, ez = pos.z - e.pos.z, m = radius + e.radius + 0.15, d2 = ex * ex + ez * ez;
			if (d2 < m * m && d2 > 1e-6) { const double dd = std::sqrt(d2), push = (m - dd) * (d.heavy ? 0.1 : 0.5); pos.x += ex / dd * push; pos.z += ez / dd * push; }
		}
		if (!d.heavy) {
			const double m = radius + p.radius, ex = pos.x - p.pos.x, ez = pos.z - p.pos.z, d2 = ex * ex + ez * ez;
			if (d2 < m * m && d2 > 1e-6 && std::fabs(dy) < 1.5) { const double dd = std::sqrt(d2), push = (m - dd) * 0.4; pos.x += ex / dd * push; pos.z += ez / dd * push; }
		}
	}
	if (d.boss) { // a boss never leaves its arena
		const double ax = pos.x - lv.arenaX, az = pos.z - lv.arenaZ, ad = std::hypot(ax, az), mr = lv.arenaR - radius - 0.2;
		if (ad > mr) { pos.x = lv.arenaX + ax / ad * mr; pos.z = lv.arenaZ + az / ad * mr; }
	} else lv.resolve(pos.x, pos.z, radius);
	pos.y = dampd(pos.y, lv.height(pos.x, pos.z), 18, dt);
	const double want = std::hypot(mvx, mvz) * dt, got = std::hypot(pos.x - ox, pos.z - oz);
	if (state == EState::Fight && want > 0.004 && got < want * 0.35) {
		stuckT += dt;
		if (stuckT > 0.45) { stuckT = 0; sideT = 0.9; sideDir = w.rnd() < 0.5 ? 1 : -1; }
	} else stuckT = maxd(0, stuckT - dt * 0.5);

	animate();
	if (state == EState::Attack && !dead) hits(dist, dy);
	else hadPrev = false;
}

void Enemy::shoot() {
	Player& p = w.player;
	V3 from = rig[TP_handL]; from.y += 0.05;
	const double tof = from.distTo(p.pos) / 24;
	V3 to = p.pos; to.y += 1.05; to.x += p.vel.x * tof * 0.75; to.z += p.vel.z * tof * 0.75;
	w.proj.arrow(from, (to - from).normalized(), 24, 14 * dmgK, this);
}

void Enemy::areaHit(const Aoe& o) {
	Player& p = w.player;
	V3 c = o.atTip ? rig[TP_wTip] : pos;
	c.y = w.level.height(c.x, c.z);
	w.emit(GameEvent::Ring, c, o.r);
	w.shake(clampd(0.9 - c.distTo(p.pos) * 0.04, 0.2, 0.9));
	const double dd = std::hypot(p.pos.x - c.x, p.pos.z - c.z);
	if (dd < o.r + p.radius * 0.5 && std::fabs(p.pos.y - c.y) < 1.6) {
		V3 dir(p.pos.x - c.x, 0, p.pos.z - c.z);
		if (dir.dot(dir) < 1e-4) dir = V3(std::sin(yaw), 0, std::cos(yaw));
		HitInfo h; h.dmg = o.dmg * dmgK; h.stam = o.stam; h.hasStam = true; h.kb = o.kb; h.hasKb = true; h.heavy = o.heavyHit; h.dir = dir.normalized(); h.from = this;
		p.takeHit(h);
	}
}

void Enemy::hits(double dist, double dy) {
	const EnemyAttack& A = *cur; Player& p = w.player;
	int liveIdx = -1;
	for (size_t i = 0; i < A.act.size(); i++) if (t >= A.act[i].first && t <= A.act[i].second) liveIdx = int(i);
	const V3 wBase = rig[TP_wBase], wTip = rig[TP_wTip], handL = rig[TP_handL], lTip = rig[TP_lTip];
	if (liveIdx >= 0 && !hitDone[size_t(liveIdx)] && hadPrev && dist < 9 && std::fabs(dy) < 2.5) {
		const char hand = size_t(liveIdx) < A.hands.size() ? A.hands[size_t(liveIdx)] : 'R';
		const V3 p0(p.pos.x, p.pos.y + 0.15, p.pos.z), p1(p.pos.x, p.pos.y + (p.state == PState::Roll ? 0.9 : p.height), p.pos.z);
		bool hit = false; const double R = p.radius + def.hitR;
		for (int k = 1; k <= 4 && !hit; k++) {
			const double u = k / 4.0;
			if (hand != 'L' && segSegDist(V3::lerp(prevBase, wBase, u), V3::lerp(prevTip, wTip, u), p0, p1, nullptr) < R) hit = true;
			if (!hit && hand != 'R' && segSegDist(V3::lerp(prevL0, handL, u), V3::lerp(prevL1, lTip, u), p0, p1, nullptr) < R) hit = true;
		}
		if (hit) {
			HitInfo h; h.dmg = A.dmg * dmgK; h.stam = A.stam; h.hasStam = A.hasStam; h.kb = A.kb; h.hasKb = A.hasKb; h.heavy = A.heavyHit; h.from = this;
			h.dir = V3(p.pos.x - pos.x, 0, p.pos.z - pos.z).normalized();
			const HitRes res = p.takeHit(h);
			if (res != HitRes::Dodged) hitDone[size_t(liveIdx)] = 1;
			if (res == HitRes::Blocked && def.bounce) { release(); setState(EState::Stagger); cd = w.rnd(0.5, 1.0); knock += h.dir * -2.5; }
		}
	}
	prevBase = wBase; prevTip = wTip; prevL0 = handL; prevL1 = lTip; hadPrev = true;
}

void Enemy::animate() {
	const EnemyDef& d = def;
	const Track* tr = d.trBase; double tt = t;
	if (dead) tr = d.trDeath;
	else switch (state) {
	case EState::Idle: tr = spawn.kneel && d.trKneel && !aggro ? d.trKneel : d.trBase; tt = 0; break;
	case EState::Attack: tr = cur ? cur->clip : d.trBase; break;
	case EState::Stagger: tr = d.trStag; break;
	case EState::Broken: tr = d.trBroken ? d.trBroken : d.trStag; break;
	case EState::Dead: tr = d.trDeath; break;
	case EState::Alert: case EState::Fight: case EState::Return: tt = 0; break;
	default: { const Track* x = extraTrack(); if (x) tr = x; else tt = 0; break; }
	}
	blockJolt = maxd(0, blockJolt - (1.0 / 60) * 5);
	track = tr; trackT = tt;
	rigToWorld(tr, tt, pos, yaw, rig);
}

// ---------------- boss ----------------
void Boss::reset() {
	Enemy::reset();
	state = EState::Sit; awake = false; invulnerable = true; fireT = 0;
	animate();
}
void Boss::wake() { if (awake) return; awake = true; aggro = true; setState(EState::Rise); }

const EnemyAttack* Boss::pick(double dist) {
	const Player& p = w.player;
	const bool behind = std::fabs(angDiff(yaw, yawOf(p.pos.x - pos.x, p.pos.z - pos.z))) > 1.9;
	if ((dist < 2.7 || (behind && dist < 3.6)) && lastId != "stomp" && w.rnd() < 0.75) return &def.attacks[4];
	return Enemy::pick(dist);
}

HitRes Boss::takeHit(const HitInfo& h) {
	const HitRes r = Enemy::takeHit(h);
	if (!dead && phase == 1 && hp <= def.hp * 0.52 && state != EState::Roar) {
		phase = 2; release(); setState(EState::Roar); stunned = false; dmgTaken = 0.35; poise = def.poise;
		evRoar = false; w.onBossPhase();
	}
	return r;
}

void Boss::onPoiseBreak() {
	if (state == EState::Roar || state == EState::Rise) { poise = def.poise; return; }
	poise = def.poise * (phase > 1 ? 1.15 : 1.0); stunned = true; airborne = false;
	setState(EState::Stun); w.emit(GameEvent::GuardBreak, pos); w.shake(0.5);
}

void Boss::updateExtra(double dt, double, double) {
	if (state == EState::Rise) {
		if (!evRise && t > 2.45) { evRise = true; w.shake(0.7); w.emit(GameEvent::Ring, pos, 5); }
		if (t >= 3.9) { invulnerable = false; evRise = false; cd = 0.3; setState(EState::Fight); }
	} else if (state == EState::Roar) {
		if (!evRoar && t > 0.7) {
			evRoar = true; w.shake(1); w.emit(GameEvent::Ring, pos, 7); ts = 1.14;
			Player& p = w.player; const double dd = std::hypot(p.pos.x - pos.x, p.pos.z - pos.z);
			if (dd < 6.5) {
				HitInfo h; h.dmg = 6; h.stam = 30; h.hasStam = true; h.kb = 11; h.hasKb = true; h.from = this;
				h.dir = V3(p.pos.x - pos.x, 0, p.pos.z - pos.z).normalized();
				p.takeHit(h);
			}
		}
		if (t >= 2.5) { dmgTaken = 1; cd = 0.2; setState(EState::Fight); }
	} else if (state == EState::Stun) {
		if (t >= 2.9) { stunned = false; cd = 0.25; poise = def.poise * (phase > 1 ? 1.15 : 1.0); setState(EState::Fight); }
	} else if (state == EState::Sit) {
		fireT += dt;
	}
}

const Track* Boss::extraTrack() const {
	switch (state) {
	case EState::Sit: return def.trSit;
	case EState::Rise: return def.trRise;
	case EState::Roar: return def.trRoar;
	case EState::Stun: return def.trStun;
	default: return nullptr;
	}
}

// ---------------- Trishiras ----------------
void Trishira::updateExtra(double dt, double dist, double toP) {
	if (state == EState::Rise && t > 0.8 && t < 2.4) yaw = turnToward(yaw, toP, 2.9 * dt); // turns to face the player
	Boss::updateExtra(dt, dist, toP);
}

void Trishira::bolt(int) {
	const Player& p = w.player; const Level& lv = w.level;
	double x = p.pos.x + p.vel.x * 0.22, z = p.pos.z + p.vel.z * 0.22;
	const double dx = x - lv.arenaX, dz = z - lv.arenaZ, d = std::hypot(dx, dz);
	if (d > lv.arenaR - 0.5) { x = lv.arenaX + dx / d * (lv.arenaR - 0.5); z = lv.arenaZ + dz / d * (lv.arenaR - 0.5); }
	w.proj.boltAt(x, lv.height(x, z), z, 0.95, 2.3, 29);
}

// ============================ projectiles ============================
void Projectiles::arrow(const V3& from, const V3& dir, double speed, double dmg, Enemy* owner) {
	Projectile p; p.id = nextId++; p.pos = from; p.prev = from; p.vel = dir * speed; p.life = 2.2; p.dmg = dmg; p.owner = owner;
	list.push_back(p);
}
void Projectiles::waveFrom(const V3& from, double yaw, double y) {
	Projectile p; p.id = nextId++; p.wave = true; p.pos = V3(from.x, y, from.z); p.dir = V3(std::sin(yaw), 0, std::cos(yaw)); p.life = 1.25;
	list.push_back(p);
}
void Projectiles::boltAt(double x, double y, double z, double delay, double r, double dmg) {
	Projectile p; p.id = nextId++; p.bolt = true; p.pos = V3(x, y, z); p.life = delay; p.r = r; p.dmg = dmg;
	list.push_back(p);
}
void Projectiles::update(double dt) {
	Player& pl = w.player; const Level& lv = w.level;
	for (size_t i = list.size(); i-- > 0;) {
		Projectile& p = list[i];
		p.life -= dt; bool dead = p.life <= 0;
		if (p.bolt) {
			if (dead && !w.bossDead) { // the strike
				w.emit(GameEvent::Strike, p.pos, p.r);
				w.shake(clampd(0.75 - p.pos.distTo(pl.pos) * 0.04, 0.15, 0.75));
				const double dd = std::hypot(pl.pos.x - p.pos.x, pl.pos.z - p.pos.z);
				if (dd < p.r + pl.radius * 0.5 && std::fabs(pl.pos.y - p.pos.y) < 1.6) {
					V3 dir(pl.pos.x - p.pos.x, 0, pl.pos.z - p.pos.z);
					if (dir.dot(dir) < 1e-4) dir = V3(1, 0, 0);
					HitInfo h; h.dmg = p.dmg; h.stam = 40; h.hasStam = true; h.kb = 5; h.hasKb = true; h.dir = dir.normalized();
					pl.takeHit(h);
				}
			}
		} else if (!p.wave) {
			p.prev = p.pos; p.vel.y -= 2.2 * dt; p.pos += p.vel * dt;
			const V3 p0(pl.pos.x, pl.pos.y + 0.15, pl.pos.z), p1(pl.pos.x, pl.pos.y + (pl.state == PState::Roll ? 0.9 : pl.height), pl.pos.z);
			if (!dead && segSegDist(p.prev, p.pos, p0, p1, nullptr) < pl.radius + 0.08) {
				HitInfo h; h.dmg = p.dmg; h.stam = 16; h.hasStam = true; h.kb = 2.2; h.hasKb = true; h.from = p.owner;
				h.dir = V3(p.vel.x, 0, p.vel.z).normalized();
				if (pl.takeHit(h) != HitRes::Dodged) dead = true;
			}
			if (!dead && (p.pos.y < lv.height(p.pos.x, p.pos.z) + 0.03 || lv.walkSd(p.pos.x, p.pos.z) > 0.9 || lv.arrowStop(p.pos.x, p.pos.y, p.pos.z))) dead = true;
		} else {
			p.pos += p.dir * (13.5 * dt);
			const double sx = -p.dir.z, sz = p.dir.x;
			const double rx = pl.pos.x - p.pos.x, rz = pl.pos.z - p.pos.z, along = rx * p.dir.x + rz * p.dir.z, side = std::fabs(rx * sx + rz * sz);
			if (!p.hit && std::fabs(along) < 0.9 && side < 1.7 && std::fabs(pl.pos.y - p.pos.y) < 1.6) {
				HitInfo h; h.dmg = 22; h.stam = 46; h.hasStam = true; h.kb = 6; h.hasKb = true; h.dir = p.dir;
				if (pl.takeHit(h) != HitRes::Dodged) p.hit = true;
			}
			if (std::hypot(p.pos.x - lv.arenaX, p.pos.z - lv.arenaZ) > lv.arenaR + 1.5) dead = true;
		}
		if (dead) list.erase(list.begin() + std::ptrdiff_t(i));
	}
}

// ============================ camera ============================
void CameraRig::snap(const Player& p) { pivot = V3(p.pos.x, p.pos.y + 1.5, p.pos.z); yaw = p.yaw; pitch = 0.24; curDist = base; }

void CameraRig::update(double dt, World& w) {
	const Player& p = w.player; const Input& inp = w.input; const Enemy* lk = w.lock;
	if (mode == CamMode::Fixed) return;
	if (mode == CamMode::Orbit) { // title screen: slow drift around a focus point
		orbitT += dt;
		const double a = 1.2 + std::sin(orbitT * 0.06) * 0.3; const V3& c = orbitFocus;
		eye = V3(c.x + std::sin(a) * 10.5, c.y + 2.5 + std::sin(orbitT * 0.11) * 0.35, c.z + std::cos(a) * 10.5);
		look = V3(c.x - 4, c.y + 1.5, c.z - 1.5); roll = 0; outFov = 46;
		return;
	}
	if (lk) {
		const double ty = yawOf(lk->pos.x - p.pos.x, lk->pos.z - p.pos.z);
		yaw = dampAngle(yaw, ty, 9, dt);
		const double d = std::hypot(lk->pos.x - p.pos.x, lk->pos.z - p.pos.z);
		const double tall = clampd((lk->height - 1.8) * 0.07, 0, 0.16), close = clampd((3.5 - d) * 0.05, 0, 0.14);
		const double pt = clampd(0.25 - tall + close + (p.pos.y - lk->pos.y) * 0.05, 0.02, 0.6);
		pitch = dampd(pitch, pt, 5, dt);
	} else {
		yaw -= inp.lookDX; pitch = clampd(pitch + inp.lookDY, -0.65, 1.15);
		// gently trail the player while running with the camera untouched
		if (std::fabs(inp.lookDX) + std::fabs(inp.lookDY) > 0.0005) idleT = 0; else idleT += dt;
		const double sp = std::hypot(p.vel.x, p.vel.z);
		if (idleT > 1.2 && sp > 3 && p.state == PState::Move) {
			const double my = yawOf(p.vel.x, p.vel.z);
			double d = my - yaw; d = std::atan2(std::sin(d), std::cos(d));
			if (std::fabs(d) < 2.4) yaw += d * mind(1, dt * 0.7);
		}
	}
	// pivot
	V3 pt(p.pos.x, p.pos.y + 1.5, p.pos.z);
	double dist = base + zoom;
	if (lk) {
		const double d = std::hypot(lk->pos.x - p.pos.x, lk->pos.z - p.pos.z);
		pt.x += (lk->pos.x - p.pos.x) * 0.1; pt.z += (lk->pos.z - p.pos.z) * 0.1; pt.y += clampd((lk->height - 1.8) * 0.16, 0, 0.5);
		dist += clampd(d * 0.11, 0, 1.5) + (lk->def.boss ? 1.1 : 0.0);
	}
	const double kx = 1 - std::exp(-16 * dt), ky = 1 - std::exp(-9 * dt);
	pivot.x += (pt.x - pivot.x) * kx; pivot.z += (pt.z - pivot.z) * kx; pivot.y += (pt.y - pivot.y) * ky;
	const double cp = std::cos(pitch);
	const V3 f(std::sin(yaw) * cp, -std::sin(pitch), std::cos(yaw) * cp);
	const V3 want = pivot - f * dist;
	const double clearT = w.level.camRay(pivot, want), maxD = maxd(0.7, dist * clearT - 0.15);
	if (maxD < curDist) curDist = maxD; else curDist = dampd(curDist, mind(dist, maxD), 4.5, dt);
	eye = pivot - f * curDist;
	// shake
	const double tr = w.trauma, s = tr * tr, tt = w.fxTime * 34;
	eye.x += (noise2(tt, 1.3) - 0.5) * s * 0.5; eye.y += (noise2(tt, 7.7) - 0.5) * s * 0.42; eye.z += (noise2(tt, 13.1) - 0.5) * s * 0.5;
	look = pivot + f * 6;
	look.x += (noise2(tt, 21.4) - 0.5) * s * 0.7; look.y += (noise2(tt, 33.9) - 0.5) * s * 0.7;
	roll = (noise2(tt, 45.2) - 0.5) * s * 0.07;
	// fov: sprint widens, hits punch in
	punchK = maxd(0, punchK - dt * 6);
	const double sp = std::hypot(p.vel.x, p.vel.z), tf = 54 + clampd((sp - 4.8) * 2.4, 0, 6) - punchK * 2.2;
	fov = dampd(fov, tf, 8, dt); outFov = fov;
}

// ============================ world ============================
World::World(const GameData& d, uint32_t seed) : data(d), level(d.level), rng(seed), player(*this), proj(*this) {
	for (const SpawnDef& s : level.spawns) {
		const EnemyDef& def = data.enemies.at(s.kind);
		if (def.boss) { Boss* b = def.kind == "trishira" ? new Trishira(*this, def, s) : new Boss(*this, def, s); boss = b; enemies.emplace_back(b); }
		else enemies.emplace_back(new Enemy(*this, def, s));
	}
	for (const auto& e : enemies) e->reset();
	hintDone.assign(data.hints.size(), 0);
	// main.js: a later level places the player at its own start, and the player arrives as the level before left them
	if (level.id != 1) { player.pos = V3(level.startX, level.height(level.startX, level.startZ), level.startZ); player.yaw = level.startYaw; }
	const Arrive& a = level.arrive;
	player.level = a.level; player.maxHp = player.hp = a.maxHp; player.maxStam = player.stam = a.maxStam; player.dmgMul = a.dmgMul; player.somaMax = player.soma = a.somaMax;
	cam.mode = CamMode::Orbit; cam.orbitFocus = V3(level.orbitX, level.height(level.orbitX, level.orbitZ - 0.5), level.orbitZ);
	player.animate(0);
}

bool World::tokenHas(const Enemy* e) const { return std::find(tokens.begin(), tokens.end(), e) != tokens.end(); }
void World::tokenAdd(Enemy* e) { if (!tokenHas(e)) tokens.push_back(e); }
void World::tokenDel(Enemy* e) { tokens.erase(std::remove(tokens.begin(), tokens.end(), e), tokens.end()); }

void World::tp(double x, double z, double yaw) {
	player.pos = V3(x, level.height(x, z), z); player.yaw = yaw; player.vel = V3();
	cam.snap(player); cam.yaw = yaw; cam.pitch = 0.24;
}

void World::onEnemyHit(Enemy& e) { if (e.def.boss) hud.bossHp = e.hp / e.def.hp; }

void World::onEnemyDeath(Enemy& e) {
	kills++;
	const double amt = e.def.tejas;
	after(1.0, [this, amt]() { player.tejas += amt; });
	if (lock == &e) { lock = nullptr; after(0.25, [this]() { if (!lock && !player.dead) lock = pickLock(0, 9); }); }
	if (e.def.boss) bossSlain();
}

void World::onBossPhase() { bossState = 2; hud.showHint(data.phase2Hint, 3.5); }

void World::onPlayerDeath() {
	deaths++; slow = 0.4; lock = nullptr;
	desatT = 0.9;
	after(1.0, [this]() { hud.big(data.bigDeath, "death", 3.6); });
	if (player.tejas > 0) { stain.pos = player.pos; stain.amount = player.tejas; stain.on = true; player.tejas = 0; }
	else if (stain.on) stain.on = false;
	after(3.0, [this]() { fadeT = 1; });
	after(4.3, [this]() { respawn(); });
}

void World::respawn() {
	slow = 1; desatT = 0;
	resetEnemies();
	if (checkpoint) player.revive(checkpoint->pos.x + 0.2, checkpoint->pos.z + 2.3, yawOf(-0.2, -2.3));
	else player.revive(level.startX, level.startZ, level.startYaw);
	cam.snap(player); fadeT = 0;
}

void World::bossSlain() {
	bossDead = true; bossState = 0; slow = 0.25; lock = nullptr;
	hud.bossOn = false; level.gateOn = false;
	after(1.3, [this]() { slow = 1; });
	after(2.6, [this]() { hud.big(data.bigSlain, "win", 6.5); });
	after(11, [this]() {
		const int s = int(std::floor(statT + 0.5));
		const std::string ss = std::to_string(s % 60);
		hud.endStats.clear();
		hud.endStats.emplace_back("time", std::to_string(s / 60) + ":" + (ss.size() < 2 ? "0" + ss : ss));
		hud.endStats.emplace_back("deaths", std::to_string(deaths));
		hud.endStats.emplace_back("foes unmade", std::to_string(kills));
		hud.endStats.emplace_back("offerings", std::to_string(player.level - level.arrive.level)); // those made in this level
		state = WState::End;
	});
}

void World::resetEnemies() {
	for (const auto& e : enemies) { if (e->def.boss && bossDead) continue; e->reset(); }
	tokens.clear(); proj.list.clear(); lock = nullptr;
	level.gateOn = false; level.setArenaFires(false); hud.bossOn = false; bossState = 0;
}

void World::kindle(Shrine& s) {
	player.yaw = yawOf(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
	player.startScripted(PState::Kindle, nullptr);
	Shrine* sp = &s;
	after(0.75, [this, sp]() {
		level.kindle(*sp); shake(0.25);
		emit(GameEvent::Kindle, sp->pos);
		hud.big(data.bigKindled, "small", 3.6);
		checkpoint = sp; player.hp = player.maxHp; player.soma = player.somaMax;
	});
}

void World::rest(Shrine& s) {
	player.yaw = yawOf(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
	player.startScripted(PState::Rest, nullptr);
	checkpoint = &s;
	after(0.7, [this]() { fadeT = 0.92; });
	after(1.35, [this]() { player.hp = player.maxHp; player.stam = player.maxStam; player.soma = player.somaMax; resetEnemies(); fadeT = 0; });
}

void World::offer() {
	const double c = offerCost();
	if (player.tejas < c) return;
	player.tejas -= c; player.level++; player.maxHp += 12; player.hp = player.maxHp; player.maxStam += 5; player.dmgMul += 0.05;
	hud.showHint("The fire takes your offering. Body, breath and edge grow stronger.", 4.5);
}

Enemy* World::pickLock(int sw, double maxD) {
	const Player& p = player; Enemy* best = nullptr; double bs = 1e9;
	for (const auto& ep : enemies) {
		Enemy& e = *ep;
		if (e.dead || e.gone || !e.active || (e.def.boss && !e.awake)) continue;
		const double dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = std::hypot(dx, dz);
		if (d > maxD || std::fabs(e.pos.y - p.pos.y) > 5) continue;
		const double a = angDiff(cam.yaw, yawOf(dx, dz));
		if (sw == 0) { if (std::fabs(a) > 1.2 && d > 3) continue; const double sc = std::fabs(a) * 8 + d; if (sc < bs) { bs = sc; best = &e; } }
		else if (&e != lock && a * sw < -0.02) { const double sc = std::fabs(a) + d * 0.02; if (sc < bs) { bs = sc; best = &e; } }
	}
	return best;
}

void World::startGame() {
	if (state != WState::Title) return;
	state = WState::Play; hud.visible = true;
	fade = 1; fadeT = 0;
	cam.mode = CamMode::Play; cam.snap(player); cam.yaw = kPi; cam.pitch = 0.3;
	player.startScripted(PState::Wake, [this]() {
		hud.area(data.areas[0].kn, data.areas[0].en); seenArea[0] = true;
		after(4.5, [this]() { hud.showHint("{move} Move &nbsp;\xC2\xB7&nbsp; {look} Look", 7); });
	});
	player.t = 0.6;
}

void World::tick(double raw) {
	events.clear();
	real += raw;
	const auto endOfStep = [&]() { fxTime += raw; trauma = maxd(0, trauma - raw * 1.9); input.pressed = 0; };
	if (state == WState::Title) {
		if (input.has(A_confirm) || input.has(A_interact) || input.has(A_light) || input.has(A_pause)) startGame();
		else { player.t = 0; player.animate(raw); cam.update(raw, *this); fade = dampd(fade, 0, 2, raw); endOfStep(); return; }
	}
	if (state == WState::End && (input.has(A_confirm) || input.has(A_interact))) {
		if (data.nextLevel) { state = WState::Leaving; fade = 1; fadeT = 1; } // on to the next level
		else state = WState::Play;                                           // keep wandering
	}
	if (input.has(A_pause) && (state == WState::Play || state == WState::Pause)) state = state == WState::Pause ? WState::Play : WState::Pause;
	if (state == WState::Pause || state == WState::Leaving) { input.pressed = 0; return; }

	double dt = raw * slow;
	if (stopT > 0) { stopT -= raw; dt *= 0.04; }
	time += dt; if (!player.dead && !bossDead) statT += raw;
	for (size_t i = timers.size(); i-- > 0;) {
		timers[i].t -= raw;
		if (timers[i].t <= 0) { std::function<void()> fn = std::move(timers[i].fn); timers.erase(timers.begin() + std::ptrdiff_t(i)); fn(); }
	}

	// lock-on
	if (input.has(A_lock) && !player.dead) {
		if (lock) lock = nullptr;
		else { lock = pickLock(); if (!lock) { cam.yaw = player.yaw; cam.pitch = 0.24; } }
	}
	if (lock) {
		Enemy* L = lock;
		if (L->dead || L->gone || !L->active || std::hypot(L->pos.x - player.pos.x, L->pos.z - player.pos.z) > 26) lock = nullptr;
		else if (input.has(A_targetLeft)) { Enemy* n = pickLock(-1); lock = n ? n : L; }
		else if (input.has(A_targetRight)) { Enemy* n = pickLock(1); lock = n ? n : L; }
	}

	player.update(dt, input);
	for (const auto& e : enemies) e->update(dt);
	proj.update(dt);

	// ---- triggers ----
	const V3& p = player.pos; const int zn = level.zone(p.z);
	if (!player.dead) {
		if (zn < 3 && !seenArea[zn] && state == WState::Play && player.state != PState::Wake) seenArea[zn] = hud.area(data.areas[size_t(zn)].kn, data.areas[size_t(zn)].en);
		for (size_t i = 0; i < data.hints.size(); i++) {
			const HintDef& h = data.hints[i];
			if (!hintDone[i] && std::hypot(p.x - h.x, p.z - h.z) < h.r && player.state != PState::Wake) { hintDone[i] = 1; hud.showHint(h.text, 9); }
		}
		if (!bossDead && boss && !boss->awake && p.z < level.bossGateZ) {
			level.gateOn = true; boss->wake(); level.setArenaFires(true); bossState = 1;
			hud.bossOn = true; hud.bossName = data.bossKn + "  \xC2\xB7  " + boss->def.name; hud.bossHp = 1;
			after(1.6, [this]() { if (!player.dead && !boss->dead) lock = boss; });
		}
		if (stain.on && std::hypot(p.x - stain.pos.x, p.z - stain.pos.z) < 1.3 && std::fabs(p.y - stain.pos.y) < 2) {
			player.tejas += stain.amount; stain.on = false; hud.showHint("Tejas reclaimed.", 2.5);
		}
	}
	// interactions
	std::string prompt; std::function<void()> act, act2;
	if (!player.dead && player.state == PState::Move && state == WState::Play) {
		for (Shrine& s : level.shrines) {
			if (std::hypot(p.x - s.pos.x, p.z - s.pos.z) > 3.0 || std::fabs(p.y - s.pos.y) > 2) continue;
			Shrine* sp = &s;
			if (!s.lit) { prompt = "{interact} Kindle the homa fire"; act = [this, sp]() { kindle(*sp); }; }
			else {
				prompt = "{interact} Rest by the homa fire"; act = [this, sp]() { rest(*sp); };
				const double c = offerCost();
				if (player.tejas >= c) { prompt += " &nbsp;\xC2\xB7&nbsp; {offer} Offer " + std::to_string(int(c)) + " tejas"; act2 = [this]() { offer(); }; }
			}
		}
		for (Pickup& k : level.pickups) {
			if (k.taken || std::hypot(p.x - k.pos.x, p.z - k.pos.z) > 1.9 || std::fabs(p.y - k.pos.y) > 2) continue;
			Pickup* kp = &k;
			prompt = std::string("{interact} Take the ") + (k.kind == "soma" ? "kamandalu of tirtha" : "tulasi bead");
			act = [this, kp]() {
				kp->taken = true; emit(GameEvent::PickupTaken, kp->pos);
				if (kp->kind == "soma") { player.somaMax++; player.soma++; hud.showHint("Kamandalu of Tirtha \xE2\x80\x94 one more mouthful of holy water.", 5); }
				else { player.maxStam += 15; player.stam = player.maxStam; hud.showHint("Tulasi Bead \xE2\x80\x94 breath runs deeper. Stamina increased.", 5); }
			};
		}
	}
	hud.prompt = prompt;
	if (act && input.has(A_interact)) act();
	if (act2 && input.has(A_offer)) act2();

	// ---- presentation state ----
	cam.update(raw, *this);
	fade = dampd(fade, fadeT, fadeT > fade ? 3.5 : 2.2, raw);
	desat = dampd(desat, desatT, 2, raw);
	hud.update(raw);
	endOfStep();
}

} // namespace bh
