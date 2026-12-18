"""간추린 핵심 단어 풀이 (자주 나오는 원어 약 500개).

keywords_ko.py의 자세한 풀이와 달리, 여기서는 사람이 쓴 부분과 데이터에서 세는 부분을 나눈다.
- 사람이 쓴 부분 (keywords_more.tsv): 우리말 제목, 사전(TBESH/TBESG) 뜻을 우리말로 옮긴 한두 문장
- 데이터에서 세는 부분: 성경에 나오는 횟수, 불가타가 옮긴 라틴어와 그 횟수(단어별 자동 짝짓기), 나오는 곳
- 라틴어 낱말의 우리말 뜻 (latin_ko.tsv): Lewis & Short의 첫 뜻을 짧게 옮긴 것

뜻풀이 문장에 인용한 구절(예: '창 2:7')은 그 절에 실제로 그 원어가 있는지 scripts/check_keywords.py로 검사한다.
"""
import collections
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
G = "헬라어: STEPBible TBESG(Abbott-Smith) · 라틴어: Lewis & Short(1879) · 횟수: 원문 데이터에서 셈"
H = "히브리어: STEPBible TBESH(Brown-Driver-Briggs 요약) · 라틴어: Lewis & Short(1879) · 횟수: 원문 데이터에서 셈"

# 라틴어 기본형 추정(simplemma)이 틀린 꼴을 바로잡는다
LEMMA_FIX = {
    "aer": "aes", "arieto": "aries", "castrum": "castra", "claudeo": "claudo", "coepio": "coepi",
    "laeto": "laetor", "longinquo": "longinquus", "pello": "pellis", "recta": "rectus", "vineus": "vinea",
    "uinea": "vinea", "mella": "mel", "pecu": "pecus", "votus": "votum", "puellus": "puella",
    "candelaber": "candelabrum", "mensus": "metior",
    # 분사꼴을 동사 기본형으로 모은다
    "consurgens": "consurgo", "timens": "timeo", "dormiens": "dormio", "convocans": "convoco",
    "exprobrans": "exprobro", "blasphemans": "blasphemo", "fluens": "fluo", "lotus": "lavo",
    "unctus": "ungo", "vinctus": "vincio", "scissus": "scindo", "dispersus": "dispergo",
    "confirmatus": "confirmo", "accinctus": "accingo", "iustificatus": "iustifico", "consummatus": "consummo",
    "sanatus": "sano", "impletus": "impleo", "vastatus": "vasto", "turbatus": "turbo",
    "contestatus": "contestor",
}
# 특정 낱말에서만 틀리는 기본형 (lugeo/luceo는 완료형 luxit이 같다)
STRONG_LEMMA_FIX = {
    ("H0056", "luceo"): "lugeo", ("G2246", "solus"): "sol", ("H0983", "securis"): "securus",
    ("H6833", "avus"): "avis", ("H6833", "aveo"): "avis", ("H1280", "serus"): "sera", ("H1516", "vallum"): "vallis",
}
# 음역이 비어 있거나 자음 하나뿐인 접두사 항목
TL_FIX = {"H9008": "ha"}
# 짝짓기에서 자주 끼어드는 기능어(원어 낱말의 번역이 아님)
LATIN_SKIP = set(
    "quisque unusquisque iste ita iuxta apud mecum quis quilibet aut sic similiter dum ideo statim contra "
    "adversus secus donec usque iterum ultra singulus intrinsecus quando antequam alioqui at confestim procul "
    "circa hinc numquid an suo urens".split()
)


def read_tsv(name, cols):
    rows = []
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line.strip():
                continue
            parts = line.split("\t")
            assert len(parts) == cols, (name, line[:40])
            rows.append(parts)
    return rows


def scan(data_dir):
    """원문 데이터를 한 번 훑어 Strong 번호별 횟수, 라틴어 짝, 나오는 곳, 사전 항목을 모은다."""
    occ = collections.Counter()
    lat = collections.defaultdict(collections.Counter)
    first = collections.defaultdict(dict)  # strong -> {book: (c, v)}
    lex = {}
    files = glob.glob(os.path.join(data_dir, "[0-9]*", "*.json"))
    for f in files:
        d = json.load(open(f, encoding="utf-8"))
        b, c = d["b"], d["c"]
        for k, e in d.get("lex", {}).items():
            lex.setdefault(k[:5], e)
        for v in d["verses"]:
            for w in v.get("w") or []:
                s = w[3][:5]
                occ[s] += 1
                if len(w) > 8 and w[8]:
                    l = LEMMA_FIX.get(w[8], w[8])
                    lat[s][STRONG_LEMMA_FIX.get((s, l), l)] += 1
                cur = first[s].get(b)
                if cur is None or (c, v["v"]) < cur:
                    first[s][b] = (c, v["v"])
    return occ, lat, first, lex


