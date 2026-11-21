#include "BhBot.h"
#include <cstdio>

namespace bh {

namespace {
// One route per level, copied from ROUTES in src/bot.js.
const RouteStep ROUTE1[] = {
	{ RouteStep::Go, 0, 2.2, false, nullptr }, { RouteStep::UseShrine, 0, 0, false, nullptr },
	{ RouteStep::Go, 0, -9, false, nullptr }, { RouteStep::Go, 3, -20, false, nullptr }, { RouteStep::Go, -3, -32, false, nullptr }, { RouteStep::Go, 0, -44, false, nullptr }, { RouteStep::Go, 0, -49, false, nullptr },
	{ RouteStep::Go, -8, -55, true, nullptr }, { RouteStep::Go, -13.5, -59.5, true, nullptr }, { RouteStep::Go, -18.6, -59.5, true, nullptr }, { RouteStep::UsePickup, 0, 0, true, nullptr }, { RouteStep::Go, -12, -59.5, true, nullptr },
	{ RouteStep::Go, 5, -54, false, nullptr }, { RouteStep::Go, 5, -62, false, nullptr }, { RouteStep::Go, -6.6, -65.4, false, nullptr }, { RouteStep::UseShrine, 0, 0, false, nullptr }, { RouteStep::UseRest, 0, 0, false, "court" },
	{ RouteStep::Go, 0, -66, false, nullptr }, { RouteStep::Go, 0, -68, false, nullptr }, { RouteStep::Go, 0, -75, false, nullptr }, { RouteStep::Go, 0, -82, false, nullptr },
	{ RouteStep::Go, 5.2, -84.6, true, nullptr }, { RouteStep::UsePickup, 0, 0, true, nullptr },
	{ RouteStep::Go, 0, -90, false, nullptr }, { RouteStep::Go, 0, -96, false, nullptr }, { RouteStep::Go, 0, -104, false, nullptr }, { RouteStep::Go, 0, -110, false, nullptr }, { RouteStep::Go, -2.7, -112.3, false, nullptr },
	{ RouteStep::UseShrine, 0, 0, false, nullptr }, { RouteStep::UseRest, 0, 0, false, "well" },
	{ RouteStep::Go, 0, -114.5, false, nullptr }, { RouteStep::Go, 0, -121, false, nullptr }, { RouteStep::Go, 0, -125, false, nullptr }, { RouteStep::BossFight, 0, 0, false, nullptr },
};
const RouteStep ROUTE2[] = {
	{ RouteStep::Go, 0, 5.3, false, nullptr }, { RouteStep::UseShrine, 0, 0, false, nullptr }, { RouteStep::Go, 0, -4, false, nullptr },
	{ RouteStep::Go, -6, -12, true, nullptr }, { RouteStep::Go, -11.6, -18.4, true, nullptr }, { RouteStep::UsePickup, 0, 0, true, nullptr }, { RouteStep::Go, -3, -14, true, nullptr },
	{ RouteStep::Go, 0, -14, false, nullptr }, { RouteStep::Go, 0, -21, false, nullptr }, { RouteStep::Go, 7.4, -22, false, nullptr }, { RouteStep::Go, 8, -30, false, nullptr }, { RouteStep::Go, 8, -38.4, false, nullptr }, { RouteStep::Go, 0.6, -39, false, nullptr }, { RouteStep::Go, 0, -45.6, false, nullptr }, { RouteStep::Go, 0, -49.6, false, nullptr }, { RouteStep::Go, 0, -53.5, false, nullptr },
	{ RouteStep::Go, 0, -57.4, false, nullptr }, { RouteStep::Go, 0, -60.6, false, nullptr }, { RouteStep::Go, 5.8, -62.4, false, nullptr }, { RouteStep::Go, 5.8, -74, false, nullptr },
	{ RouteStep::Go, 7.2, -74.6, true, nullptr }, { RouteStep::UsePickup, 0, 0, true, nullptr },
	{ RouteStep::Go, 0, -75.4, false, nullptr }, { RouteStep::Go, 0, -79, false, nullptr }, { RouteStep::Go, -2.3, -81.9, false, nullptr }, { RouteStep::UseShrine, 0, 0, false, nullptr }, { RouteStep::UseRest, 0, 0, false, "manor" },
	{ RouteStep::Go, 0, -84, false, nullptr }, { RouteStep::Go, 0, -92.6, false, nullptr }, { RouteStep::Go, 0, -99.4, false, nullptr }, { RouteStep::Go, 0, -106.6, false, nullptr }, { RouteStep::Go, 0, -113.4, false, nullptr }, { RouteStep::Go, 0, -120.6, false, nullptr }, { RouteStep::Go, 2.7, -125.4, false, nullptr }, { RouteStep::UseShrine, 0, 0, false, nullptr }, { RouteStep::UseRest, 0, 0, false, "stair" },
	{ RouteStep::Go, 0, -128.4, false, nullptr }, { RouteStep::Go, 0, -133.6, false, nullptr }, { RouteStep::BossFight, 0, 0, false, nullptr },
};
const size_t ROUTE1_LEN = sizeof(ROUTE1) / sizeof(ROUTE1[0]), ROUTE2_LEN = sizeof(ROUTE2) / sizeof(ROUTE2[0]);

// JS: +x.toFixed(dec)
std::string fixedNum(double v, int dec) {
	char b[64]; std::snprintf(b, sizeof b, "%.*f", dec, v);
	std::string s = b;
	if (s.find('.') != std::string::npos) { while (s.back() == '0') s.pop_back(); if (s.back() == '.') s.pop_back(); }
	if (s == "-0") s = "0";
	return s;
}
std::string mapJson(const std::map<std::string, int>& m) {
	std::string o = "{"; bool first = true;
	for (const auto& kv : m) { o += (first ? "" : ",") + Json::quote(kv.first) + ":" + std::to_string(kv.second); first = false; }
	return o + "}";
}
} // namespace

Bot::Bot(World& world, const std::string& skill, uint32_t seed) : w(world), rng(seed) {
	if (skill == "novice") S = BotSkill{ 0.38, 0.22, 0.13, 0.3, 3, 0.38, 0.5 };
	else if (skill == "good") S = BotSkill{ 0.9, 0.06, 0.035, 0.12, 2, 0.5, 0.25 };
	else S = BotSkill{ 0.66, 0.16, 0.07, 0.2, 2, 0.45, 0.35 };
	lastPos = w.player.pos; lastHp = w.player.hp; lastSoma = w.player.soma;
	lv = w.level.id;
	ROUTE = lv == 2 ? ROUTE2 : ROUTE1; ROUTE_LEN = lv == 2 ? ROUTE2_LEN : ROUTE1_LEN;
}

size_t Bot::afterRest(const std::string& cp) const {
	for (size_t i = 0; i < ROUTE_LEN; i++) if (ROUTE[i].kind == RouteStep::UseRest && cp == ROUTE[i].cp) return i + 1;
	return 0; // findIndex() == -1, plus one
}

bool Bot::hasSection(const std::string& key) const { for (const auto& s : sections) if (s.first == key) return true; return false; }
bool Bot::cleared() const { return hasSection("bossDead"); }

void Bot::move(double dx, double dz, double k) { // world-space direction -> camera-relative stick
	const double h = std::hypot(dx, dz), d = h != 0 ? h : 1, cy = w.cam.yaw, fx = std::sin(cy), fz = std::cos(cy);
	dx /= d; dz /= d;
	w.input.moveY = (dx * fx + dz * fz) * k; w.input.moveX = (-dx * fz + dz * fx) * k;
}

void Bot::startAtWell() { // start at the last fire, as a player arriving at the boss would
	std::vector<Shrine>& sh = w.level.shrines;
	for (Shrine& s : sh) w.level.kindle(s);
	Shrine& last = sh.back();
	w.checkpoint = &last;
	if (lv == 1) w.tp(-2.7, -112.3, kPi); else w.tp(last.pos.x - 2.0, last.pos.z + 0.6, kPi);
	step = afterRest(last.id);
	w.player.hp = w.player.maxHp; w.player.soma = w.player.somaMax;
}

void Bot::tick(double dt) {
	Player& p = w.player; Input& v = w.input;
	t += dt; stepDt = dt; v.sprint = false; v.block = false; v.lookDX = 0; v.lookDY = 0;
	if (w.state == WState::Title) { if (t >= titleHold) v.press(A_confirm); return; }
	if (w.state == WState::End || w.state == WState::Leaving) { done = true; return; }
	// ---- bookkeeping ----
	if (!std::isfinite(p.pos.x + p.pos.y + p.pos.z)) nan++;
	if (w.level.walkSd(p.pos.x, p.pos.z) > 0.2) oob++;
	const std::string by = lastThreat.empty() ? "unknown" : lastThreat;
	if (p.hp < lastHp - 0.5 && !p.dead) { hitsBy[by]++; if (plan == PlanNone) hitWhenNone++; if (plan == PlanRoll) hitDespiteRoll++; }
	lastHp = p.hp;
	if (p.soma < lastSoma) somaUsed++;
	lastSoma = p.soma;
	const int zn = w.level.zone(p.pos.z);
	if (zn != lastZone) { lastZone = zn; const std::string key = std::to_string(zn); if (!hasSection(key)) sections.emplace_back(key, std::floor(t * 10 + 0.5) / 10); }
	if (w.boss->awake && !inAttempt && !w.bossDead && !p.dead) { inAttempt = true; att.t0 = t; att.hits0 = p.stats.hitsDealt; att.took0 = p.stats.hitsTaken; att.lvl = p.level; }
	if (inAttempt && (p.dead || w.bossDead)) {
		BossAttempt a; a.dur = std::floor(t - att.t0 + 0.5); a.win = w.bossDead; a.bossHp = w.boss->hp / w.boss->def.hp;
		a.dealt = p.stats.hitsDealt - att.hits0; a.took = p.stats.hitsTaken - att.took0; a.lvl = att.lvl;
		bossTries.push_back(a); inAttempt = false;
	}
	if (p.dead) {
		if (!wasDead) { wasDead = true; deaths++; deathsBy[by]++; }
		stop(); return;
	}
	if (wasDead) { // respawned: go back to the first route step after the checkpoint
		wasDead = false; plan = PlanNull;
		const Shrine* cp = w.checkpoint;
		step = cp && cp != &w.level.shrines[0] ? afterRest(cp->id) : 2;
		rested = false;
	}
	if (w.bossDead) {
		stop(); bossT += dt;
		if (!bossDeadSeen) { bossDeadSeen = true; sections.emplace_back("bossDead", std::floor(t * 10 + 0.5) / 10); }
		if (bossT > 2) done = true;
		return;
	}
	if (t > maxT) { done = true; return; }
	if (p.state == PState::Wake || p.state == PState::Kindle || p.state == PState::Rest) { stop(); return; }
	if (fromWell && !preDone) { preDone = true; startAtWell(); return; }

	// ---- threats: any enemy attack about to connect ----
	bool has = false, thHeavy = false, thAoe = false, thAoeHeavy = false, thWave = false, thArrow = false, thBolt = false;
	double tw = 9; ThreatKey key; V3 thPos; std::string thName;
	for (const auto& ep : w.enemies) {
		const Enemy& e = *ep;
		if (e.dead || !e.active || e.state != EState::Attack) continue;
		const EnemyAttack& A = *e.cur; const double d = std::hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
		if (A.id == "shoot") continue;
		std::vector<double> starts;
		bool nearAoe = false;
		for (const auto& a : A.act) { starts.push_back(a.first); if (A.hasAoe && std::fabs(a.first - A.aoe.t) < 0.3) nearAoe = true; }
		if (A.hasAoe && !nearAoe) starts.push_back(A.aoe.t - 0.02);
		const double reach = (A.hasAoe ? maxd(A.range, A.aoe.r + 2) : A.range) + (A.hasLeap ? 99.0 : 1.4);
		if (d > reach) continue;
		for (const double s : starts) {
			const double dtw = (s - e.t) / e.ts;
			if (dtw < -0.12 || dtw > 0.55) continue;
			if (dtw < tw) {
				tw = dtw; has = true; thPos = e.pos; thName = e.kind + ":" + A.id;
				thHeavy = A.heavyHit; thAoe = A.hasAoe; thAoeHeavy = A.hasAoe && A.aoe.heavyHit; thWave = false; thArrow = false; thBolt = false;
				key = ThreatKey{ 0, e.atkSeq, 0, s, e.spawn.x };
			}
		}
	}
	for (const Projectile& pr : w.proj.list) { // arrows, fire waves, bolts from the sky
		const double d = std::hypot(pr.pos.x - p.pos.x, pr.pos.z - p.pos.z);
		if (pr.wave && d < 5.5 && !pr.hit) { const double eta = d / 13.5; if (eta < tw) { tw = eta; has = true; thPos = pr.pos; thName = "wave:wave"; thHeavy = thAoe = thAoeHeavy = thArrow = thBolt = false; thWave = true; key = ThreatKey{ 1, 0, pr.id, 0, 0 }; } }
		if (pr.bolt && d < pr.r + 0.7 && pr.life < tw) { tw = pr.life; has = true; thPos = pr.pos; thName = "sky:bolt"; thHeavy = thAoeHeavy = thWave = thArrow = false; thAoe = thBolt = true; key = ThreatKey{ 3, 0, pr.id, 0, 0 }; }
		if (!pr.wave && !pr.bolt && d < 7) { const double eta = d / 24; if (eta < tw) { tw = eta; has = true; thPos = pr.pos; thName = "arrow:arrow"; thHeavy = thAoe = thAoeHeavy = thWave = thBolt = false; thArrow = true; key = ThreatKey{ 2, 0, pr.id, 0, 0 }; } }
	}
	if (has) {
		lastThreat = thName;
		if (!hasKey || !(planKey == key)) { // one decision per incoming blow
			hasKey = true; planKey = key;
			const double r = rng.next();
			const double lead = 0.13 + (rng.next() + rng.next() - 1) * S.jitter * 1.6;
			const bool canBlock = !thHeavy && !thAoeHeavy && !thWave && !thBolt && p.stam > 25;
			planFired = false;
			if (r < S.dodge && p.stam > 5) { plan = PlanRoll; planLead = lead; planRoll++; }
			else if (r < S.dodge + S.block && canBlock) { plan = PlanBlock; planBlock++; }
			else if (thArrow && canBlock && r < 0.8) { plan = PlanBlock; planBlock++; }
			else { plan = PlanNone; planNone++; }
		}
		if (plan == PlanRoll && !planFired && tw <= planLead) {
			// roll across the line of attack, biased away for area blows
			const double dx = thPos.x - p.pos.x, dz = thPos.z - p.pos.z, side = rng.next() < 0.5 ? 1 : -1;
			double rx = -dz * side, rz = dx * side;
			if (thAoe) { rx -= dx * 1.2; rz -= dz * 1.2; } else if (!thWave) { rx += dx * 0.35; rz += dz * 0.35; }
			// keep the roll inside the walkable area
			const double h = std::hypot(rx, rz), L = h != 0 ? h : 1;
			if (!w.level.inside(p.pos.x + rx / L * 3.5, p.pos.z + rz / L * 3.5, 0.4)) { rx = -rx; rz = -rz; }
			move(rx, rz); v.press(A_dodge); planFired = true; rolls++;
			return;
		}
		if (plan == PlanBlock && tw < 0.3) { v.block = true; stop(); return; }
	}
	if (p.state == PState::Roll || p.state == PState::Stagger || p.state == PState::Kd || p.state == PState::GBreak) return;

	// ---- pick a fight ----
	Enemy* tgt = nullptr; double bd = 1e9;
	for (const auto& ep : w.enemies) {
		Enemy& e = *ep;
		if (e.dead || !e.active || e.gone) continue;
		if (e.def.boss && !e.awake) continue;
		const double d = std::hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z), dy = std::fabs(e.pos.y - p.pos.y);
		const double want = e.aggro ? (e.def.stationary ? 30.0 : 16.0) : (e.def.stationary ? 0.0 : 7.5);
		if (d > want || dy > 4) continue;
		const double sc = d + (e.def.stationary ? 6 : 0) + (e.aggro ? 0 : 3);
		if (sc < bd) { bd = sc; tgt = &e; }
	}
	if (tgt) { fight(*tgt, dt); return; }
	if (w.lock) w.lock = nullptr;
	swings = 0;

