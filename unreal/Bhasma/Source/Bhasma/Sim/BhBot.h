// The playtest bot: a port of src/bot.js. It plays through World::input, exactly as a controller would,
// with reaction jitter and missed dodges per skill level, and records what happened.
#pragma once
#include "BhGame.h"

namespace bh {

struct BotSkill { double dodge = 0, block = 0, jitter = 0, think = 0; int greed = 0; double healAt = 0, patience = 0; };
struct BossAttempt { double dur = 0, bossHp = 0; bool win = false; int dealt = 0, took = 0, lvl = 0; };

struct Bot {
	World& w;
	BotSkill S;
	Rng rng;
	bool explore = true, done = false, fromWell = false;
	double maxT = 1500, t = 0;

	// results, with the web bot's field names where they are written out
	std::map<std::string, int> hitsBy, deathsBy;
	std::vector<std::pair<std::string, double>> sections; // zone or "bossDead" -> time first reached
	std::vector<std::string> stuck;
	std::vector<BossAttempt> bossTries;
	int deaths = 0, rolls = 0, nan = 0, oob = 0, somaUsed = 0, swingStarts = 0, swingChains = 0;
	int planNone = 0, planRoll = 0, planBlock = 0, hitWhenNone = 0, hitDespiteRoll = 0;

	Bot(World& world, const std::string& skill, uint32_t seed);
	void tick(double dt);
	std::string brief() const; // one JSON object, the shape of the web game's botBrief() plus kills and gameT
	bool cleared() const;

private:
	enum PlanKind { PlanNull, PlanNone, PlanRoll, PlanBlock };
	struct ThreatKey { int kind = -1, seq = 0, proj = 0; double start = 0, spawnX = 0; bool operator==(const ThreatKey& o) const { return kind == o.kind && seq == o.seq && proj == o.proj && start == o.start && spawnX == o.spawnX; } };
	size_t step = 0;
	PlanKind plan = PlanNull;
	bool planFired = false, hasKey = false, wasDead = false, rested = false, bossDeadSeen = false, climb = false, inAttempt = false, preDone = false;
	double planLead = 0, thinkT = 0, waitT = 0, stuckT = 0, useT = 0, useAge = 0, bossT = 0, lastHp = 0;
	int swings = 0, lastSoma = 0, lastZone = -1;
	ThreatKey planKey;
	std::string lastThreat;
	V3 lastPos;
	struct { double t0 = 0; int hits0 = 0, took0 = 0, lvl = 0; } att;

	void move(double dx, double dz, double k = 1);
	void stop() { w.input.moveX = 0; w.input.moveY = 0; }
	void lookToward(double yaw, double k = 0.08) { w.input.lookDX = -angDiff(w.cam.yaw, yaw) * k; }
	void checkStuck(double dt, const std::string& what);
	void fight(Enemy& e, double dt);
	void startAtWell();
	bool hasSection(const std::string& key) const;
};

} // namespace bh
