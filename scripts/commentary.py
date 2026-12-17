"""Matthew Henry 성경 주석(Complete, 1706-1721, 퍼블릭 도메인; lyteword 마크다운판 CC0)을
장·절 범위별 JSON으로 바꾼다.

장 파일 구조: 머리말 → '## 소제목' → 인용 본문(> **¹** ...) → 주석 문단 → 다음 인용 본문 ...
인용 본문의 위첨자 절 번호로 주석이 다루는 절 범위를 정한다.
"""
import glob, os, re

SUP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")
VNUM = re.compile(r"^>\s*\*\*([⁰¹²³⁴⁵⁶⁷⁸⁹]+)\*\*")

def folder_name(en):
    if en == "SongofSolomon":
        return "song-of-solomon"
    return re.sub(r"^(\d)", r"\1-", en).lower()

def clean_md(s):
    s = re.sub(r"\\([.\-*_()\[\]#])", r"\1", s)
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()

def parse_chapter(path):
    text = open(path, encoding="utf-8").read()
    text = re.sub(r"^---\n.*?\n---\n", "", text, flags=re.S)  # 머리 정보(현대 편집자의 소개 문구)는 빼다
    lines = text.split("\n")
    intro, units = [], []
    heading, cur, mode = None, None, "intro"
    for ln in lines:
        if ln.startswith("# ") and mode == "intro":
            continue
        if ln.startswith("## "):
            heading = ln[3:].strip()
            mode = "head"
            continue
        m = VNUM.match(ln)
        if m or (ln.startswith(">") and cur is not None and cur["_q"]):
            if m:
                v = int(m.group(1).translate(SUP))
                if cur is None or not cur["_q"]:
                    cur = {"h": heading, "v": [v, v], "_q": True, "_t": []}
                    heading = None
                    units.append(cur)
                cur["v"][1] = max(cur["v"][1], v)
                cur["v"][0] = min(cur["v"][0], v)
            continue
        if cur is not None:
            if ln.strip() == "" and cur["_q"]:
                continue
            cur["_q"] = False
            cur["_t"].append(ln)
        elif mode == "intro":
            intro.append(ln)
        else:
            intro.append(ln)
    out = []
    for u in units:
        t = clean_md("\n".join(u["_t"]))
        if t:
            out.append({"h": u["h"], "v": u["v"], "t": t})
        elif out:
            out[-1]["v"][1] = max(out[-1]["v"][1], u["v"][1])
    return {"intro": clean_md("\n".join(intro)), "units": out}

def load_all(src, books):
    res = {}
    for b in books:
        fn = folder_name(b[6])
        d = glob.glob(f"{src}/mhenry-complete/volume-*/{fn}")
        if not d:
            continue
        for p in glob.glob(f"{d[0]}/*.md"):
            m = re.search(r"(?:chapter|psalm)-(\d+)\.md$", p)
            if m:
                res[(b[0], int(m.group(1)))] = parse_chapter(p)
    return res