def pick_latin(strong, n, lat):
    """불가타 라틴어 짝 고르기. 드물게 나오는 낱말(5번 이하)은 한 번 짝지어진 것도 절반 이상이면 보여 준다."""
    tot = sum(lat[strong].values()) or 1
    rare = n <= 5
    picks = []
    for l, c in lat[strong].most_common(8):
        if l in LATIN_SKIP:
            continue
        if rare:
            if c / tot < 0.5:
                continue
        elif c < 3 or c / tot < 0.08:
            continue
        if l == "sum" and strong not in ("H1961", "G1510", "G1096"):  # '있다'가 아닌 낱말에 끼어든 sum
            continue
        picks.append((l, c))
        if len(picks) == (1 if rare else 3):
            break
    return picks


def make_entry(strong, ko, meaning, ctx):
    books, lko, (occ, lat, first, lex) = ctx
    e = lex[strong]
    hebrew = strong.startswith("H")
    n = occ[strong]
    picks = pick_latin(strong, n, lat)
    if picks:
        parts = [f"{l} ‘{lko[l]}’({c}번)" if l in lko else f"{l}({c}번)" for l, c in picks]
        word = "주로 " if len(picks) > 1 or n > 5 else ""
        latin = (f"불가타는 이 말을 {word}" + ", ".join(parts) + "으로 옮겼습니다. "
                 "횟수는 원어 낱말과 라틴어 낱말을 자동으로 짝지어 센 것이라 실제와 조금 다를 수 있습니다.")
    else:
        latin = "이 말에 자동으로 짝지어진 라틴어 낱말이 없습니다. 대조 탭에서 불가타 절 전체를 보세요."
    where = sorted(first[strong].items())[:4]
    refs = " · ".join(f"{books[b]} {c}:{v}" for b, (c, v) in where)
    more = " 등" if len(first[strong]) > 4 else ""
    note = " (책마다 처음 나오는 곳)" if len(first[strong]) > 1 else ""
    return {
        "id": "m-" + strong.lower(),
        "ko": ko,
        "orig": e["lemma"].lstrip("/"),  # 접두사 항목은 앞에 '/'가 붙어 있다
        "tr": "",
        "tl": TL_FIX.get(strong, e.get("tr", "")),
        "lang": "he" if hebrew else "grc",
        "la": " · ".join(l for l, _ in picks),
        "src": H if hebrew else G,
        "brief": True,
        "body": [
            ["원어의 뜻", f"{meaning} 성경 원문에 {n}번 나옵니다."],
            ["라틴어(불가타)", latin],
            ["나오는 곳", f"{refs}{more}{note}"],
        ],
    }


_CTX = {}


def context(data_dir):
    if data_dir not in _CTX:
        books = {x["i"]: x["ab"] for x in json.load(open(os.path.join(data_dir, "books.json"), encoding="utf-8"))}
        _CTX[data_dir] = (books, dict(read_tsv("latin_ko.tsv", 2)), scan(data_dir))
    return _CTX[data_dir]


def build_more(data_dir, skip=()):
    ctx = context(data_dir)
    lex = ctx[2][3]
    out = {}
    for strong, ko, meaning in read_tsv("keywords_more.tsv", 3):
        if strong in skip or strong not in lex:
            continue
        out[strong] = make_entry(strong, ko, meaning, ctx)
    return out


def short_rows():
    """kw_short/*.tsv: 나머지 모든 낱말의 짧은 풀이 (strong, 우리말 제목, 뜻 한두 문장)"""
    rows = []
    for f in sorted(glob.glob(os.path.join(HERE, "kw_short", "[0-9]*.tsv"))):
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                parts = line.rstrip("\n").split("\t")
                if not line.strip():
                    continue
                assert len(parts) in (2, 3), (f, line[:40])
                if len(parts) == 2:  # 드물게 나오는 낱말: 우리말 뜻만 적는다
                    ko = parts[1].replace(" · ", ", ")
                    if ko.endswith("(아람어)"):
                        parts.append(f"아람어 ‘{ko[:-5]}’입니다.")
                    else:
                        parts.append(f"‘{ko}’입니다.")
                rows.append(parts)
    return rows


def build_short(data_dir, skip=()):
    """짧은 풀이를 Strong 번호 앞 세 자리별 파일(data/kw/H12.json 등)로 나누어 쓴다. 절에 나오는 낱말 것만 불러온다."""
    ctx = context(data_dir)
    lex = ctx[2][3]
    shards = collections.defaultdict(dict)
    for strong, ko, meaning in short_rows():
        if strong in skip or strong not in lex:
            continue
        shards[strong[:3]][strong] = make_entry(strong, ko, meaning, ctx)
    out_dir = os.path.join(data_dir, "kw")
    os.makedirs(out_dir, exist_ok=True)
    for f in glob.glob(os.path.join(out_dir, "*.json")):
        os.remove(f)
    for k, v in shards.items():
        with open(os.path.join(out_dir, f"{k}.json"), "w", encoding="utf-8") as fh:
            json.dump(v, fh, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(out_dir, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(sorted(shards), fh)
    return sum(len(v) for v in shards.values())
