"""개역한글 옛말·한자어 풀이(scripts/ko_gloss/*.tsv)를 search/ko.json으로 만든다.

TSV 한 줄: 표제어, 한자(없으면 -), 종류(옛말/한자어/어미), 뜻, 찾을 꼴(쉼표로 구분)
- 찾을 꼴은 어절의 앞부분과 맞춘다. '='로 시작하면 어절 전체가 같을 때만 맞춘다.
- 종류가 '어미'이면 어절의 끝부분과 맞춘다.
개역한글 본문에 한 번도 나오지 않는 꼴은 빼고, 나오는 횟수(어절 수)를 n에 적는다.
"""
import collections
import glob
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))


def load_rows():
    rows = []
    for f in sorted(glob.glob(os.path.join(HERE, "ko_gloss", "*.tsv"))):
        for i, line in enumerate(open(f, encoding="utf-8"), 1):
            if not line.strip() or line.startswith("#"):
                continue
            p = line.rstrip("\n").split("\t")
            if len(p) != 5:
                raise SystemExit(f"{os.path.basename(f)}:{i}: 칸이 {len(p)}개입니다(5개여야 함)")
            h, hj, kind, m, forms = (x.strip() for x in p)
            if kind not in ("옛말", "한자어", "어미"):
                raise SystemExit(f"{os.path.basename(f)}:{i}: 종류 '{kind}'")
            rows.append((h, "" if hj == "-" else hj, kind, m, [x.strip() for x in forms.split(",") if x.strip()]))
    return rows


def make(data, krv):
    toks = collections.Counter(t for b in krv for c in b for v in c for t in re.findall(r"[가-힣]+", v))
    out = []
    dropped = []
    for h, hj, kind, m, forms in load_rows():
        keep, n = [], 0
        for fm in forms:
            if fm.startswith("="):
                c = toks[fm[1:]]
            elif kind == "어미":
                c = sum(v for t, v in toks.items() if t.endswith(fm) and t != fm)
            else:
                c = sum(v for t, v in toks.items() if t.startswith(fm))
            if c:
                keep.append(fm)
                n += c
        if not keep:
            dropped.append(h)
            continue
        e = {"h": h, "k": kind, "m": m, "f": keep, "n": n}
        if hj:
            e["hj"] = hj
        out.append(e)
    json.dump(out, open(os.path.join(data, "search", "ko.json"), "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    print(f"ko.json: {len(out)}개 (본문에 없어 뺀 것 {len(dropped)}개: {', '.join(dropped)})")