	// heal between fights
	if (p.hp < p.maxHp * 0.6 && p.soma > 0 && p.state == PState::Move) { stop(); if (useT <= 0) { v.press(A_heal); useT = 0.5; } useT -= dt; return; }

	// ---- follow the route ----
	while (step < ROUTE_LEN && ROUTE[step].explore && !explore) step++;
	// a fight can carry the bot past steps of its route: drop the ones already behind it (the levels run toward -z)
	while (lv != 1 && step + 1 < ROUTE_LEN && ROUTE[step].kind == RouteStep::Go && ROUTE[step + 1].kind == RouteStep::Go && p.pos.z < ROUTE[step].z - 2.5) step++;
	if (step >= ROUTE_LEN) { done = true; return; }
	const RouteStep& st = ROUTE[step];
	if (lv == 1 && p.pos.y > 0.25 && p.pos.x > 9 && p.pos.z > -67 && p.pos.z < -52) { // on the archer's terrace: leave by the stairs
		const double tz = p.pos.x < 11.6 && p.pos.z < -57.5 ? p.pos.z : -52.6;
		move(13.2 - p.pos.x, tz - p.pos.z); checkStuck(dt, "leaving terrace"); return;
	}
	if (lv == 1 && st.kind == RouteStep::Go && p.pos.x > 8.8 && p.pos.z > -57.5 && p.pos.z < -50 && st.z < -56) { // foot of the terrace stairs: walk round the terrace, not into it
		move(6.5 - p.pos.x, -52.4 - p.pos.z); checkStuck(dt, "rounding terrace"); return;
	}
	if (st.kind == RouteStep::Go) {
		const double dx = st.x - p.pos.x, dz = st.z - p.pos.z, d = std::hypot(dx, dz);
		if (d < 0.9) { step++; stuckT = 0; useAge = 0; return; }
		move(dx, dz); lookToward(yawOf(dx, dz));
		v.sprint = d > 6 && p.stam > 40;
		checkStuck(dt, "route step " + std::to_string(step) + " â " + fixedNum(st.x, 3) + "," + fixedNum(st.z, 3));
	} else if (st.kind == RouteStep::BossFight) {
		move(w.level.arenaX - p.pos.x, w.level.arenaZ - p.pos.z); checkStuck(dt, "walking to boss");
	} else {
		stop(); useT -= dt; useAge += dt;
		if (useAge > 12) { stuck.push_back(std::string("use ") + (st.kind == RouteStep::UseShrine ? "shrine" : st.kind == RouteStep::UseRest ? "rest" : "pickup") + " at step " + std::to_string(step)); useAge = 0; step++; return; }
		const Shrine* sh = nullptr;
		for (const Shrine& s : w.level.shrines) if (std::hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z) < 3.2) { sh = &s; break; }
		if (st.kind == RouteStep::UseShrine) {
			if (sh && sh->lit) step++;
			else if (useT <= 0) { v.press(A_interact); useT = 0.6; }
		} else if (st.kind == RouteStep::UseRest) {
			if (!rested) {
				if (p.tejas >= 200 + (p.level - 1) * 150) { v.press(A_offer); useT = 0.4; return; }
				if (useT <= 0) { v.press(A_interact); rested = true; useT = 3.2; }
			} else if (useT <= 0) { rested = false; step++; }
		} else {
			const Pickup* k = nullptr;
			for (const Pickup& q : w.level.pickups) if (!q.taken && std::hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 2.2) { k = &q; break; }
			if (!k) step++;
			else if (useT <= 0) { v.press(A_interact); useT = 0.5; }
		}
	}
}

