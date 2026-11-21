// The game itself: data tables, player, enemies, projectiles, camera and flow.
// A port of src/player.js, src/enemies.js, src/camera.js and the flow in src/main.js on a fixed step.
// Nothing here draws or plays sound; the Unreal side reads this state and shows it.
#pragma once
#include "BhLevel.h"
#include <memory>

namespace bh {

// ---------------- data (unreal/export/combat.json, sweeps.json, text.json) ----------------
enum TrackPoint { TP_wBase, TP_wTip, TP_handR, TP_handL, TP_lTip, TP_chest, TP_head, TP_count };
// Where the weapon, hands, chest and head are during one clip, with the character at the origin facing +Z.
// Samples sit at the times in `t` (denser where the motion is fast); between them a straight line is within
// half a millimetre of the web game's pose. A track with n == 1 is a held pose.
struct Track {
	int n = 0;
	std::vector<double> t;
	std::vector<double> pts[TP_count];
	void sample(double time, V3* out) const; // all TP_count points at once
};
struct RigTracks {
	double scale = 1, weaponLen = 0;
	std::map<std::string, Track> clips;
	const Track* find(const std::string& name) const { const auto it = clips.find(name); return it == clips.end() ? nullptr : &it->second; }
};

struct PlayerAttack {
	std::string name, clip, next;
	double dur = 0, active0 = 0, active1 = 0, combo = 0, cancel = 0, stam = 0, dmg = 0, poise = 0, lunge0 = 0, lunge1 = 0, lungeDist = 0, hitstop = 0, kb = 0;
	bool heavy = false;
	const Track* track = nullptr;
};
struct RollDef { double dur = 0, iframe0 = 0, iframe1 = 0, cancel = 0, stam = 0, dist = 0; };
struct Aoe { double t = 0, r = 0, dmg = 0, stam = 0, kb = 0; bool atTip = false, heavyHit = false; };
struct Lunge { double a = 0, b = 0, d = 0; };
struct EnemyAttack {
	std::string id, hands;
	double dur = 0, dmg = 0, stam = 0, range = 0, minRange = 0, track = 0, track2a = 0, track2b = 0, cdLo = 0, cdHi = 0, w = 0, kb = 0;
	double shootAt = 0, wave = 0, leap0 = 0, leap1 = 0, air0 = 0, air1 = 0;
	double track3a = 0, track3b = 0, spin0 = 0, spin1 = 0, spinAngle = 0; // a third tracking window; a turn on the spot between spin0 and spin1
	bool hasMin = false, hasTrack2 = false, hasTrack3 = false, hasSpin = false, hasKb = false, hasStam = false, hasLeap = false, hasAir = false, hasAoe = false, heavyHit = false, closeOnly = false;
	int phase = 0;
	std::vector<double> bolts; // times at which a bolt from the sky is called down on the player
	std::vector<std::pair<double, double>> act; // windows in which the weapon hurts
	std::vector<Lunge> lunge;
	Aoe aoe;
	const Track* clip = nullptr;
};
struct EnemyDef {
	std::string kind, rig, name;
	double hp = 0, speed = 0, walk = 0, turn = 0, radius = 0, aggro = 0, poise = 0, tejas = 0, circle0 = 0, circle1 = 0, hitR = 0, guard = 0, height = 0, scale = 1;
	bool bounce = false, stationary = false, heavy = false, boss = false;
	std::vector<EnemyAttack> attacks;
	const RigTracks* tracks = nullptr;
	const Track *trBase = nullptr, *trKneel = nullptr, *trStag = nullptr, *trBroken = nullptr, *trDeath = nullptr, *trSit = nullptr, *trRise = nullptr, *trRoar = nullptr, *trStun = nullptr;
};
struct HintDef { double x = 0, z = 0, r = 0; std::string text; };
struct TextPair { std::string kn, en; };

struct LevelName { int id = 0; std::string num, kn, name, lore; }; // one entry of the start menu

// Everything one level needs: its own level.json plus the tables every level shares.
struct GameData {
	Level level; // as exported; every World starts from a copy
	std::vector<LevelName> levels; // all levels, in order
	int nextLevel = 0;             // the level after this one, or 0
	double pRadius = 0, pHeight = 0, pMaxHp = 0, pMaxStam = 0, walk = 0, run = 0, sprint = 0;
	int pSomaMax = 0;
	RollDef roll, back;
	std::map<std::string, PlayerAttack> attacks;
	std::map<std::string, EnemyDef> enemies;
	std::map<std::string, RigTracks> rigs;
	const Track *pBase = nullptr, *pGuard = nullptr, *pRoll = nullptr, *pBack = nullptr, *pHeal = nullptr, *pStag = nullptr, *pGBreak = nullptr, *pKd = nullptr, *pDeath = nullptr, *pRest = nullptr, *pKindle = nullptr, *pWake = nullptr;
	std::vector<TextPair> areas;
	TextPair bigKindled, bigDeath, bigSlain, titleText, pauseText, endText;
	std::string bossKn, phase2Hint, endLore;
	std::vector<HintDef> hints;

