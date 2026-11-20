// Bhasma simulation core: math, random numbers and a small JSON reader.
// Plain C++ with no Unreal types, so the same files build into the game module and into the
// standalone checks (unreal/tools/simcheck). Everything is double precision to match the web game.
#pragma once
#include <cmath>
#include <cstdint>
#include <functional>
#include <map>
#include <string>
#include <utility>
#include <vector>

namespace bh {

constexpr double kPi = 3.141592653589793;
constexpr double kTau = kPi * 2.0;

// Same argument order and edge behaviour as the web game's util.js.
inline double clampd(double x, double a, double b) { const double m = x > a ? x : a; return m < b ? m : b; }
inline double sat(double x) { return clampd(x, 0.0, 1.0); }
inline double lerpd(double a, double b, double t) { return a + (b - a) * t; }
inline double dampd(double a, double b, double lambda, double dt) { return a + (b - a) * (1.0 - std::exp(-lambda * dt)); }
inline double smoothd(double t) { return t * t * (3.0 - 2.0 * t); }
inline double mind(double a, double b) { return a < b ? a : b; }
inline double maxd(double a, double b) { return a > b ? a : b; }
inline double angDiff(double a, double b) {
	double d = std::fmod(b - a, kTau);
	if (d > kPi) d -= kTau;
	if (d < -kPi) d += kTau;
	return d;
}
inline double dampAngle(double a, double b, double lambda, double dt) { return a + angDiff(a, b) * (1.0 - std::exp(-lambda * dt)); }
inline double turnToward(double a, double b, double maxStep) { return a + clampd(angDiff(a, b), -maxStep, maxStep); }
// yaw convention everywhere: forward = (sin(yaw), 0, cos(yaw))
inline double yawOf(double dx, double dz) { return std::atan2(dx, dz); }

struct V3 {
	double x = 0, y = 0, z = 0;
	V3() = default;
	V3(double ax, double ay, double az) : x(ax), y(ay), z(az) {}
	V3 operator+(const V3& o) const { return V3(x + o.x, y + o.y, z + o.z); }
	V3 operator-(const V3& o) const { return V3(x - o.x, y - o.y, z - o.z); }
	V3 operator*(double s) const { return V3(x * s, y * s, z * s); }
	V3& operator+=(const V3& o) { x += o.x; y += o.y; z += o.z; return *this; }
	double dot(const V3& o) const { return x * o.x + y * o.y + z * o.z; }
	double len() const { return std::sqrt(x * x + y * y + z * z); }
	double distTo(const V3& o) const { return (*this - o).len(); }
	double distSqTo(const V3& o) const { const V3 d = *this - o; return d.dot(d); }
	// three.js normalize(): a zero vector stays zero
	V3 normalized() const { const double l = len(); return l > 0 ? V3(x / l, y / l, z / l) : V3(); }
	static V3 lerp(const V3& a, const V3& b, double t) { return V3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
};

// value noise from util.js (terrain height and camera shake)
inline double hash2(double x, double y) { const double s = std::sin(x * 127.1 + y * 311.7) * 43758.5453; return s - std::floor(s); }
inline double noise2(double x, double y) {
	const double xi = std::floor(x), yi = std::floor(y), xf = x - xi, yf = y - yi;
	const double u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
	const double a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
inline double fbm(double x, double y, int oct = 4) {
	double s = 0, a = 0.5, f = 1;
	for (int i = 0; i < oct; i++) { s += a * noise2(x * f, y * f); a *= 0.5; f *= 2.03; }
	return s;
}

// The web game calls Math.random(); here every run owns a seeded generator (util.js rng()).
struct Rng {
	uint32_t a;
	explicit Rng(uint32_t seed = 1) : a(seed) {}
	double next() {
		a += 0x6d2b79f5u;
		uint32_t t = (a ^ (a >> 15)) * (1u | a);
		t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t;
		return double(t ^ (t >> 14)) / 4294967296.0;
	}
	double range(double lo, double hi) { return lo + next() * (hi - lo); }
};

// distance between segment (a0,a1) and segment (b0,b1); outA = closest point on the first
inline double segSegDist(const V3& a0, const V3& a1, const V3& b0, const V3& b1, V3* outA) {
	const V3 d1 = a1 - a0, d2 = b1 - b0, r = a0 - b0;
	const double a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
	double s, t;
	if (a <= 1e-9 && e <= 1e-9) { s = 0; t = 0; }
	else if (a <= 1e-9) { s = 0; t = sat(f / e); }
	else {
		const double c = d1.dot(r);
		if (e <= 1e-9) { t = 0; s = sat(-c / a); }
		else {
			const double b = d1.dot(d2), den = a * e - b * b;
			s = den > 1e-9 ? sat((b * f - c * e) / den) : 0;
			t = (b * s + f) / e;
			if (t < 0) { t = 0; s = sat(-c / a); }
			else if (t > 1) { t = 1; s = sat((b - c) / a); }
		}
	}
	const V3 c1 = a0 + d1 * s, c2 = b0 + d2 * t;
	if (outA) *outA = c1;
	return c1.distTo(c2);
}

// ---------------- JSON ----------------
struct Json {
	enum Kind { JNull, JBool, JNum, JStr, JArr, JObj };
	Kind kind = JNull;
	double num = 0;
	bool flag = false;
	std::string str;
	std::vector<Json> arr;
	std::vector<std::pair<std::string, Json>> obj;

	static const Json& none() { static const Json n; return n; }
	const Json& operator[](const char* key) const {
		for (const auto& kv : obj) if (kv.first == key) return kv.second;
		return none();
	}
	const Json& operator[](size_t i) const { return i < arr.size() ? arr[i] : none(); }
	bool has(const char* key) const { return (*this)[key].kind != JNull; }
	size_t size() const { return kind == JArr ? arr.size() : obj.size(); }
	double n(double fallback = 0) const { return kind == JNum ? num : fallback; }
	bool truthy() const { return kind == JBool ? flag : kind == JNum ? num != 0 : kind == JStr ? !str.empty() : kind == JArr || kind == JObj; }
	const std::string& s() const { return str; }

	// Returns false and fills err on malformed input.
	static bool parse(const std::string& text, Json& out, std::string* err = nullptr);
	static std::string quote(const std::string& s);
};

bool readTextFile(const std::string& path, std::string& out);
bool writeTextFile(const std::string& path, const std::string& text);

} // namespace bh