void Bot::checkStuck(double dt, const std::string& what) {
	const Player& p = w.player;
	if (p.pos.distTo(lastPos) > 0.6) { lastPos = p.pos; stuckT = 0; return; }
	stuckT += dt;
	if (stuckT > 2 && stuckT < 4) w.input.moveX += std::sin(t * 3) > 0 ? 0.9 : -0.9;
	if (stuckT > 8) {
		stuck.push_back(what + " at " + fixedNum(p.pos.x, 1) + "," + fixedNum(p.pos.z, 1));
		stuckT = 0;
		if (step < ROUTE_LEN && ROUTE[step].kind == RouteStep::Go) step++;
	}
}

void Bot::fight(Enemy& e, double dt) {
	Player& p = w.player; Input& v = w.input;
	const double dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = std::hypot(dx, dz);
	w.lock = e.def.stationary && d > 12 ? nullptr : &e;
	if (!w.lock) lookToward(yawOf(dx, dz), 0.1);
	thinkT -= dt; waitT -= dt;
	// the forecourt archer stands on a terrace: take the stairs
	if (lv == 1 && e.def.stationary && e.spawn.x > 9 && e.spawn.z > -70 && p.pos.y < 1.1) {
		if (!climb && std::hypot(13.2 - p.pos.x, -52.6 - p.pos.z) < 0.8) climb = true;
		if (climb && p.pos.x < 11.5 && p.pos.z < -54) climb = false;
		if (climb) move(13.2 - p.pos.x, -60 - p.pos.z); else move(13.2 - p.pos.x, -52.6 - p.pos.z);
		v.sprint = p.stam > 30; checkStuck(dt, "climbing to archer"); return;
	}
	climb = false;
	const double reach = 1.75 + e.radius; const EState st = e.state;
	const bool atk = st == EState::Attack;
	const double lastAct = atk && !e.cur->act.empty() ? e.cur->act.back().second : 0;
	const double aoeT = atk && e.cur->hasAoe ? e.cur->aoe.t : 0;
	const bool recovering = atk && e.t > maxd(lastAct, aoeT) + 0.04 && (e.cur->dur - e.t) / e.ts > 0.3;
	const bool open = recovering || st == EState::Stagger || st == EState::Broken || st == EState::Stun || st == EState::Alert || st == EState::Idle || st == EState::Return
		|| (st == EState::Fight && e.cd > S.patience) || e.def.stationary;
	const bool winding = atk && !recovering;
	// heal when hurt and the foe is not on top of us
	if (p.hp < p.maxHp * S.healAt && p.soma > 0 && p.state == PState::Move && (d > 5 || recovering || st == EState::Stun) && !winding) { v.press(A_heal); move(-dx, -dz, 0.6); return; }
	if (p.state == PState::Heal) { move(-dx, -dz, 0.8); return; }
	if (p.state == PState::Attack) {
		// chain while the opening lasts
		if (swings < S.greed && open && p.stam > 14 && p.t > p.atk->combo - 0.12 && thinkT <= 0 && d < reach + 1.2) { v.press(A_light); swings++; thinkT = 0.25; swingChains++; }
		return;
	}
	if (open && p.stam > 26 && waitT <= 0) {
		if (d > reach) { move(dx, dz); v.sprint = d > 6 && p.stam > 50; checkStuck(dt, "closing on " + e.kind); }
		else if (thinkT <= 0) {
			const bool guarded = e.def.guard > 0 && e.guardHp > 0 && st == EState::Fight;
			const bool heavy = (st == EState::Idle || st == EState::Stun || guarded || (st == EState::Broken && e.t < 0.6)) && p.stam > 40;
			v.press(heavy ? A_heavy : A_light); swings = 1; thinkT = S.think; swingStarts++;
		} else stop();
	} else {
		// hover just outside reach, circling
		if (swings > 0 && !open) { swings = 0; waitT = 0.15 + rng.next() * 0.3; }
		const double want = e.def.boss ? 4.0 : e.radius + 2.4; // stay close enough to punish, like a locked-on player
		const double side = std::sin(t * 0.6) > 0 ? 1 : -1;
		double mx = -dz * side * 0.7, mz = dx * side * 0.7;
		if (d < want - 0.4) { mx -= dx; mz -= dz; } else if (d > want + 0.8) { mx += dx; mz += dz; }
		if (!w.level.inside(p.pos.x + mx * 0.5, p.pos.z + mz * 0.5, 0.5)) { mx = dx * 0.3 - dz * side; mz = dz * 0.3 + dx * side; }
		move(mx, mz, 0.8);
	}
}