	// level: l<N>/level.json; the other three are shared by every level
	bool load(const Json& level, const Json& combat, const Json& sweeps, const Json& text, std::string* err);
};

// ---------------- input ----------------
enum Action : unsigned { A_dodge = 1, A_light = 2, A_heavy = 4, A_heal = 8, A_lock = 16, A_interact = 32, A_offer = 64, A_pause = 128, A_confirm = 256, A_targetLeft = 512, A_targetRight = 1024 };
// What a controller, a keyboard or the bot produces each step. `pressed` is consumed by the step.
struct Input {
	double moveX = 0, moveY = 0, lookDX = 0, lookDY = 0; // move: x right, y forward; look in radians
	bool sprint = false, block = false;
	unsigned pressed = 0;
	bool has(Action a) const { return (pressed & unsigned(a)) != 0; }
	void press(Action a) { pressed |= unsigned(a); }
};

struct World;
struct Enemy;

enum class HitRes { None, Dodged, Blocked, Broken, Dead, Hit, Killed };
struct HitInfo {
	double dmg = 0, stam = 0, kb = 0, poise = 0;
	bool hasStam = false, hasKb = false, heavy = false, unblockable = false;
	V3 dir, point;
	Enemy* from = nullptr;
};

// ---------------- player ----------------
enum class PState { Move, BlockHit, Roll, Attack, Heal, Stagger, GBreak, Kd, Rest, Kindle, Wake, Dead };
struct PlayerStats { int hitsTaken = 0, hitsDealt = 0, rolls = 0, dodged = 0, blocked = 0; };

struct Player {
	World& w;
	V3 pos, vel;
	double yaw = kPi, radius = 0.38, height = 1.78, maxHp = 100, hp = 100, maxStam = 100, stam = 100, dmgMul = 1, tejas = 0;
	int somaMax = 3, soma = 3, level = 1;
	PState state = PState::Move;
	double t = 0, lastAtkT = 9, bufT = 0, stamDelay = 0, invuln = 0, aimYaw = 0, healLeft = 0, groundY = 0, moved = 0, guardK = 0;
	const PlayerAttack* atk = nullptr;
	std::string atkName, lastAtk;
	unsigned buf = 0; // one buffered Action, or 0
	bool sprintLock = false, sprinting = false, guarding = false, hadPrev = false, healed = false, dead = false, backstep = false, dodgeFlag = false, denied = false;
	const RollDef* rollDef = nullptr;
	std::vector<Enemy*> hitSet;
	V3 rollDir{ 0, 0, -1 }, prevBase, prevTip;
	std::function<void()> onDone;
	PlayerStats stats;
	// for the view: which track is playing, and the rig points in the world
	const Track* track = nullptr;
	double trackT = 0, flash = 0;
	V3 rig[TP_count];

