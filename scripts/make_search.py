"""검색용 자료를 만든다.

- search/krv.json: 개역한글 본문 전체. [책][장][절] 순서의 배열(절 번호 - 1 자리에 본문, 없는 절은 "")
- search/ko.json: 개역한글 옛말·한자어 풀이(make_ko_gloss.py)
- search/kw.json: 모든 낱말 풀이의 찾아보기 목록. [키, 우리말 뜻, 원어, 음역(로마자), 라틴어, 종류(0 핵심·1 간추린·2 짧은), 한글 발음(정리해 둔 경우)]
사용법: python3 scripts/make_search.py public/data
"""
import glob
import json
import os
import sys


def make(data):
    books = json.load(open(os.path.join(data, "books.json"), encoding="utf-8"))
    krv = []
    for b in books:
        chs = []
        for c, n in enumerate(b["verses"], 1):
            d = json.load(open(os.path.join(data, str(b["i"]), f"{c}.json"), encoding="utf-8"))
            vs = [""] * max([n] + [v["v"] for v in d["verses"]])
            for v in d["verses"]:
                vs[v["v"] - 1] = "" if v.get("j") else v["t"]
            chs.append(vs)
        krv.append(chs)
    out = os.path.join(data, "search")
    os.makedirs(out, exist_ok=True)
    json.dump(krv, open(os.path.join(out, "krv.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from make_ko_gloss import make as make_ko
    make_ko(data, krv)

    rows = []
    main = json.load(open(os.path.join(data, "keywords.json"), encoding="utf-8"))
    seen = set()
    for k, e in main.items():
        if e["id"] in seen:  # 같은 항목을 여러 번호가 가리키는 경우
            continue
        seen.add(e["id"])
        rows.append([k, e["ko"], e["orig"], e.get("tl", ""), e.get("la", ""), 1 if e.get("brief") else 0, e.get("tr", "")])
    for f in sorted(glob.glob(os.path.join(data, "kw", "*.json"))):
        if f.endswith("index.json"):
            continue
        for k, e in json.load(open(f, encoding="utf-8")).items():
            rows.append([k, e["ko"], e["orig"], e.get("tl", ""), e.get("la", ""), 2, ""])
    json.dump(rows, open(os.path.join(out, "kw.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return sum(len(v) for c in krv for v in c), len(rows)


if __name__ == "__main__":
    n, k = make(sys.argv[1] if len(sys.argv) > 1 else "public/data")
    print(f"검색 자료: 본문 {n}절, 낱말 풀이 {k}개")
