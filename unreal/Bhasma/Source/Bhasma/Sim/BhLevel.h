// A level as the simulation sees it: 2D walkable shapes minus obstacles, plus a height function.
// A port of the collision and height half of src/level.js (level 1) and src/level2.js (level 2); the data
// comes from unreal/export/l<N>/level.json. The height functions are written out per level and chosen by `id`.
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

struct Arrive { int level = 1, somaMax = 3; double maxHp = 100, maxStam = 100, dmgMul = 1; }; // what the player starts a level with

struct Level {
	int id = 1;
	std::string bossKind = "boss";
	double tierHp = 1, tierDmg = 1; // enemies other than the boss: health and damage multipliers
	Arrive arrive;
	double orbitX = 0, orbitZ = 2.5; // what the title camera circles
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

	bool arrowStop(double x, double y, double z) const; // true where a wall would stop an arrow

	// height
	double terrain(double x, double z) const;
	double height(double x, double z) const;
	int zone(double z) const;

	void kindle(Shrine& s);
	void setArenaFires(bool on);

private:
	// level 1
	double seaK(double x, double z) const;
	double stepY(double z) const;
	double terrain1(double x, double z) const;
	double height1(double x, double z) const;
	// level 2
	double bundK(double x, double z) const;
	double stairY(double z) const;
	double profile(double z) const;
	double terrain2(double x, double z) const;
	double height2(double x, double z) const;
	double roofY(double x, double z) const; // roofs the camera must stay under (level2.js `ceil`)
	void clampInto(const Shape& s, double& x, double& z, double r) const;
	void obstacles(double& x, double& z, double r) const;
	mutable double nx = 0, nz = 0;
};

} // namespace bh
