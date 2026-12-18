"""간추린 핵심 단어 풀이(keywords_more.tsv)와 짧은 낱말 풀이(kw_short/*.tsv)에 인용한 구절을 검사한다.

뜻풀이 문장에 '창 2:7'처럼 적은 구절마다, 그 절의 원문에 해당 Strong 번호의 낱말이 실제로 있는지 본다.
'다른 낱말'이라고 일부러 견주어 적은 구절은 목록에 나오므로 눈으로 확인한다.
사용법: python3 scripts/check_keywords.py public/data
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
data = sys.argv[1] if len(sys.argv) > 1 else "public/data"
books = json.load(open(os.path.join(data, "books.json"), encoding="utf-8"))
AB = {b["ab"]: b["i"] for b in books}
pat = re.compile(r"(?<![가-힣])(" + "|".join(sorted(map(re.escape, AB), key=len, reverse=True)) + r") (\d+):(\d+)")
cache = {}


def verse(b, c, v):
    if (b, c) not in cache:
        f = os.path.join(data, str(b), f"{c}.json")
        cache[(b, c)] = json.load(open(f, encoding="utf-8")) if os.path.exists(f) else None
    d = cache[(b, c)]
    return next((x for x in d["verses"] if x["v"] == v), None) if d else None


n = bad = 0
files = [os.path.join(HERE, "keywords_more.tsv")] + sorted(glob.glob(os.path.join(HERE, "kw_short", "[0-9]*.tsv")))
for line in (l for f in files for l in open(f, encoding="utf-8")):
    parts = line.rstrip("\n").split("\t")
    if len(parts) < 3:  # 우리말 뜻만 적은 줄에는 인용이 없다
        continue
    strong, ko, meaning = parts
    for m in pat.finditer(meaning):
        n += 1
        x = verse(AB[m.group(1)], int(m.group(2)), int(m.group(3)))
        if not (x and any(w[3][:5] == strong for w in x.get("w") or [])):
            bad += 1
            print(f"{strong} {ko} | {m.group(0)} | {meaning[max(0, m.start() - 40):m.end()]}")
print(f"검사한 인용 {n}곳, 원어가 없는 곳 {bad}곳")
