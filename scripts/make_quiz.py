"""골든벨 문제은행(scripts/quiz/*.tsv)을 검사하고 src/quiz/bank.json으로 만든다.

검사: 칸 수, 정답이 근거 절 본문에 실제로 있는지(띄어쓰기 무시), 객관식 정답이 보기에 있는지,
      OX 풀이가 본문 그대로인지, 정답이 문제 글에 그대로 드러나지 않는지, 같은 문제가 없는지.
강의 문제(scripts/quiz/*_lectures.tsv)는 정답이 짧은 근거 인용 안에 있는지 검사한다. 강의 전문은 저장소에 넣지 않는다.
객관식의 '아닌 것' 문제는 반대로 정답이 본문에 없고 나머지 보기가 모두 본문에 있어야 한다.
"""
import collections
import hashlib
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BOOKS = {"hebrews": 58}
LECTURES = {
    "홍": ("홍정현 목사", "성경아카데미 신약 59. 히브리서 (2011년 9월 15일)", "https://www.youtube.com/watch?v=giH81nLIWNE"),
    "이": ("이상욱 목사", "성경아카데미 히브리서 (2020년 7월 23일)", "https://www.youtube.com/watch?v=h93flJi4s3U"),
}
squeeze = lambda s: re.sub(r"[^가-힣A-Za-z0-9]", "", s)


def main():
    krv = json.load(open(os.path.join(ROOT, "public/data/search/krv.json"), encoding="utf-8"))
    out, bad, seen = [], [], set()
    for name, b in BOOKS.items():
        for i, line in enumerate(open(os.path.join(HERE, "quiz", name + ".tsv"), encoding="utf-8"), 1):
            if not line.strip() or line.startswith("#"):
                continue
            p = [x.strip() for x in line.rstrip("\n").split("|")]
            err = lambda m: bad.append(f"{name}:{i} {p[0]} {m}")
            if len(p) != 6:
                err(f"칸 {len(p)}개")
                continue
            ref, level, kind, q, a, extra = p
            c, vs = ref.split(":")
            v1, _, v2 = vs.partition("-")
            c, v1, v2 = int(c), int(v1), int(v2 or v1)
            text = " ".join(krv[b - 1][c - 1][v - 1] for v in range(v1, v2 + 1))
            flat = squeeze(text)
            answers = [[x.strip() for x in part.split("/") if x.strip()] for part in re.split("[;>]", a)]
            choices = extra.split("/") if kind == "객" else []
            if level not in ("중", "상", "최상") or kind not in ("주", "객", "OX"):
                err("난이도·유형")
            if q in seen:
                err("같은 문제")
            seen.add(q)
            if kind == "주":
                for alt in answers:
                    if squeeze(alt[0]) not in flat:
                        err(f"정답 '{alt[0]}'이 본문에 없음")
                    if len(squeeze(alt[0])) > 1 and squeeze(alt[0]) in squeeze(q):
                        err(f"정답 '{alt[0]}'이 문제에 드러남")
            elif kind == "객":
                if a not in choices or len(set(choices)) != 4:
                    err("보기")
                neg = "않는 것" in q or "아닌" in q
                for ch in choices:
                    if (squeeze(ch) in flat) != ((ch != a) if neg else (ch == a)):
                        err(f"보기 '{ch}'")
            elif a not in ("O", "X") or squeeze(extra) not in flat:
                err("OX 풀이")
            out.append({"id": f"{b}.{c}.{v1}.{hashlib.md5(q.encode()).hexdigest()[:6]}", "b": b, "c": c, "v": v1, "v2": v2, "lv": level, "k": kind,
                        "q": q, "a": answers, "ord": ">" in a, "ch": choices, "t": text, "n": extra if kind == "OX" else ""})
        path = os.path.join(HERE, "quiz", name + "_lectures.tsv")
        for i, line in enumerate(open(path, encoding="utf-8"), 1):
            if not line.strip() or line.startswith("#"):
                continue
            p = [x.strip() for x in line.rstrip("\n").split("|")]
            err = lambda m: bad.append(f"{name}_lectures:{i} {m}")
            if len(p) != 9:
                err(f"칸 {len(p)}개")
                continue
            who, at, ref, level, kind, q, a, note, quote = p
            c, vs = ref.split(":")
            v1, _, v2 = vs.partition("-")
            c, v1, v2 = int(c), int(v1), int(v2 or v1)
            answers = [[x.strip() for x in part.split("/") if x.strip()] for part in re.split("[;>]", a)]
            if who not in LECTURES or not re.fullmatch(r"\d{2,3}:\d\d", at) or level not in ("중", "상", "최상") or kind not in ("주", "OX"):
                err("강사·시각·난이도·유형")
                continue
            if q in seen:
                err("같은 문제")
            seen.add(q)
            if len(quote) > 200 or not quote:
                err("인용 길이")
            if kind == "OX" and (a not in ("O", "X") or not note):
                err("OX 답·풀이")
            for alt in answers if kind == "주" else []:
                if not any(squeeze(x) in squeeze(quote) for x in alt):
                    err(f"정답 '{alt[0]}'이 인용에 없음")
                if len(squeeze(alt[0])) > 1 and squeeze(alt[0]) in squeeze(q):
                    err(f"정답 '{alt[0]}'이 문제에 드러남")
            sec = 0
            for x in at.split(":"):
                sec = sec * 60 + int(x)
            speaker, title, url = LECTURES[who]
            out.append({"id": f"{b}.L.{hashlib.md5(q.encode()).hexdigest()[:8]}", "b": b, "c": c, "v": v1, "v2": v2, "lv": level, "k": kind,
                        "q": q, "a": answers, "ord": ">" in a, "ch": [], "t": " ".join(krv[b - 1][c - 1][v - 1] for v in range(v1, v2 + 1)), "n": note,
                        "lec": {"speaker": speaker, "title": title, "url": f"{url}&t={sec}s", "time": at, "quote": quote}})
    if bad:
        raise SystemExit("\n".join(bad))
    os.makedirs(os.path.join(ROOT, "src/quiz"), exist_ok=True)
    json.dump(out, open(os.path.join(ROOT, "src/quiz/bank.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    json.dump(krv[57], open(os.path.join(ROOT, "src/quiz/hebrews.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(len(out), "문제", collections.Counter(x["lv"] for x in out), collections.Counter(x["k"] for x in out))
    print(sorted(collections.Counter(x["c"] for x in out).items()))


main()
