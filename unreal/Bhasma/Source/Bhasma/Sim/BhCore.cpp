#include "BhCore.h"
#include <cstdio>
#include <cstdlib>

namespace bh {

namespace {
struct Reader {
	const std::string& t;
	size_t i = 0;
	std::string err;
	explicit Reader(const std::string& text) : t(text) {}
	void ws() { while (i < t.size() && (t[i] == ' ' || t[i] == '\n' || t[i] == '\r' || t[i] == '\t')) i++; }
	bool fail(const char* what) { if (err.empty()) err = std::string(what) + " at " + std::to_string(i); return false; }
	bool lit(const char* word) { size_t k = 0; while (word[k]) { if (i + k >= t.size() || t[i + k] != word[k]) return false; k++; } i += k; return true; }
	static void utf8(std::string& o, unsigned cp) {
		if (cp < 0x80) o += char(cp);
		else if (cp < 0x800) { o += char(0xC0 | (cp >> 6)); o += char(0x80 | (cp & 0x3F)); }
		else if (cp < 0x10000) { o += char(0xE0 | (cp >> 12)); o += char(0x80 | ((cp >> 6) & 0x3F)); o += char(0x80 | (cp & 0x3F)); }
		else { o += char(0xF0 | (cp >> 18)); o += char(0x80 | ((cp >> 12) & 0x3F)); o += char(0x80 | ((cp >> 6) & 0x3F)); o += char(0x80 | (cp & 0x3F)); }
	}
	bool string(std::string& o) {
		if (t[i] != '"') return fail("expected string");
		i++;
		while (i < t.size() && t[i] != '"') {
			if (t[i] == '\\') {
				i++;
				if (i >= t.size()) return fail("bad escape");
				const char c = t[i++];
				if (c == 'n') o += '\n'; else if (c == 't') o += '\t'; else if (c == 'r') o += '\r'; else if (c == 'b') o += '\b'; else if (c == 'f') o += '\f';
				else if (c == 'u') {
					if (i + 4 > t.size()) return fail("bad \\u");
					unsigned cp = unsigned(std::strtoul(t.substr(i, 4).c_str(), nullptr, 16)); i += 4;
					if (cp >= 0xD800 && cp < 0xDC00 && i + 6 <= t.size() && t[i] == '\\' && t[i + 1] == 'u') {
						const unsigned lo = unsigned(std::strtoul(t.substr(i + 2, 4).c_str(), nullptr, 16)); i += 6;
						cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
					}
					utf8(o, cp);
				} else o += c;
			} else o += t[i++];
		}
		if (i >= t.size()) return fail("unterminated string");
		i++;
		return true;
	}
	bool value(Json& v) {
		ws();
		if (i >= t.size()) return fail("unexpected end");
		const char c = t[i];
		if (c == '{') {
			v.kind = Json::JObj; i++; ws();
			if (i < t.size() && t[i] == '}') { i++; return true; }
			for (;;) {
				ws();
				std::string key;
				if (!string(key)) return false;
				ws();
				if (i >= t.size() || t[i] != ':') return fail("expected ':'");
				i++;
				v.obj.emplace_back(std::move(key), Json());
				if (!value(v.obj.back().second)) return false;
				ws();
				if (i < t.size() && t[i] == ',') { i++; continue; }
				if (i < t.size() && t[i] == '}') { i++; return true; }
				return fail("expected ',' or '}'");
			}
		}
		if (c == '[') {
			v.kind = Json::JArr; i++; ws();
			if (i < t.size() && t[i] == ']') { i++; return true; }
			for (;;) {
				v.arr.emplace_back();
				if (!value(v.arr.back())) return false;
				ws();
				if (i < t.size() && t[i] == ',') { i++; continue; }
				if (i < t.size() && t[i] == ']') { i++; return true; }
				return fail("expected ',' or ']'");
			}
		}
		if (c == '"') { v.kind = Json::JStr; return string(v.str); }
		if (lit("true")) { v.kind = Json::JBool; v.flag = true; return true; }
		if (lit("false")) { v.kind = Json::JBool; v.flag = false; return true; }
		if (lit("null")) { v.kind = Json::JNull; return true; }
		char* end = nullptr;
		const double d = std::strtod(t.c_str() + i, &end);
		if (end == t.c_str() + i) return fail("unexpected character");
		i = size_t(end - t.c_str());
		v.kind = Json::JNum; v.num = d;
		return true;
	}
};
} // namespace

bool Json::parse(const std::string& text, Json& out, std::string* err) {
	Reader r(text);
	out = Json();
	const bool ok = r.value(out);
	if (!ok && err) *err = r.err;
	return ok;
}

std::string Json::quote(const std::string& s) {
	std::string o = "\"";
	for (const char c : s) {
		if (c == '"') o += "\\\""; else if (c == '\\') o += "\\\\"; else if (c == '\n') o += "\\n"; else if (c == '\r') o += "\\r"; else if (c == '\t') o += "\\t";
		else o += c;
	}
	return o + "\"";
}

bool readTextFile(const std::string& path, std::string& out) {
	FILE* f = nullptr;
#ifdef _MSC_VER
	if (fopen_s(&f, path.c_str(), "rb") != 0) f = nullptr;
#else
	f = std::fopen(path.c_str(), "rb");
#endif
	if (!f) return false;
	std::fseek(f, 0, SEEK_END);
	const long n = std::ftell(f);
	std::fseek(f, 0, SEEK_SET);
	out.assign(size_t(n > 0 ? n : 0), '\0');
	const size_t got = n > 0 ? std::fread(&out[0], 1, size_t(n), f) : 0;
	std::fclose(f);
	out.resize(got);
	return true;
}

bool writeTextFile(const std::string& path, const std::string& text) {
	FILE* f = nullptr;
#ifdef _MSC_VER
	if (fopen_s(&f, path.c_str(), "wb") != 0) f = nullptr;
#else
	f = std::fopen(path.c_str(), "wb");
#endif
	if (!f) return false;
	std::fwrite(text.data(), 1, text.size(), f);
	std::fclose(f);
	return true;
}

} // namespace bh
