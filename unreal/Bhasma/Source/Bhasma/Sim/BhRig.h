// The web game's character rig (rig.js) and pose clips (anims.js), for the view: sixteen joints posed from a small
// set of numbers, two-bone IK for arms and legs. Not part of the game rules; hits use the exported sweep tracks.
// Everything here is in the character's own space: metres, y up, facing +z, unscaled (the kind's scale is applied
// by whoever draws it).
#pragma once
#include "BhCore.h"
#include <map>
#include <string>
#include <vector>

namespace bh {

struct World;
struct Enemy;

enum PoseKey {
	hipX, hipY, hipZ, hipYaw, hipPitch, hipRoll, spYaw, spPitch, spRoll, hdYaw, hdPitch,
	rAz, rEl, rR, bAz, bEl, lAz, lEl, lR, sAz, sEl,
	fLx, fLy, fLz, fRx, fRy, fRz, bodyPitch, bodyRoll, bodyY, pivotY, PK_count
};
struct Pose {
	double v[PK_count] = {};
	double& operator[](int k) { return v[k]; }
	double operator[](int k) const { return v[k]; }
};

struct Quat {
	double x = 0, y = 0, z = 0, w = 1;
	Quat operator*(const Quat& b) const;
	V3 rot(const V3& v) const;
	static Quat axis(int axis, double angle);                       // 0 x, 1 y, 2 z
	static Quat basis(const V3& X, const V3& Y, const V3& Z);       // from the three columns of a rotation matrix
};

enum Joint { J_hips, J_spine, J_chest, J_head, J_upR, J_foR, J_handR, J_upL, J_foL, J_handL, J_thR, J_shR, J_ftR, J_thL, J_shL, J_ftL, J_count };
struct JointXf { V3 pos; Quat rot; };
struct RigOut {
	JointXf j[J_count];
	V3 wBase, wTip, handR, handL, lTip, headPos, chestPos, bladeDir;
};
struct RigDef { double scale = 1, hunch = 0, hipH = 0.96, thighL = 0.47, shinL = 0.45, ankleH = 0.07, armU = 0.31, armF = 0.27, shW = 0.21, shH = 0.26, hipW = 0.095, wLen = 1, wBaseOff = 0, height = 1.8; };

struct ClipKey { double t = 0; int ease = 3; Pose p; };
struct Clip {
	std::vector<ClipKey> keys;   // empty: a single held pose
	Pose pose;
	double dur = 0;
	bool loop = false;
};

struct AnimTest { std::string kind, clip; double t = 0; double joints[J_count][7]; V3 wTip, handL; };
struct AnimData {
	Pose base, guard;
	std::map<std::string, Clip> player;
	std::map<std::string, Pose> enemyBase;
	std::map<std::string, std::map<std::string, Clip>> enemy;
	std::map<std::string, RigDef> rigs;
	std::vector<AnimTest> tests;
	bool load(const Json& j, std::string* err);
	const Clip* playerClip(const std::string& name) const { const auto it = player.find(name); return it == player.end() ? nullptr : &it->second; }
	const Clip* enemyClip(const std::string& kind, const std::string& name) const;
	double selfTest(std::string* worst = nullptr) const;   // largest distance, in metres, between a joint here and in the web game's recorded poses
};

double ease(int kind, double t);
void samplePose(const Clip& c, double t, Pose& out);
void lerpPose(Pose& out, const Pose& a, const Pose& b, double t);
void locoPose(Pose& out, const Pose& base, double ph, double speedN, double mx, double mz, double sprintK = 0, double armSwing = 1);
void applyRig(const RigDef& r, const Pose& P, RigOut& out);

// One figure's animation state: the pose it shows, blending from the one before whenever its state changes.
struct Animator {
	Pose pose, from;
	RigOut out;
	double fade = 1, fadeDur = 0.1, ph = 0, speedN = 0, guardK = 0, blockJolt = 0, lastT = 0, eyeGlow = 1;
	int lastState = -1;
	bool started = false;
	void player(const World& w, const AnimData& A, double runSpeed, double sprintSpeed, double dt);
	void enemy(const Enemy& e, const World& w, const AnimData& A, double dt);
private:
	void blend(const Pose& target, int state, double t, double fadeFor, double dt);
};

} // namespace bh
