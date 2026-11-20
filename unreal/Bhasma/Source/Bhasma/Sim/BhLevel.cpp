#include "BhLevel.h"

namespace bh {

static V3 vec(const Json& a) { return V3(a[size_t(0)].n(), a[size_t(1)].n(), a[size_t(2)].n()); }

bool Level::load(const Json& j, std::string* err) {
	if (j.kind != Json::JObj || !j.has("shapes")) { if (err) *err = "level.json: no shapes"; return false; }
	const Json& ar = j["arena"];
	arenaX = ar["x"].n(); arenaZ = ar["z"].n(); arenaR = ar["r"].n(); arenaY = ar["y"].n();
	startX = j["start"]["x"].n(); startZ = j["start"]["z"].n(); startYaw = j["start"]["yaw"].n();
	bossGateZ = j["bossGateZ"].n();
	for (const Json& z : j["zoneZ"].arr) zoneZ.push_back(z.n());
	for (const Json& s : j["shapes"].arr) {
		Shape o; o.t = s["t"].s().empty() ? 'c' : s["t"].s()[0];
		o.x = s["x"].n(); o.z = s["z"].n(); o.r = s["r"].n(); o.x0 = s["x0"].n(); o.x1 = s["x1"].n(); o.z0 = s["z0"].n(); o.z1 = s["z1"].n();
		o.w = s["w"].n(); o.pad = s["pad"].n();
		for (const Json& p : s["pts"].arr) o.pts.emplace_back(p[size_t(0)].n(), p[size_t(1)].n());
		shapes.push_back(o);
	}
	for (const Json& c : j["circles"].arr) circles.push_back(Circle{ c["x"].n(), c["z"].n(), c["r"].n(), c["top"].n() });
	for (const Json& b : j["boxes"].arr) boxes.push_back(Box{ b["x0"].n(), b["x1"].n(), b["z0"].n(), b["z1"].n(), b["top"].n(), b["dyn"].truthy() });
	for (const Json& s : j["shrines"].arr) { Shrine o; o.id = s["id"].s(); o.name = s["name"].s(); o.pos = vec(s["pos"]); o.fire = int(s["fire"].n(-1)); shrines.push_back(o); }
	for (const Json& p : j["pickups"].arr) { Pickup o; o.kind = p["kind"].s(); o.pos = vec(p["pos"]); pickups.push_back(o); }
	for (const Json& f : j["fires"].arr) { Fire o; o.pos = vec(f["pos"]); o.size = f["size"].n(1); o.on = f["on"].truthy(); o.arena = f["arena"].truthy(); o.light = int(f["light"].n(-1)); fires.push_back(o); }
	for (const Json& l : j["lights"].arr) { LightSrc o; o.pos = vec(l["pos"]); o.color = l["color"].s(); o.intensity = l["intensity"].n(); o.dist = l["dist"].n(); o.on = l["on"].truthy(); o.cast = l["cast"].truthy(); lights.push_back(o); }
	for (const Json& s : j["spawns"].arr) {
		SpawnDef o; o.kind = s["kind"].s(); o.x = s["x"].n(); o.z = s["z"].n(); o.yaw = s["yaw"].n();
		o.kneel = s["idle"].s() == "kneel";
		o.hasAggroR = s.has("aggroR"); o.aggroR = s["aggroR"].n();
		o.hasGroup = s.has("group"); o.group = int(s["group"].n());
		o.hasLeash = s.has("leash"); o.leash = s["leash"].n();
		spawns.push_back(o);
	}
	if (shapes.size() < 2 || zoneZ.size() != 3) { if (err) *err = "level.json: unexpected shape or zone count"; return false; }
	return true;
}

// ---------------- collision ----------------
double Level::sd(const Shape& s, double x, double z) const {
	if (s.t == 'c') return std::hypot(x - s.x, z - s.z) - s.r;
	if (s.t == 'r') {
		const double dx = maxd(s.x0 - x, x - s.x1), dz = maxd(s.z0 - z, z - s.z1);
		return dx > 0 || dz > 0 ? std::hypot(maxd(dx, 0), maxd(dz, 0)) : maxd(dx, dz);
	}
	double best = 1e9;
	for (size_t i = 0; i + 1 < s.pts.size(); i++) {
		const double ax = s.pts[i].first, az = s.pts[i].second, bx = s.pts[i + 1].first, bz = s.pts[i + 1].second;
		const double t = sat(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) * (bx - ax) + (bz - az) * (bz - az)));
		const double d = std::hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t));
		if (d < best) { best = d; nx = ax + (bx - ax) * t; nz = az + (bz - az) * t; }
	}
	return best - s.w;
}

void Level::clampInto(const Shape& s, double& x, double& z, double r) const {
	if (s.t == 'c') {
		const double dx = x - s.x, dz = z - s.z, h = std::hypot(dx, dz), d = h != 0 ? h : 1e-5, m = maxd(0.01, s.r - r);
		if (d > m) { x = s.x + dx / d * m; z = s.z + dz / d * m; }
	} else if (s.t == 'r') {
		x = clampd(x, mind(s.x0 + r, (s.x0 + s.x1) / 2), maxd(s.x1 - r, (s.x0 + s.x1) / 2));
		z = clampd(z, mind(s.z0 + r, (s.z0 + s.z1) / 2), maxd(s.z1 - r, (s.z0 + s.z1) / 2));
	} else {
		sd(s, x, z);
		const double dx = x - nx, dz = z - nz, h = std::hypot(dx, dz), d = h != 0 ? h : 1e-5, m = maxd(0.01, s.w - r);
		if (d > m) { x = nx + dx / d * m; z = nz + dz / d * m; }
	}
}