	explicit Player(World& world);
	bool isInvulnerable() const;
	void setState(PState s);
	void startScripted(PState s, std::function<void()> done);
	HitRes takeHit(const HitInfo& h);
	void revive(double x, double z, double yawIn);
	void update(double dt, const Input& inp);
	void animate(double dt);

private:
	void spend(double n) { stam = maxd(0, stam - n); stamDelay = 0.55; }
	void startRoll(double mx, double mz);
	void startAttack(unsigned kind, double mx, double mz);
	void startHeal();
	void die();
	void brake(double dt, double k) { const double f = std::exp(-k * dt); vel.x *= f; vel.z *= f; }
	void hits();
};

// ---------------- enemies ----------------
enum class EState { Idle, Alert, Fight, Attack, Stagger, Broken, Return, Dead, Sit, Rise, Roar, Stun };

struct Enemy {
	World& w;
	const EnemyDef& def;
	const SpawnDef& spawn;
	std::string kind;
	V3 pos, vel, knock;
	double yaw = 0, radius = 0, height = 0, hp = 0, poise = 0, guardHp = 0, poiseT = 0, t = 0, ts = 1, cd = 0, pickT = 0, stuckT = 0, sideT = 0, sideDir = 1, strafe = 1, strafeT = 0;
	double alertSoon = 0, leapDist = 0, dmgTaken = 1, blockJolt = 0, dmgK = 1; // dmgK: the level's damage multiplier (1 for a boss)
	EState state = EState::Idle;
	bool dead = false, gone = false, aggro = false, active = false, hasToken = false, airborne = false, stunned = false, invulnerable = false, awake = false, hasAlertSoon = false, hadPrev = false, strafing = false;
	int phase = 1, atkSeq = 0;
	const EnemyAttack* cur = nullptr;
	const EnemyAttack* next = nullptr;
	std::string lastId;
	std::vector<char> hitDone, evBolt;
	bool evShoot = false, evWave = false, evAoe = false;
	V3 prevBase, prevTip, prevL0, prevL1;
	// for the view
	const Track* track = nullptr;
	double trackT = 0, flash = 0, shrink = 1;
	V3 rig[TP_count];

