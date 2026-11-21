// Standalone checks of the simulation core, with no Unreal involved:
//   simcheck <export dir> <out dir> [--level <n>] [--golden] [--flow] [--bot <runs>] [--skills novice,average,good] [--seed <n>]
//            [--grid x0 x1 z0 z1 step]
// --flow plays the boss fight from the last fire and checks the end of the level: the end screen comes up, and
// confirming it leaves for the next level, or returns to play after the last level.
// --golden compares the C++ level functions with the web game's recorded answers (unreal/export/l<n>/golden.json).
// --bot plays the level with the ported bot and writes one record per run in the web baseline's format.
// Level 1 writes m1-golden.json and m1-bot.json into the out dir, level n writes l<n>-golden.json and l<n>-bot.json.
#include "../../Bhasma/Source/Bhasma/Sim/BhCore.h"
#include "../../Bhasma/Source/Bhasma/Sim/BhLevel.h"
#ifndef SIMCHECK_LEVEL_ONLY
#include "../../Bhasma/Source/Bhasma/Sim/BhGame.h"
#include "../../Bhasma/Source/Bhasma/Sim/BhBot.h"
#include "../../Bhasma/Source/Bhasma/Sim/BhRig.h"
#endif
#include <chrono>
#include <cstdio>
#include <cstring>
#include <fstream>

using namespace bh;

static bool loadJson(const std::string& path, Json& out) {
	std::string text, err;
	if (!readTextFile(path, text)) { std::printf("cannot read %s\n", path.c_str()); return false; }
	if (!Json::parse(text, out, &err)) { std::printf("%s: %s\n", path.c_str(), err.c_str()); return false; }
	return true;
}
static std::string num(double v) { char b[64]; std::snprintf(b, sizeof b, "%.9g", v); return b; }

static std::string tagOf(int level) { return level == 1 ? "m1" : "l" + std::to_string(level); }
static std::string levelDir(const std::string& dir, int level) { return dir + "/l" + std::to_string(level); }

static bool golden(const std::string& dir, const std::string& outDir, int level) {
	Json jl, jg; std::string err;
	if (!loadJson(levelDir(dir, level) + "/level.json", jl) || !loadJson(levelDir(dir, level) + "/golden.json", jg)) return false;
	Level lv;
	if (!lv.load(jl, &err)) { std::printf("%s\n", err.c_str()); return false; }
	double eHeight = 0, eTerrain = 0, eWalk = 0, eResolve = 0, eRay = 0; int zoneBad = 0, camBad = 0, arrowBad = 0;
	for (const Json& r : jg["height"]["rows"].arr) {
		const double x = r[size_t(0)].n(), z = r[size_t(1)].n();
		eHeight = maxd(eHeight, std::fabs(lv.height(x, z) - r[size_t(2)].n()));
		eTerrain = maxd(eTerrain, std::fabs(lv.terrain(x, z) - r[size_t(3)].n()));
		eWalk = maxd(eWalk, std::fabs(lv.walkSd(x, z) - r[size_t(4)].n()));
		if (lv.zone(z) != int(r[size_t(5)].n())) zoneBad++;
	}
	for (const Json& r : jg["resolve"]["rows"].arr) {
		double x = r[size_t(0)].n(), z = r[size_t(1)].n();
		lv.gateOn = r[size_t(3)].n() != 0;
		lv.resolve(x, z, r[size_t(2)].n());
		eResolve = maxd(eResolve, maxd(std::fabs(x - r[size_t(4)].n()), std::fabs(z - r[size_t(5)].n())));
	}
	lv.gateOn = false;
	for (const Json& r : jg["camOK"]["rows"].arr) {
		if (lv.camOK(r[size_t(0)].n(), r[size_t(1)].n(), r[size_t(2)].n()) != (r[size_t(3)].n() != 0)) camBad++;
		if (lv.arrowStop(r[size_t(0)].n(), r[size_t(1)].n(), r[size_t(2)].n()) != (r[size_t(4)].n() != 0)) arrowBad++;
	}
	for (const Json& r : jg["camRay"]["rows"].arr)
		eRay = maxd(eRay, std::fabs(lv.camRay(V3(r[size_t(0)].n(), r[size_t(1)].n(), r[size_t(2)].n()), V3(r[size_t(3)].n(), r[size_t(4)].n(), r[size_t(5)].n())) - r[size_t(6)].n()));
	const double tol = 1e-4;
	const bool pass = eHeight <= tol && eTerrain <= tol && eWalk <= tol && eResolve <= tol && eRay <= tol && zoneBad == 0 && camBad == 0 && arrowBad == 0;
	const size_t points = jg["height"]["rows"].size() + jg["resolve"]["rows"].size() + jg["camOK"]["rows"].size() + jg["camRay"]["rows"].size();
	const std::string out = std::string("{\n \"passed\": ") + (pass ? "true" : "false") + ",\n \"level\": " + std::to_string(level) + ",\n \"points\": " + std::to_string(points) + ",\n \"toleranceMetres\": " + num(tol)
		+ ",\n \"maxError\": {\"height\": " + num(eHeight) + ", \"terrain\": " + num(eTerrain) + ", \"walkDistance\": " + num(eWalk) + ", \"pushOut\": " + num(eResolve) + ", \"cameraRay\": " + num(eRay)
		+ "},\n \"mismatches\": {\"zone\": " + std::to_string(zoneBad) + ", \"cameraClear\": " + std::to_string(camBad) + ", \"arrowStop\": " + std::to_string(arrowBad) + "}\n}\n";
	std::printf("%s", out.c_str());
	writeTextFile(outDir + "/" + tagOf(level) + "-golden.json", out);
	return pass;
}