void Level::obstacles(double& x, double& z, double r) const {
	for (const Circle& c : circles) {
		const double dx = x - c.x, dz = z - c.z, m = c.r + r;
		if (std::fabs(dx) > m || std::fabs(dz) > m) continue;
		const double d2 = dx * dx + dz * dz;
		if (d2 < m * m) { const double q = std::sqrt(d2), d = q != 0 ? q : 1e-4; x = c.x + dx / d * m; z = c.z + dz / d * m; }
	}
	for (const Box& b : boxes) {
		if (b.dyn && !gateOn) continue;
		const double cx = clampd(x, b.x0, b.x1), cz = clampd(z, b.z0, b.z1), dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
		if (d2 >= r * r) continue;
		if (d2 > 1e-8) { const double d = std::sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; }
		else { // centre inside: push out along the shallowest axis
			const double l = x - b.x0, rr = b.x1 - x, n = z - b.z0, f = b.z1 - z, m = mind(mind(l, rr), mind(n, f));
			if (m == l) x = b.x0 - r; else if (m == rr) x = b.x1 + r; else if (m == n) z = b.z0 - r; else z = b.z1 + r;
		}
	}
}

void Level::resolve(double& x, double& z, double r) const {
	obstacles(x, z, r);
	const Shape* best = nullptr; double bs = 1e9;
	for (const Shape& s : shapes) {
		const double d = sd(s, x, z) + r;
		if (d <= 0) { best = nullptr; break; }
		if (d < bs) { bs = d; best = &s; }
	}
	if (best) { clampInto(*best, x, z, r); obstacles(x, z, r); }
}

double Level::walkSd(double x, double z) const {
	double m = 1e9;
	for (const Shape& s : shapes) m = mind(m, sd(s, x, z));
	return m;
}

bool Level::camOK(double x, double y, double z) const {
	bool ok = false;
	for (const Shape& s : shapes) if (sd(s, x, z) <= s.pad) { ok = true; break; }
	if (!ok) return false;
	for (const Circle& c : circles) {
		if (c.r < 0.4 || y > c.top) continue;
		if ((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < (c.r + 0.2) * (c.r + 0.2)) return false;
	}
	for (const Box& b : boxes) {
		if (b.dyn || y > b.top) continue;
		if (x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2) return false;
	}
	return y > height(x, z) + 0.3;
}

double Level::camRay(const V3& a, const V3& b) const {
	const int steps = 18; double last = 0;
	for (int i = 1; i <= steps; i++) {
		const double t = double(i) / steps;
		if (!camOK(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) break;
		last = t;
	}
	return last;
}

// ---------------- height (the constants below are level.js's own; golden.json pins them) ----------------
double Level::seaK(double x, double z) const { return smoothd(sat((-x - 12) / 9)) * smoothd(sat(1.25 - std::fabs(z - 1) / 14)); }

double Level::terrain(double x, double z) const {
	if (z < -45.5) return 0;
	const double d = mind(sd(shapes[0], x, z), sd(shapes[1], x, z));
	const double out = smoothd(sat(d / 7)), sea = seaK(x, z);
	const double n = fbm(x * 0.07 + 3.1, z * 0.07 + 1.7, 4);
	const double h = out * lerpd(0.5 + n * 3.4, -2.5, sea) + (noise2(x * 0.33, z * 0.33) - 0.5) * 0.2 * (1 - out * 0.5);
	return h * (1 - smoothd(sat((-39 - z) / 6)));
}

double Level::stepY(double z) const {
	if (z > -76) return 0;
	if (z > -82) return lerpd(0, -3, (-76 - z) / 6);
	if (z > -90) return -3;
	if (z > -96) return lerpd(-3, -6, (-90 - z) / 6);
	if (z > -104) return -6;
	if (z > -110) return lerpd(-6, -9, (-104 - z) / 6);
	return -9;
}

double Level::height(double x, double z) const {
	if (z < -73) return stepY(z);
	if (x > 9.5 && x < 15.5 && z < -54) { // the archer's terrace and its stair
		if (z <= -58 && z > -66) return 1.5;
		if (x > 11 && z > -58) return lerpd(0, 1.5, (-54 - z) / 4);
	}
	return terrain(x, z);
}

int Level::zone(double z) const {
	int n = 0;
	for (const double b : zoneZ) if (!(z > b)) n++;
	return n;
}

void Level::kindle(Shrine& s) {
	s.lit = true;
	if (s.fire >= 0 && s.fire < int(fires.size())) { Fire& f = fires[size_t(s.fire)]; f.on = true; if (f.light >= 0) lights[size_t(f.light)].on = true; }
}

void Level::setArenaFires(bool on) {
	for (Fire& f : fires) if (f.arena) { f.on = on; if (f.light >= 0) lights[size_t(f.light)].on = on; }
}

} // namespace bh
