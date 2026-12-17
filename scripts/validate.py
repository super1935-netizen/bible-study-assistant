"""만든 데이터 전체를 검사한다.

사용법: python3 scripts/validate.py <원본 폴더> <public/data 폴더>
1. 개역한글 세 판 대조: 우리 본문과 다른 두 판이 모두 다른 절이 있는지
2. 모든 장 파일: 절 수, 관주 링크, 인물·지명, 사전 항목이 실제로 있는지
3. 대조 본문: 빠진 KJV·원문·라틴어가 없는지
4. 고유명사 교차 확인: 원문에 태깅된 인물·지명이 개역한글(한글 표기)·KJV(영어 이름)에 실제로 나오는지
5. 주석: 모든 절에 해당 주석 단락이 있는지
"""
import json, os, re, sys, random
from collections import Counter
sys.path.insert(0, os.path.dirname(__file__))
from books import BOOKS
from korean_names import ko_skeleton

SRC, DATA = sys.argv[1], sys.argv[2]
fails = Counter()
examples = {}
def fail(kind, msg):
    fails[kind] += 1
    examples.setdefault(kind, [])
    if len(examples[kind]) < 8:
        examples[kind].append(msg)

books = json.load(open(f"{DATA}/books.json"))
# ---- 1. 개역한글 세 판 대조
B = json.load(open(f"{SRC}/bible/json/ko_krv.json", encoding="utf-8-sig"))
norm = lambda t: re.sub(r"[\s―—\-.,;:?!'\"“”‘’()]", "", t)
krv_diff = 0
chapters = {}
for bk in books:
    for c in range(1, len(bk["verses"]) + 1):
        chapters[(bk["i"], c)] = json.load(open(f"{DATA}/{bk['i']}/{c}.json"))
for (b, c), d in chapters.items():
    try:
        bch = B[b - 1]["chapters"][c - 1]
    except IndexError:
        continue
    for v in d["verses"]:
        if v.get("j") or v["v"] > len(bch):
            continue
        other = bch[v["v"] - 1]
        if "포함" in other:
            continue
        if norm(other) != norm(v["t"]):
            krv_diff += 1
print("1. 개역한글: 두 번째 판과 글자가 다른 절", krv_diff, "(띄어쓰기·문장부호 제외)")

# ---- 2. 구조
total = 0
for (b, c), d in chapters.items():
    bk = books[b - 1]
    if len(d["verses"]) != bk["verses"][c - 1]:
        fail("절 수 불일치", (b, c))
    for v in d["verses"]:
        total += 1
        k = f"{b}.{c}.{v['v']}"
        for rk, votes, tsk in v["x"]:
            if rk not in d["refs"]:
                fail("관주 본문 없음", (k, rk))
            tb, tc, tv = map(int, rk.split("-")[0].split("."))
            tch = chapters.get((tb, tc))
            if not tch or not any(x["v"] == tv and not x.get("j") for x in tch["verses"]):
                fail("관주가 없는 절을 가리킴", (k, rk))
            if rk.split("-")[0] == k:
                fail("자기 자신을 관주로 가리킴", k)
        for e in v["e"]:
            if e not in d["ents"]:
                fail("인물·지명 항목 없음", (k, e))
        for w in v["w"]:
            if w[3] not in d["lex"] and not w[3].startswith("H90") and w[3]:
                fail("사전 항목 없음", (k, w[3]))
        if not v.get("j") and not v["t"].strip():
            fail("빈 본문", k)
print("2. 검사한 절", total)

# ---- 3. 대조 본문
no = Counter()
for (b, c), d in chapters.items():
    for v in d["verses"]:
        if v.get("j"):
            if v["p"]["en"] or v["w"]:
                fail("합쳐진 절에 자료가 남음", (b, c, v["v"]))
            continue
        p = v["p"]
        for f in ("en", "o", "la"):
            if not p[f]:
                no[f] += 1
                if f == "en":
                    fail("KJV 없음", (b, c, v["v"]))
print("3. 대조 본문이 없는 절 — KJV:", no["en"], "원문:", no["o"], "라틴어:", no["la"])

# ---- 4. 고유명사 교차 확인 (서로 독립된 자료끼리)
ko_ok = ko_tot = en_ok = en_tot = 0
for (b, c), d in chapters.items():
    for v in d["verses"]:
        if v.get("j"):
            continue
        en_text = " ".join(x[2] for x in v["p"]["en"]).lower()
        kt = v["t"].replace(" ", "")
        for eid in v["e"]:
            e = d["ents"][eid]
            if e.get("ko"):
                ko_tot += 1
                if e["ko"] in kt:
                    ko_ok += 1
                else:
                    fail("한글 이름이 본문에 없음", f"{b}.{c}.{v['v']} {e['name']}→{e['ko']}")
            names = [e["name"].replace("_", " ").lower()] + [a.lower() for a in e.get("alt", [])]
            en_tot += 1
            if any(n.split()[0][:4] in en_text for n in names if n):
                en_ok += 1
            else:
                fail("영어 이름이 KJV 절에 없음", f"{b}.{c}.{v['v']} {e['name']}")
print(f"4. 인물·지명 한글 표기가 개역한글 본문에 있음: {ko_ok}/{ko_tot} ({ko_ok/ko_tot:.2%})")
print(f"   인물·지명 영어 이름이 짝지은 KJV 절에 있음: {en_ok}/{en_tot} ({en_ok/en_tot:.2%})")

# ---- 5. 주석
mh_miss = 0
for (b, c), d in chapters.items():
    path = f"{DATA}/mh/{b}/{c}.json"
    if not os.path.exists(path):
        fail("주석 파일 없음", (b, c)); continue
    mh = json.load(open(path))
    for v in d["verses"]:
        vs = [x[1] for x in v["p"]["en"] if x[0] == c] or [v["v"]]
        if v.get("j"):
            continue
        if not any(u["v"][0] <= x <= u["v"][1] for u in mh["units"] for x in vs):
            mh_miss += 1
            fail("주석 단락 없음", (b, c, v["v"]))
print("5. 주석 단락을 찾지 못한 절:", mh_miss)

print("\n문제 종류별 수:")
for k, n in fails.most_common():
    print(f"  {k}: {n}  예) {examples[k][:5]}")
