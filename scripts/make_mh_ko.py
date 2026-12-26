"""매튜 헨리 주석의 우리말 옮김(scripts/mh_ko/*.txt)을 public/data/mhko/{책}/{장}.json 으로 만든다.

줄마다 "장.단락.문단<TAB>우리말". 문단 번호는 영어 원문을 빈 줄로 나눈 순서와 같다.
원문 문단과 하나라도 짝이 안 맞거나, 원문에 없는 절을 인용하면 멈춘다.
"""
import glob, json, os, re, sys
R = os.path.join(os.path.dirname(__file__), "..")
D = os.path.join(R, "public/data")
krv = json.load(open(f"{D}/search/krv.json", encoding="utf-8"))
norm = lambda s: re.sub(r"[^가-힣]", "", s).replace("찌", "지")  # 개역한글의 옛 표기(-ㄹ찌어다)는 지로 맞춘다
text = "|".join(norm("".join(v)) for bk in krv for v in bk)  # 인용은 성경 전체에서 찾는다
bad, warn, have = [], [], {}
for f in sorted(glob.glob(f"{R}/scripts/mh_ko/*.txt")):
    b, c = map(int, re.match(r"(\d+)_(\d+)", os.path.basename(f)).groups())
    ko = {}
    for n, line in enumerate(open(f, encoding="utf-8"), 1):
        line = line.rstrip("\n")
        if not line: continue
        k, _, t = line.partition("\t")
        if not t.strip() or k in ko or not k.startswith(f"{c}."): bad.append(f"{f}:{n} {k}")
        ko[k] = t.strip()
    mh = json.load(open(f"{D}/mh/{b}/{c}.json", encoding="utf-8"))
    out = {"intro": ko.pop(f"{c}.intro", ""), "units": []}
    if bool(out["intro"]) != bool(mh["intro"]): bad.append(f"{b}.{c} intro")
    for i, u in enumerate(mh["units"]):
        ps = [p.strip() for p in re.split(r"\n\s*\n", u["t"]) if p.strip()]
        un = {"h": ko.pop(f"{c}.{i}.h", ""), "p": []}
        if not un["h"]: bad.append(f"{b}.{c}.{i}.h")
        for j, p in enumerate(ps, 1):
            t = ko.pop(f"{c}.{i}.{j}", "")
            if not t: bad.append(f"{b}.{c}.{i}.{j} 빠짐")
            un["p"].append(t)
            for v in re.findall(r"\((\d+)(?:[-,]\s?(\d+))*절", t):
                if int(v[0]) > len(krv[b-1][c-1]): bad.append(f"{b}.{c}.{i}.{j} 없는 절 {v[0]}")
            r = len(t) / max(1, len(p))
            if r < .17: warn.append(f"{b}.{c}.{i}.{j} 짧음 {r:.2f} ({len(p)}자)")
            for q in re.findall(r'"([^"]+)"', t):
                q0 = [norm(x) for x in re.split(r"…", q)]
                if any(len(x) > 7 and x not in text for x in q0): warn.append(f"{b}.{c}.{i}.{j} 인용 확인: {q}")
        out["units"].append(un)
    bad += [f"남는 줄 {k}" for k in ko]
    os.makedirs(f"{D}/mhko/{b}", exist_ok=True)
    json.dump(out, open(f"{D}/mhko/{b}/{c}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    have.setdefault(str(b), []).append(c)
json.dump(have, open(os.path.join(R, "src/mhko.json"), "w"), separators=(",", ":"))
print("\n".join(warn)); print("장", sum(map(len, have.values())), "경고", len(warn), "오류", len(bad)); print("\n".join(bad))
# 안내 문구에 쓸 책 이름
_names = {b["i"]: b["ko"] for b in json.load(open(f"{D}/books.json", encoding="utf-8"))}
_have = json.load(open(os.path.join(R, "src/mhko.json"), encoding="utf-8"))
def _label(b, cs):
    """책 이름. 일부 장만 옮겼으면 장 범위를 붙인다: 사도행전(1–3, 17–20장)"""
    if len(cs) == len(krv[b-1]): return _names[b]
    runs = []
    for c in sorted(cs):
        if runs and runs[-1][1] == c - 1: runs[-1][1] = c
        else: runs.append([c, c])
    return f"{_names[b]}({', '.join(str(x) if x == y else f'{x}–{y}' for x, y in runs)}장)"
json.dump([_label(int(b), _have[b]) for b in sorted(_have, key=int)], open(os.path.join(R, "src/mhko_names.json"), "w", encoding="utf-8"), ensure_ascii=False)
sys.exit(bool(bad))