// --grid x0 x1 z0 z1 step: the level functions sampled on a grid, for the art pass (terrain mesh, where to scatter).
// Writes l<n>-grid.bin (float32 per point: height, terrain, walk distance; rows of constant z) and l<n>-grid.json.
static bool grid(const std::string& dir, const std::string& outDir, int level, double x0, double x1, double z0, double z1, double step) {
	Json jl; std::string err;
	if (!loadJson(levelDir(dir, level) + "/level.json", jl)) return false;
	Level lv;
	if (!lv.load(jl, &err)) { std::printf("%s\n", err.c_str()); return false; }
	const int nx = int(std::floor((x1 - x0) / step + 0.5)) + 1, nz = int(std::floor((z1 - z0) / step + 0.5)) + 1;
	std::string bin; bin.resize(size_t(nx) * size_t(nz) * 3 * sizeof(float));
	float* out = reinterpret_cast<float*>(&bin[0]);
	for (int j = 0; j < nz; j++) for (int i = 0; i < nx; i++) {
		const double x = x0 + i * step, z = z0 + j * step;
		*out++ = float(lv.height(x, z)); *out++ = float(lv.terrain(x, z)); *out++ = float(lv.walkSd(x, z));
	}
	const std::string base = outDir + "/" + tagOf(level) + "-grid";
	std::ofstream f(base + ".bin", std::ios::binary);
	if (!f) { std::printf("cannot write %s.bin\n", base.c_str()); return false; }
	f.write(bin.data(), std::streamsize(bin.size())); f.close();
	writeTextFile(base + ".json", "{\"level\": " + std::to_string(level) + ", \"x0\": " + num(x0) + ", \"z0\": " + num(z0) + ", \"step\": " + num(step) + ", \"nx\": " + std::to_string(nx) + ", \"nz\": " + std::to_string(nz)
		+ ", \"fields\": [\"height\", \"terrain\", \"walkSd\"]}\n");
	std::printf("grid: level %d, %d x %d points every %g m -> %s.bin\n", level, nx, nz, step, base.c_str());
	return true;
}

#ifndef SIMCHECK_LEVEL_ONLY
static bool botRuns(const std::string& dir, const std::string& outDir, int level, int runs, const std::string& skills, uint32_t seed0) {
	Json jl, jc, js, jt;
	if (!loadJson(levelDir(dir, level) + "/level.json", jl) || !loadJson(dir + "/combat.json", jc) || !loadJson(dir + "/sweeps.json", js) || !loadJson(dir + "/text.json", jt)) return false;
	std::string err;
	GameData data;
	if (!data.load(jl, jc, js, jt, &err)) { std::printf("%s\n", err.c_str()); return false; }
	std::string out = "{\n \"runsPerSkill\": " + std::to_string(runs) + ",\n \"runs\": {";
	bool ok = true; size_t pos = 0; int nSkill = 0;
	const auto t0 = std::chrono::steady_clock::now();
	while (pos <= skills.size()) {
		size_t comma = skills.find(',', pos); if (comma == std::string::npos) comma = skills.size();
		const std::string skill = skills.substr(pos, comma - pos); pos = comma + 1;
		if (skill.empty()) continue;
		out += std::string(nSkill++ ? "," : "") + "\n  " + Json::quote(skill) + ": [";
		for (int i = 0; i < runs; i++) {
			World w(data, seed0 + uint32_t(i) * 7919u + uint32_t(nSkill) * 104729u);
			Bot bot(w, skill, seed0 * 31u + uint32_t(i) + uint32_t(nSkill) * 1000003u);
			while (!bot.done) { bot.tick(1.0 / 60); w.step(1.0 / 60); }
			if (bot.nan || bot.oob || !bot.stuck.empty()) ok = false;
			out += std::string(i ? "," : "") + "\n   " + bot.brief();
		}
		out += "\n  ]";
	}
	out += "\n }\n}\n";
	const std::string file = outDir + "/" + tagOf(level) + "-bot.json";
	writeTextFile(file, out);
	const double secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
	std::printf("bot: level %d, %d runs per skill written to %s in %.1f s%s\n", level, runs, file.c_str(), secs, ok ? "" : " (stuck, NaN or out-of-bounds seen)");
	return ok;
}
#endif