std::string Bot::brief() const {
	const Player& p = w.player;
	std::string o = "{\"done\":";
	o += done ? "true" : "false";
	o += ",\"t\":" + fixedNum(std::floor(t + 0.5), 0);
	o += ",\"feel\":{\"swings\":" + std::to_string(swingStarts + swingChains) + ",\"landed\":" + std::to_string(p.stats.hitsDealt)
		+ ",\"planNone\":" + std::to_string(planNone) + ",\"hitWhenNone\":" + std::to_string(hitWhenNone) + ",\"planRoll\":" + std::to_string(planRoll)
		+ ",\"hitDespiteRoll\":" + std::to_string(hitDespiteRoll) + ",\"planBlock\":" + std::to_string(planBlock)
		+ ",\"blocked\":" + std::to_string(p.stats.blocked) + ",\"dodged\":" + std::to_string(p.stats.dodged) + "}";
	o += ",\"deaths\":" + std::to_string(deaths) + ",\"deathsBy\":" + mapJson(deathsBy);
	o += ",\"sec\":{";
	for (size_t i = 0; i < sections.size(); i++) o += (i ? "," : "") + Json::quote(sections[i].first) + ":" + fixedNum(sections[i].second, 1);
	o += "},\"boss\":[";
	for (size_t i = 0; i < bossTries.size(); i++) {
		const BossAttempt& a = bossTries[i];
		o += (i ? "," : "") + Json::quote(fixedNum(a.dur, 0) + "s " + (a.win ? "WIN" : "loss") + " hp" + fixedNum(a.bossHp, 2) + " d" + std::to_string(a.dealt) + " t" + std::to_string(a.took));
	}
	o += "],\"hitsBy\":" + mapJson(hitsBy) + ",\"stuck\":[";
	for (size_t i = 0; i < stuck.size(); i++) o += (i ? "," : "") + Json::quote(stuck[i]);
	o += "],\"lvl\":" + std::to_string(p.level) + ",\"soma\":" + std::to_string(somaUsed) + ",\"nan\":" + std::to_string(nan) + ",\"oob\":" + std::to_string(oob);
	o += ",\"kills\":" + std::to_string(w.kills) + ",\"gameT\":" + fixedNum(w.statT, 1) + "}";
	return o;
}

} // namespace bh