	Enemy(World& world, const EnemyDef& d, const SpawnDef& s);
	virtual ~Enemy() = default;
	virtual void reset();
	virtual const EnemyAttack* pick(double dist);
	virtual HitRes takeHit(const HitInfo& h);
	virtual void onPoiseBreak();
	virtual void updateExtra(double dt, double dist, double toP) {}
	virtual void bolt(int i) {}
	virtual void update(double dt);
	virtual const Track* extraTrack() const { return nullptr; }
	void setState(EState s) { state = s; t = 0; }
	void release();
	void alert(bool silent = false);
	void startAttack(const EnemyAttack& a, double dist);
	void die(const V3& dir);

protected:
	void shoot();
	void areaHit(const Aoe& o);
	void hits(double dist, double dy);
	void animate();
};

struct Boss : Enemy {
	bool evRise = false, evRoar = false;
	double fireT = 0;
	using Enemy::Enemy;
	void reset() override;
	void wake();
	const EnemyAttack* pick(double dist) override;
	HitRes takeHit(const HitInfo& h) override;
	void onPoiseBreak() override;
	void updateExtra(double dt, double dist, double toP) override;
	const Track* extraTrack() const override;
};

// Trishiras, the boss of level 2: stands with his back to the stair until the player steps onto the penance ground.
struct Trishira : Boss {
	using Boss::Boss;
	void updateExtra(double dt, double dist, double toP) override;
	void bolt(int i) override; // marks the ground where the player stands; the sky strikes it a breath later
};

// ---------------- projectiles ----------------
// An arrow, a wave of fire along the ground (wave), or a mark on the ground that the sky strikes when its
// life runs out (bolt: radius r).
struct Projectile {
	bool wave = false, bolt = false, hit = false;
	int id = 0;
	V3 pos, prev, vel, dir;
	double life = 0, dmg = 0, r = 0;
	Enemy* owner = nullptr;
};
struct Projectiles {
	World& w;
	std::vector<Projectile> list;
	int nextId = 1;
	explicit Projectiles(World& world) : w(world) {}
	void arrow(const V3& from, const V3& dir, double speed, double dmg, Enemy* owner);
	void waveFrom(const V3& from, double yaw, double y);
	void boltAt(double x, double y, double z, double delay, double r, double dmg);
	void update(double dt);
};

// ---------------- camera ----------------
enum class CamMode { Play, Orbit, Fixed };
struct CameraRig {
	double yaw = kPi, pitch = 0.24, base = 4.5, curDist = 4.5, fov = 54, punchK = 0, idleT = 0, orbitT = 0, zoom = 0;
	CamMode mode = CamMode::Play;
	V3 pivot, orbitFocus;
	// result: eye position, the point looked at, roll in radians, vertical field of view in degrees
	V3 eye, look;
	double roll = 0, outFov = 54;
	void punch(double k) { punchK = mind(1.4, punchK + k); }
	void snap(const Player& p);
	void update(double dt, World& w);
};

// ---------------- what the screen shows, as plain state ----------------
// Text may hold {name} for an input glyph and the web game's small HTML (<br>, &nbsp;); the view cleans it.
struct Hud {
	std::string prompt, hint, areaKn, areaEn, bigKn, bigEn, bigCls, bossName;
	double hintT = 0, areaT = 0, bigT = 0, bossHp = 1;
	bool visible = false, bossOn = false;
	std::vector<std::pair<std::string, std::string>> endStats;
	void showHint(const std::string& text, double dur = 8) { hint = text; hintT = dur; }
	bool area(const std::string& kn, const std::string& en, double dur = 4.5) { if (bigT > 0) return false; areaKn = kn; areaEn = en; areaT = dur; return true; }
	void big(const TextPair& p, const std::string& cls, double dur) { areaT = 0; bigKn = p.kn; bigEn = p.en; bigCls = cls; bigT = dur; }
	void update(double dt) { if (hintT > 0) hintT -= dt; if (areaT > 0) areaT -= dt; if (bigT > 0) bigT -= dt; }
};

// Things that happened this step which a view may want to show or rumble for. Cleared at the start of each step.
struct GameEvent {
	enum Type { Ring, EnemyHit, PlayerHit, Blocked, GuardBreak, Rumble, Kindle, PickupTaken, EnemyDied, DeniedStamina, DeniedSoma, Strike } type; // Strike: a bolt lands at pos
	V3 pos;
	double a = 0, b = 0, c = 0;
};

// Leaving: the end screen was confirmed and there is a next level; the view loads it (the web game reloads the page).
enum class WState { Title, Play, Pause, End, Leaving };
struct Timer { double t = 0; std::function<void()> fn; };
struct Stain { V3 pos; double amount = 0; bool on = false; };

struct World {
	const GameData& data;
	Level level;
	Rng rng;
	Input input;
	Hud hud;
	CameraRig cam;
	Player player;
	Projectiles proj;
	std::vector<std::unique_ptr<Enemy>> enemies;
	Boss* boss = nullptr;
	std::vector<Enemy*> tokens;
	Enemy* lock = nullptr;
	Shrine* checkpoint = nullptr;
	WState state = WState::Title;
	std::vector<Timer> timers;
	std::vector<GameEvent> events;
	double time = 0, real = 0, slow = 1, stopT = 0, fadeT = 0, fade = 0, desatT = 0, desat = 0, trauma = 0, fxTime = 0, statT = 0;
	bool bossDead = false;
	int bossState = 0, deaths = 0, kills = 0;
	Stain stain;
	bool seenArea[3] = { false, false, false };
	std::vector<char> hintDone;

	World(const GameData& d, uint32_t seed);
	void step(double dt) { tick(dt); }
	void tick(double raw);
	void tp(double x, double z, double yaw);
	// hooks the entities call
	double rnd() { return rng.next(); }
	double rnd(double lo, double hi) { return rng.range(lo, hi); }
	void hitstop(double d) { stopT = maxd(stopT, d); }
	void shake(double a) { trauma = mind(1.0, trauma + a); }
	void after(double t, std::function<void()> fn) { timers.push_back(Timer{ t, std::move(fn) }); }
	void emit(GameEvent::Type type, const V3& pos, double a = 0, double b = 0, double c = 0) { events.push_back(GameEvent{ type, pos, a, b, c }); }
	void rumble(double weak, double strong, double ms) { emit(GameEvent::Rumble, V3(), weak, strong, ms); }
	void onEnemyHit(Enemy& e);
	void onEnemyDeath(Enemy& e);
	void onPlayerDeath();
	void onBossPhase();
	Enemy* pickLock(int sw = 0, double maxD = 20);
	double offerCost() const { return 200 + (player.level - 1) * 150; }
	bool tokenHas(const Enemy* e) const;
	void tokenAdd(Enemy* e);
	void tokenDel(Enemy* e);

private:
	void startGame();
	void resetEnemies();
	void kindle(Shrine& s);
	void rest(Shrine& s);
	void offer();
	void respawn();
	void bossSlain();
};

} // namespace bh