#ifndef SIMCHECK_LEVEL_ONLY
// --rig: the C++ rig against joint places recorded from the web game's rig (anims.json), for every kind of character
static bool rigCheck(const std::string& dir) {
	Json ja; std::string err, worst;
	if (!loadJson(dir + "/anims.json", ja)) return false;
	AnimData A;
	if (!A.load(ja, &err)) { std::printf("%s\n", err.c_str()); return false; }
	const double e = A.selfTest(&worst);
	const bool ok = !A.tests.empty() && e <= 1e-3;
	std::printf("rig: %zu poses of %zu kinds, worst joint off by %.6f m (%s): %s\n", A.tests.size(), A.rigs.size(), e, worst.c_str(), ok ? "ok" : "WRONG");
	return ok;
}

static bool flow(const std::string& dir, int level) {
	Json jl, jc, js, jt; std::string err;
	if (!loadJson(levelDir(dir, level) + "/level.json", jl) || !loadJson(dir + "/combat.json", jc) || !loadJson(dir + "/sweeps.json", js) || !loadJson(dir + "/text.json", jt)) return false;
	GameData data;
	if (!data.load(jl, jc, js, jt, &err)) { std::printf("%s\n", err.c_str()); return false; }
	const double dt = 1.0 / 60;
	for (uint32_t seed = 1; seed <= 20; seed++) { // the first run in which the bot wins
		World w(data, seed);
		Bot bot(w, "good", seed * 31u);
		bot.fromWell = true;
		while (!bot.done) { bot.tick(dt); w.step(dt); }
		if (!bot.cleared()) continue;
		w.input = Input();
		for (int i = 0; i < 60 * 12 && w.state != WState::End; i++) w.step(dt); // the end screen comes 11 s after the boss falls
		if (w.state != WState::End) { std::printf("flow: level %d: no end screen after the boss fell\n", level); return false; }
		w.input.press(A_confirm); w.step(dt);
		const WState want = data.nextLevel ? WState::Leaving : WState::Play;
		const bool ok = w.state == want;
		std::printf("flow: level %d: end screen, then %s: %s\n", level, data.nextLevel ? "leaves for the next level" : "back to play (the last level)", ok ? "ok" : "WRONG");
		return ok;
	}
	std::printf("flow: level %d: the bot did not beat the boss in 20 tries\n", level);
	return false;
}
#endif

int main(int argc, char** argv) {
	if (argc < 3) { std::printf("usage: simcheck <export dir> <out dir> [--level n] [--golden] [--flow] [--bot <runs>] [--skills a,b] [--seed n]\n"); return 2; }
	const std::string dir = argv[1], outDir = argv[2];
	bool ok = true; int runs = 0, level = 1; std::string skills = "novice,average,good"; uint32_t seed = 20261119u; bool doGolden = false, doFlow = false, doGrid = false;
	double g[5] = { 0, 0, 0, 0, 1 };
	for (int i = 3; i < argc; i++) {
		if (!std::strcmp(argv[i], "--golden")) doGolden = true;
		else if (!std::strcmp(argv[i], "--grid") && i + 5 < argc) { doGrid = true; for (int k = 0; k < 5; k++) g[k] = std::atof(argv[++i]); }
		else if (!std::strcmp(argv[i], "--flow")) doFlow = true;
		else if (!std::strcmp(argv[i], "--level") && i + 1 < argc) level = std::atoi(argv[++i]);
		else if (!std::strcmp(argv[i], "--bot") && i + 1 < argc) runs = std::atoi(argv[++i]);
		else if (!std::strcmp(argv[i], "--skills") && i + 1 < argc) skills = argv[++i];
		else if (!std::strcmp(argv[i], "--seed") && i + 1 < argc) seed = uint32_t(std::strtoul(argv[++i], nullptr, 10));
	}
	if (doGolden) ok = golden(dir, outDir, level) && ok;
	if (doGrid) ok = grid(dir, outDir, level, g[0], g[1], g[2], g[3], g[4]) && ok;
#ifndef SIMCHECK_LEVEL_ONLY
	for (int i = 3; i < argc; i++) if (!std::strcmp(argv[i], "--rig")) ok = rigCheck(dir) && ok;
	if (doFlow) ok = flow(dir, level) && ok;
	if (runs > 0) ok = botRuns(dir, outDir, level, runs, skills, seed) && ok;
#endif
	return ok ? 0 : 1;
}
