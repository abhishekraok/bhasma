// Standalone checks of the simulation core, with no Unreal involved:
//   simcheck <export dir> <out dir> [--golden] [--bot <runs>] [--skills novice,average,good] [--seed <n>]
// --golden compares the C++ level functions with the web game's recorded answers (unreal/export/golden.json).
// --bot plays the level with the ported bot and writes one record per run in the web baseline's format.
#include "../../Bhasma/Source/Bhasma/Sim/BhCore.h"
#include "../../Bhasma/Source/Bhasma/Sim/BhLevel.h"
#ifndef SIMCHECK_LEVEL_ONLY
#include "../../Bhasma/Source/Bhasma/Sim/BhGame.h"
#include "../../Bhasma/Source/Bhasma/Sim/BhBot.h"
#endif
#include <chrono>
#include <cstdio>
#include <cstring>

using namespace bh;

static bool loadJson(const std::string& path, Json& out) {
	std::string text, err;
	if (!readTextFile(path, text)) { std::printf("cannot read %s\n", path.c_str()); return false; }
	if (!Json::parse(text, out, &err)) { std::printf("%s: %s\n", path.c_str(), err.c_str()); return false; }
	return true;
}
static std::string num(double v) { char b[64]; std::snprintf(b, sizeof b, "%.9g", v); return b; }

static bool golden(const std::string& dir, const std::string& outDir) {
	Json jl, jg; std::string err;
	if (!loadJson(dir + "/level.json", jl) || !loadJson(dir + "/golden.json", jg)) return false;
	Level lv;
	if (!lv.load(jl, &err)) { std::printf("%s\n", err.c_str()); return false; }
	double eHeight = 0, eTerrain = 0, eWalk = 0, eResolve = 0, eRay = 0; int zoneBad = 0, camBad = 0;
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
	for (const Json& r : jg["camOK"]["rows"].arr)
		if (lv.camOK(r[size_t(0)].n(), r[size_t(1)].n(), r[size_t(2)].n()) != (r[size_t(3)].n() != 0)) camBad++;
	for (const Json& r : jg["camRay"]["rows"].arr)
		eRay = maxd(eRay, std::fabs(lv.camRay(V3(r[size_t(0)].n(), r[size_t(1)].n(), r[size_t(2)].n()), V3(r[size_t(3)].n(), r[size_t(4)].n(), r[size_t(5)].n())) - r[size_t(6)].n()));
	const double tol = 1e-4;
	const bool pass = eHeight <= tol && eTerrain <= tol && eWalk <= tol && eResolve <= tol && eRay <= tol && zoneBad == 0 && camBad == 0;
	const size_t points = jg["height"]["rows"].size() + jg["resolve"]["rows"].size() + jg["camOK"]["rows"].size() + jg["camRay"]["rows"].size();
	const std::string out = std::string("{\n \"passed\": ") + (pass ? "true" : "false") + ",\n \"points\": " + std::to_string(points) + ",\n \"toleranceMetres\": " + num(tol)
		+ ",\n \"maxError\": {\"height\": " + num(eHeight) + ", \"terrain\": " + num(eTerrain) + ", \"walkDistance\": " + num(eWalk) + ", \"pushOut\": " + num(eResolve) + ", \"cameraRay\": " + num(eRay)
		+ "},\n \"mismatches\": {\"zone\": " + std::to_string(zoneBad) + ", \"cameraClear\": " + std::to_string(camBad) + "}\n}\n";
	std::printf("%s", out.c_str());
	writeTextFile(outDir + "/m1-golden.json", out);
	return pass;
}

#ifndef SIMCHECK_LEVEL_ONLY
static bool botRuns(const std::string& dir, const std::string& outDir, int runs, const std::string& skills, uint32_t seed0) {
	Json jl, jc, js, jt;
	if (!loadJson(dir + "/level.json", jl) || !loadJson(dir + "/combat.json", jc) || !loadJson(dir + "/sweeps.json", js) || !loadJson(dir + "/text.json", jt)) return false;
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
	writeTextFile(outDir + "/m1-bot.json", out);
	const double secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
	std::printf("bot: %d runs per skill written to %s/m1-bot.json in %.1f s%s\n", runs, outDir.c_str(), secs, ok ? "" : " (stuck, NaN or out-of-bounds seen)");
	return ok;
}
#endif

int main(int argc, char** argv) {
	if (argc < 3) { std::printf("usage: simcheck <export dir> <out dir> [--golden] [--bot <runs>] [--skills a,b] [--seed n]\n"); return 2; }
	const std::string dir = argv[1], outDir = argv[2];
	bool ok = true; int runs = 0; std::string skills = "novice,average,good"; uint32_t seed = 20261119u; bool doGolden = false;
	for (int i = 3; i < argc; i++) {
		if (!std::strcmp(argv[i], "--golden")) doGolden = true;
		else if (!std::strcmp(argv[i], "--bot") && i + 1 < argc) runs = std::atoi(argv[++i]);
		else if (!std::strcmp(argv[i], "--skills") && i + 1 < argc) skills = argv[++i];
		else if (!std::strcmp(argv[i], "--seed") && i + 1 < argc) seed = uint32_t(std::strtoul(argv[++i], nullptr, 10));
	}
	if (doGolden) ok = golden(dir, outDir) && ok;
#ifndef SIMCHECK_LEVEL_ONLY
	if (runs > 0) ok = botRuns(dir, outDir, runs, skills, seed) && ok;
#endif
	return ok ? 0 : 1;
}
