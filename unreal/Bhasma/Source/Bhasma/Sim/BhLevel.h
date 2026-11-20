// The level as the simulation sees it: 2D walkable shapes minus obstacles, plus a height function.
// A port of the collision and height half of src/level.js; the data comes from unreal/export/level.json.
#pragma once
#include "BhCore.h"

namespace bh {

struct Shape { // t: 'c' circle, 'r' rectangle, 'p' path (a chain of segments with half-width w)
	char t = 'c';
	double x = 0, z = 0, r = 0, x0 = 0, x1 = 0, z0 = 0, z1 = 0, w = 0, pad = 0;
	std::vector<std::pair<double, double>> pts;
};
struct Circle { double x = 0, z = 0, r = 0, top = 0; };
struct Box { double x0 = 0, x1 = 0, z0 = 0, z1 = 0, top = 0; bool dyn = false; };
struct Shrine { std::string id, name; V3 pos; bool lit = false; int fire = -1; };
struct Pickup { std::string kind; V3 pos; bool taken = false; };
struct Fire { V3 pos; double size = 1; bool on = false, arena = false; int light = -1; };
struct LightSrc { V3 pos; std::string color; double intensity = 0, dist = 0; bool on = false, cast = false; };
struct SpawnDef { std::string kind; double x = 0, z = 0, yaw = 0; bool kneel = false, hasAggroR = false, hasGroup = false, hasLeash = false; double aggroR = 0, leash = 0; int group = 0; };

struct Level {
	std::vector<Shape> shapes;
	std::vector<Circle> circles;
	std::vector<Box> boxes;
	bool gateOn = false; // the one dyn box: solid only during the boss fight
	std::vector<double> zoneZ;
	double arenaX = 0, arenaZ = 0, arenaR = 0, arenaY = 0;
	double startX = 0, startZ = 0, startYaw = 0, bossGateZ = 0;
	std::vector<Shrine> shrines;
	std::vector<Pickup> pickups;
	std::vector<Fire> fires;
	std::vector<LightSrc> lights;
	std::vector<SpawnDef> spawns;

	bool load(const Json& j, std::string* err);

	// collision
	double sd(const Shape& s, double x, double z) const; // signed distance; for a path also sets the nearest point
	double walkSd(double x, double z) const;
	bool inside(double x, double z, double r = 0) const { return walkSd(x, z) + r <= 0; }
	void resolve(double& x, double& z, double r) const;
	bool camOK(double x, double y, double z) const;
	double camRay(const V3& a, const V3& b) const; // furthest clear fraction along a->b

	// height
	double terrain(double x, double z) const;
	double seaK(double x, double z) const;
	double stepY(double z) const;
	double height(double x, double z) const;
	int zone(double z) const;

	void kindle(Shrine& s);
	void setArenaFires(bool on);

private:
	void clampInto(const Shape& s, double& x, double& z, double r) const;
	void obstacles(double& x, double& z, double r) const;
	mutable double nx = 0, nz = 0;
};

} // namespace bh
