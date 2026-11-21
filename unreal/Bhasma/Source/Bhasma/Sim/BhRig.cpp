#include "BhRig.h"
#include "BhGame.h"

namespace bh {

namespace {
const double D = kPi / 180.0;
const char* const KEY_NAMES[PK_count] = { "hipX", "hipY", "hipZ", "hipYaw", "hipPitch", "hipRoll", "spYaw", "spPitch", "spRoll", "hdYaw", "hdPitch",
	"rAz", "rEl", "rR", "bAz", "bEl", "lAz", "lEl", "lR", "sAz", "sEl", "fLx", "fLy", "fLz", "fRx", "fRy", "fRz", "bodyPitch", "bodyRoll", "bodyY", "pivotY" };
const char* const EASE_NAMES[] = { "lin", "in", "out", "io", "in3", "out3", "snap" };

V3 cross(const V3& a, const V3& b) { return V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
V3 sph(double az, double el, double side) { // side -1: az > 0 is to the character's right
	const double a = az * D, e = el * D, c = std::cos(e);
	return V3(side * std::sin(a) * c, std::sin(e), std::cos(a) * c);
}
Quat boneQuat(const V3& dir, const V3& hint) { // local -y along dir, local +z near hint
	const V3 y = dir.normalized() * -1.0;
	V3 z = hint - y * hint.dot(y);
	if (z.dot(z) < 1e-5) { z = V3(1, 0, 0) - y * y.x; if (z.dot(z) < 1e-5) z = V3(0, 0, 1); }
	z = z.normalized();
	return Quat::basis(cross(y, z), y, z);
}
Quat aimQuat(const V3& zdir, const V3& yhint) { // local +z along zdir, local +y near yhint
	const V3 z = zdir.normalized();
	V3 y = yhint - z * yhint.dot(z);
	if (y.dot(y) < 1e-5) { y = V3(0, 1, 0) - z * z.y; if (y.dot(y) < 1e-5) y = V3(1, 0, 0); }
	y = y.normalized();
	return Quat::basis(cross(y, z), y, z);
}
void solve2(const V3& S, const V3& T, double a, double b, const V3& pole, V3& E, V3& H) {
	V3 d = T - S; double L = d.len();
	if (L < 1e-5) { d = V3(0, -1, 0); L = 1e-5; } else d = d * (1.0 / L);
	L = clampd(L, std::fabs(a - b) + 0.01, (a + b) * 0.999);
	const double cosA = clampd((a * a + L * L - b * b) / (2 * a * L), -1, 1);
	V3 p = pole - d * pole.dot(d);
	if (p.dot(p) < 1e-6) p = V3(0, 0, 1);
	p = p.normalized();
	E = S + d * (a * cosA) + p * (a * std::sqrt(1 - cosA * cosA));
	H = S + d * L;
}
bool readPose(const Json& a, Pose& out) {
	if (a.kind != Json::JArr || a.arr.size() != size_t(PK_count)) return false;
	for (int i = 0; i < PK_count; i++) out.v[i] = a.arr[size_t(i)].n();
	return true;
}
bool readClip(const Json& j, Clip& c) {
	if (j.has("pose")) return readPose(j["pose"], c.pose);
	c.dur = j["dur"].n(); c.loop = j["loop"].truthy();
	for (const Json& k : j["keys"].arr) {
		ClipKey key; key.t = k["t"].n(); key.ease = 3;
		for (int e = 0; e < 7; e++) if (k["e"].s() == EASE_NAMES[e]) key.ease = e;
		if (!readPose(k["p"], key.p)) return false;
		c.keys.push_back(key);
	}
	if (c.keys.empty()) return false;
	c.pose = c.keys[0].p;
	return true;
}
double wrap180(double a) { return std::fmod(std::fmod(a + 180.0, 360.0) + 360.0, 360.0) - 180.0; }
}

Quat Quat::operator*(const Quat& b) const {
	return Quat{ w * b.x + x * b.w + y * b.z - z * b.y, w * b.y - x * b.z + y * b.w + z * b.x, w * b.z + x * b.y - y * b.x + z * b.w, w * b.w - x * b.x - y * b.y - z * b.z };
}
V3 Quat::rot(const V3& v) const {
	const V3 q(x, y, z), t = cross(q, v) * 2.0;
	return v + t * w + cross(q, t);
}
Quat Quat::axis(int ax, double angle) {
	const double s = std::sin(angle * 0.5), c = std::cos(angle * 0.5);
	return Quat{ ax == 0 ? s : 0, ax == 1 ? s : 0, ax == 2 ? s : 0, c };
}
Quat Quat::basis(const V3& X, const V3& Y, const V3& Z) {
	const double m00 = X.x, m10 = X.y, m20 = X.z, m01 = Y.x, m11 = Y.y, m21 = Y.z, m02 = Z.x, m12 = Z.y, m22 = Z.z, tr = m00 + m11 + m22;
	Quat q;
	if (tr > 0) { const double s = 0.5 / std::sqrt(tr + 1.0); q.w = 0.25 / s; q.x = (m21 - m12) * s; q.y = (m02 - m20) * s; q.z = (m10 - m01) * s; }
	else if (m00 > m11 && m00 > m22) { const double s = 2.0 * std::sqrt(1.0 + m00 - m11 - m22); q.w = (m21 - m12) / s; q.x = 0.25 * s; q.y = (m01 + m10) / s; q.z = (m02 + m20) / s; }
	else if (m11 > m22) { const double s = 2.0 * std::sqrt(1.0 + m11 - m00 - m22); q.w = (m02 - m20) / s; q.x = (m01 + m10) / s; q.y = 0.25 * s; q.z = (m12 + m21) / s; }
	else { const double s = 2.0 * std::sqrt(1.0 + m22 - m00 - m11); q.w = (m10 - m01) / s; q.x = (m02 + m20) / s; q.y = (m12 + m21) / s; q.z = 0.25 * s; }
	return q;
}

double ease(int kind, double t) {
	switch (kind) {
	case 0: return t;
	case 1: return t * t;
	case 2: return 1 - (1 - t) * (1 - t);
	case 4: return t * t * t;
	case 5: return 1 - std::pow(1 - t, 3);
	case 6: return 1 - std::pow(1 - t, 4);
	default: return t * t * (3 - 2 * t);
	}
}
void lerpPose(Pose& out, const Pose& a, const Pose& b, double t) { for (int i = 0; i < PK_count; i++) out.v[i] = a.v[i] + (b.v[i] - a.v[i]) * t; }
void samplePose(const Clip& c, double t, Pose& out) {
	if (c.keys.empty()) { out = c.pose; return; }
	if (c.loop && c.dur > 0) t = std::fmod(t, c.dur);
	if (t <= c.keys[0].t) { out = c.keys[0].p; return; }
	for (size_t i = 1; i < c.keys.size(); i++) if (t <= c.keys[i].t) {
		const ClipKey& a = c.keys[i - 1]; const ClipKey& b = c.keys[i];
		lerpPose(out, a.p, b.p, ease(b.ease, (t - a.t) / (b.t - a.t)));
		return;
	}
	out = c.keys.back().p;
}
// Walk and run. (mx, mz) is the direction of travel in the body's space (+z forward, +x left), speedN 0..1.
void locoPose(Pose& out, const Pose& base, double ph, double speedN, double mx, double mz, double sprintK, double armSwing) {
	out = base;
	if (speedN < 0.01) return;
	const double A = lerpd(0.12, 0.4, speedN) + sprintK * 0.1, c = std::cos(ph), s = std::sin(ph);
	const double lift = lerpd(0.07, 0.19, speedN) + sprintK * 0.08, k = mind(1, speedN * 3);
	out[fLx] = lerpd(base[fLx], 0.13, k) + mx * A * c; out[fLz] = lerpd(base[fLz], 0.02, k) + mz * A * c;
	out[fRx] = lerpd(base[fRx], -0.13, k) - mx * A * c; out[fRz] = lerpd(base[fRz], -0.02, k) - mz * A * c;
	out[fLy] = maxd(0, -s) * lift; out[fRy] = maxd(0, s) * lift;
	out[hipY] = base[hipY] - 0.035 * speedN + std::cos(ph * 2) * 0.028 * speedN - sprintK * 0.03;
	out[hipRoll] = base[hipRoll] + s * 3 * speedN - mx * 5 * speedN;
	const double sq = speedN * 0.75 * maxd(0, mz);
	out[hipYaw] = lerpd(base[hipYaw], 0, sq) + c * 8 * mz * speedN;
	out[spYaw] = lerpd(base[spYaw], 0, sq) - c * 10 * mz * speedN;
	out[hdYaw] = lerpd(base[hdYaw], 0, sq);
	out[hipPitch] = base[hipPitch] + mz * (3 + 8 * speedN + 9 * sprintK);
	out[spPitch] = base[spPitch] + mz * (2 * speedN + 9 * sprintK);
	out[rEl] = base[rEl] + c * 13 * speedN * mz * armSwing; out[rAz] = base[rAz] + 5 * speedN;
	out[lEl] = base[lEl] - c * 17 * speedN * mz * armSwing;
}

void applyRig(const RigDef& r, const Pose& P, RigOut& o) {
	const V3 bodyPos(0, P[pivotY] + P[bodyY], 0);
	const Quat qBody = Quat::axis(0, P[bodyPitch] * D) * Quat::axis(2, P[bodyRoll] * D);
	const Quat qHips = qBody * (Quat::axis(1, P[hipYaw] * D) * Quat::axis(0, P[hipPitch] * D) * Quat::axis(2, P[hipRoll] * D));
	const V3 hipsPos = bodyPos + qBody.rot(V3(P[hipX], r.hipH - P[pivotY] + P[hipY], P[hipZ]));
	const double sp = (P[spPitch] + r.hunch) * 0.5 * D;
	const Quat qBend = Quat::axis(1, P[spYaw] * 0.5 * D) * Quat::axis(0, sp) * Quat::axis(2, P[spRoll] * 0.5 * D);
	const Quat qSpine = qHips * qBend, qChest = qSpine * qBend;
	const V3 spinePos = hipsPos + qHips.rot(V3(0, 0.08, 0)), chestPos = spinePos + qSpine.rot(V3(0, 0.2, 0)), headPos = chestPos + qChest.rot(V3(0, 0.36, 0));
	const Quat qHead = qChest * (Quat::axis(1, P[hdYaw] * D) * Quat::axis(0, (P[hdPitch] - r.hunch * 0.8) * D));
	o.j[J_hips] = { hipsPos, qHips }; o.j[J_spine] = { spinePos, qSpine }; o.j[J_chest] = { chestPos, qChest }; o.j[J_head] = { headPos, qHead };
	const double armLen = r.armU + r.armF;
	V3 E, H;
	const V3 hint = qBody.rot(V3(0, 0, 1));
	{ // right arm and weapon
		const V3 S = chestPos + qChest.rot(V3(-r.shW, r.shH, 0));
		solve2(S, S + qBody.rot(sph(P[rAz], P[rEl], -1)) * (armLen * P[rR]), r.armU, r.armF, qBody.rot(V3(-0.55, -0.7, -0.45)), E, H);
		const V3 F = H - E;
		o.bladeDir = qBody.rot(sph(P[bAz], P[bEl], -1));
		o.j[J_upR] = { S, boneQuat(E - S, hint) }; o.j[J_foR] = { E, boneQuat(F, hint) }; o.j[J_handR] = { H, aimQuat(o.bladeDir, F.normalized() * -1.0) };
		o.handR = H; o.wBase = H + o.bladeDir * r.wBaseOff; o.wTip = H + o.bladeDir * r.wLen;
	}
	{ // left arm and shield
		const V3 S = chestPos + qChest.rot(V3(r.shW, r.shH, 0));
		solve2(S, S + qBody.rot(sph(P[lAz], P[lEl], 1)) * (armLen * P[lR]), r.armU, r.armF, qBody.rot(V3(0.55, -0.7, -0.45)), E, H);
		const V3 F = H - E;
		const Quat qFore = boneQuat(F, qBody.rot(sph(P[sAz], P[sEl], 1)));
		o.j[J_upL] = { S, boneQuat(E - S, hint) }; o.j[J_foL] = { E, qFore }; o.j[J_handL] = { H, qFore };
		o.handL = H; o.lTip = H + F.normalized() * 0.3;
	}
	const V3 legHint = qHips.rot(V3(0, 0, 1));
	for (int side = 1; side >= -1; side -= 2) {
		const int th = side > 0 ? J_thL : J_thR;
		const V3 S = hipsPos + qHips.rot(V3(side * r.hipW, 0.02, 0));
		const V3 foot = side > 0 ? V3(P[fLx], P[fLy], P[fLz]) : V3(P[fRx], P[fRy], P[fRz]);
		const V3 T = bodyPos + qBody.rot(V3(foot.x, foot.y + r.ankleH - P[pivotY] - P[bodyY], foot.z));
		solve2(S, T, r.thighL, r.shinL, qHips.rot(V3(side * 0.22, 0.1, 1)), E, H);
		o.j[th] = { S, boneQuat(E - S, legHint) }; o.j[th + 1] = { E, boneQuat(H - E, legHint) }; o.j[th + 2] = { H, qBody };
	}
	o.headPos = headPos + V3(0, 0.12, 0); o.chestPos = chestPos + V3(0, 0.15, 0);
}

bool AnimData::load(const Json& j, std::string* err) {
	const auto fail = [&](const char* m) { if (err) *err = m; return false; };
	if (j["keys"].arr.size() != size_t(PK_count)) return fail("anims.json: the pose has a different number of values than this build knows");
	for (int i = 0; i < PK_count; i++) if (j["keys"][size_t(i)].s() != KEY_NAMES[i]) return fail("anims.json: pose values are in a different order than this build knows");
	if (!readPose(j["base"], base) || !readPose(j["guard"], guard)) return fail("anims.json: base or guard pose missing");
	for (const auto& kv : j["player"].obj) if (!readClip(kv.second, player[kv.first])) return fail("anims.json: bad player clip");
	for (const auto& kv : j["enemyBase"].obj) { Clip c; if (!readClip(kv.second, c)) return fail("anims.json: bad enemy base pose"); enemyBase[kv.first] = c.pose; }
	for (const auto& kind : j["enemy"].obj) for (const auto& kv : kind.second.obj) if (!readClip(kv.second, enemy[kind.first][kv.first])) return fail("anims.json: bad enemy clip");
	for (const auto& kv : j["rigs"].obj) {
		const Json& r = kv.second; RigDef d;
		d.scale = r["scale"].n(1); d.hunch = r["hunch"].n(); d.hipH = r["hipH"].n(); d.thighL = r["thighL"].n(); d.shinL = r["shinL"].n(); d.ankleH = r["ankleH"].n(); d.armU = r["armU"].n(); d.armF = r["armF"].n();
		d.shW = r["shW"].n(); d.shH = r["shH"].n(); d.hipW = r["hipW"].n(); d.wLen = r["wLen"].n(); d.wBaseOff = r["wBaseOff"].n(); d.height = r["height"].n();
		rigs[kv.first] = d;
	}
	for (const Json& t : j["tests"].arr) {
		AnimTest a; a.kind = t["kind"].s(); a.clip = t["clip"].s(); a.t = t["t"].n();
		if (t["joints"].arr.size() != size_t(J_count)) return fail("anims.json: a test pose has the wrong number of joints");
		for (int i = 0; i < J_count; i++) for (int k = 0; k < 7; k++) a.joints[i][k] = t["joints"][size_t(i)][size_t(k)].n();
		a.wTip = V3(t["wTip"][size_t(0)].n(), t["wTip"][size_t(1)].n(), t["wTip"][size_t(2)].n());
		a.handL = V3(t["handL"][size_t(0)].n(), t["handL"][size_t(1)].n(), t["handL"][size_t(2)].n());
		tests.push_back(a);
	}
	return true;
}
const Clip* AnimData::enemyClip(const std::string& kind, const std::string& name) const {
	const auto k = enemy.find(kind);
	if (k == enemy.end()) return nullptr;
	const auto c = k->second.find(name);
	return c == k->second.end() ? nullptr : &c->second;
}
double AnimData::selfTest(std::string* worst) const {
	double worstErr = 0;
	for (const AnimTest& t : tests) {
		const auto rd = rigs.find(t.kind);
		if (rd == rigs.end()) continue;
		Pose P = t.kind == "player" ? base : (enemyBase.count(t.kind) ? enemyBase.at(t.kind) : base);
		if (t.clip != "base") {
			const Clip* c = t.kind == "player" ? playerClip(t.clip) : enemyClip(t.kind, t.clip);
			if (!c) continue;
			samplePose(*c, t.t, P);
		}
		RigOut o; applyRig(rd->second, P, o);
		const double S = rd->second.scale;
		for (int i = 0; i <= J_count; i++) {
			const V3 mine = (i < J_count ? o.j[i].pos : o.wTip) * S;
			const V3 web = i < J_count ? V3(t.joints[i][0], t.joints[i][1], t.joints[i][2]) : t.wTip;
			double e = mine.distTo(web);
			if (i < J_count && i != J_handL) { // and the joint must face the same way: turn a test vector by both rotations
				const Quat wq{ t.joints[i][3], t.joints[i][4], t.joints[i][5], t.joints[i][6] };
				e = maxd(e, maxd(o.j[i].rot.rot(V3(0.2, 0, 0)).distTo(wq.rot(V3(0.2, 0, 0))), o.j[i].rot.rot(V3(0, 0, 0.2)).distTo(wq.rot(V3(0, 0, 0.2)))));
			}
			if (e > worstErr) { worstErr = e; if (worst) *worst = t.kind + " " + t.clip + " joint " + std::to_string(i); }
		}
	}
	return worstErr;
}

// ---------------------------------------------------------------- which pose, when
void Animator::blend(const Pose& target, int state, double t, double fadeFor, double dt) {
	if (!started) { started = true; pose = target; from = target; fade = 1; lastState = state; lastT = t; return; }
	if (state != lastState || t < lastT - 1e-9) { // the state changed or began again: blend from what is showing now
		from = pose; from[bodyPitch] = wrap180(from[bodyPitch]);
		fade = fadeFor > 0 ? 0 : 1; fadeDur = fadeFor;
	}
	lastState = state; lastT = t;
	if (fade < 1) { fade = mind(1, fade + dt / maxd(0.001, fadeDur)); lerpPose(pose, from, target, smoothd(fade)); }
	else pose = target;
}

void Animator::player(const World& w, const AnimData& A, double runSpeed, double sprintSpeed, double dt) {
	const Player& p = w.player;
	Pose P = A.base;
	const double sp = std::hypot(p.vel.x, p.vel.z), s = std::sin(p.yaw), c = std::cos(p.yaw);
	const double lz = (p.vel.x * s + p.vel.z * c) / (sp > 0 ? sp : 1), lx = (p.vel.x * c - p.vel.z * s) / (sp > 0 ? sp : 1);
	double fadeFor = 0.1;
	const auto clip = [&](const char* name) { if (const Clip* k = A.playerClip(name)) samplePose(*k, p.t, P); };
	switch (p.state) {
	case PState::Move: case PState::BlockHit: {
		const double sn = sat(sp / runSpeed), sprintK = sat((sp - runSpeed) / maxd(0.01, sprintSpeed - runSpeed));
		speedN = dampd(speedN, sn, 12, dt);
		ph += (sp / (lerpd(1.25, 2.7, speedN) + sprintK * 0.9)) * kTau * dt;
		guardK = dampd(guardK, p.guarding ? 1 : 0, 16, dt);
		locoPose(P, A.base, ph, speedN, lx, lz, sprintK, 1 - guardK);
		if (guardK > 0.01) {
			const double g = smoothd(guardK);
			for (int k : { hipYaw, spYaw, hdYaw, lAz, lEl, lR, sAz, sEl, rAz, rEl, rR, bAz, bEl }) P[k] = lerpd(P[k], A.guard[k], g);
			P[hipY] -= 0.06 * g; P[spPitch] += 5 * g;
			blockJolt = maxd(0, blockJolt - dt * 5);
			P[hipZ] -= blockJolt * 0.1; P[lR] -= blockJolt * 0.12; P[spPitch] -= blockJolt * 8;
		}
		const double br = std::sin(w.time * 1.7) * (1 - speedN); // breathing
		P[spPitch] += br * 1.2; P[hipY] += br * 0.006; P[rEl] += br * 1.5;
		fadeFor = 0.14;
		break;
	}
	case PState::Roll: clip(p.backstep ? "BACK" : "ROLL"); fadeFor = 0.05; break;
	case PState::Attack: if (p.atk) clip(p.atk->clip.c_str()); break;
	case PState::Heal: clip("HEAL"); fadeFor = 0.15; break;
	case PState::Stagger: clip("STAG"); fadeFor = 0.05; break;
	case PState::GBreak: clip("GBREAK"); fadeFor = 0.06; break;
	case PState::Kd: clip("KD"); fadeFor = 0.06; break;
	case PState::Dead: clip("DEATH"); break;
	case PState::Rest: clip("REST"); break;
	case PState::Kindle: clip("KINDLE"); break;
	case PState::Wake: clip("WAKE"); break;
	}
	blend(P, int(p.state) * 16 + (p.state == PState::Attack && p.atk ? int(p.atk->clip.size() + p.atk->clip.back()) % 16 : 0), p.t, fadeFor, dt);
	if (w.lock && (p.state == PState::Move || p.state == PState::Heal)) { // the head follows the locked enemy
		const double d = angDiff(p.yaw + (pose[hipYaw] + pose[spYaw]) * D, yawOf(w.lock->pos.x - p.pos.x, w.lock->pos.z - p.pos.z));
		pose[hdYaw] = clampd(d / D, -70, 70);
	}
	const auto rd = A.rigs.find("player");
	if (rd != A.rigs.end()) applyRig(rd->second, pose, out);
}

void Animator::enemy(const Enemy& e, const World& w, const AnimData& A, double dt) {
	const auto bp = A.enemyBase.find(e.def.rig);
	const Pose& base = bp == A.enemyBase.end() ? A.base : bp->second;
	if (!started) ph = hash2(e.spawn.x, e.spawn.z) * kTau;
	Pose P = base;
	double fadeFor = 0.12;
	const auto clip = [&](const std::string& name) { if (const Clip* k = A.enemyClip(e.def.rig, name)) samplePose(*k, e.t, P); };
	switch (e.state) {
	case EState::Idle: {
		const Clip* kneel = e.spawn.kneel && !e.aggro ? A.enemyClip(e.def.rig, "kneel") : nullptr;
		if (kneel) P = kneel->pose;
		const double b = std::sin(w.time * 1.3 + ph);
		P[spPitch] += b * 1.5; P[hipY] += b * 0.006; P[hdYaw] += std::sin(w.time * 0.4 + ph) * 8;
		fadeFor = 0.3;
		break;
	}
	case EState::Alert: P[spPitch] -= 8; P[hdPitch] -= 10; fadeFor = 0.2; break;
	case EState::Fight: case EState::Return: {
		const double speed = std::hypot(e.vel.x, e.vel.z), sn = sat(speed / maxd(e.def.speed, 0.1));
		speedN = dampd(speedN, sn, 10, dt);
		ph += (speed / lerpd(1.1, 2.3, speedN)) * kTau * dt;
		const double s = std::sin(e.yaw), c = std::cos(e.yaw), sp = speed > 0 ? speed : 1;
		locoPose(P, base, ph, speedN, (e.vel.x * c - e.vel.z * s) / sp, (e.vel.x * s + e.vel.z * c) / sp, 0, e.def.guard > 0 ? 0.3 : 1);
		P[spPitch] += std::sin(w.time * 2.1 + ph * 0.1) * 1.5;
		if (e.blockJolt > 0) { P[hipZ] -= e.blockJolt * 0.12; P[lR] -= e.blockJolt * 0.1; }
		fadeFor = 0.2;
		break;
	}
	case EState::Attack: if (e.cur) clip(e.cur->id); fadeFor = 0.14; break;
	case EState::Stagger: clip("stag"); fadeFor = 0.05; break;
	case EState::Broken: clip("broken"); fadeFor = 0.06; break;
	case EState::Dead: clip("death"); fadeFor = 0.08; break;
	case EState::Sit: if (const Clip* k = A.enemyClip(e.def.rig, "sit")) { P = k->pose; P[spPitch] += std::sin(w.time * 0.8) * 1.5; } break;
	case EState::Rise: clip("rise"); fadeFor = 0.3; break;
	case EState::Roar: clip("roar"); fadeFor = 0.15; break;
	case EState::Stun: clip("stun"); fadeFor = 0.08; break;
	}
	blend(P, int(e.state) * 64 + (e.state == EState::Attack && e.cur ? int(e.cur - &e.def.attacks[0]) + 1 : 0), e.t, fadeFor, dt);
	eyeGlow = 1;
	if (e.dead) eyeGlow = 0.25;
	else if (e.state == EState::Attack && e.cur && !e.cur->act.empty() && e.t < e.cur->act[0].first) eyeGlow = 1 + 2.2 * sat(e.t / e.cur->act[0].first);
	else if (e.state == EState::Alert) eyeGlow = 2;
	else if (e.state == EState::Idle) eyeGlow = 0.7;
	const auto rd = A.rigs.find(e.def.rig);
	if (rd != A.rigs.end()) applyRig(rd->second, pose, out);
}

} // namespace bh
