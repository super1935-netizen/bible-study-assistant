"""원본 데이터(개역한글, STEPBible, OpenBible, TSK, Easton)를 장별 JSON으로 변환한다.

사용법: python3 scripts/build_data.py <원본 데이터 폴더> <출력 폴더>
원본 폴더 구조는 README의 '데이터 다시 만들기' 절 참고.
"""
import glob, gzip, html, json, os, re, sys
from collections import defaultdict
from books import BOOKS, EASTON_BOOK

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

STEP2IDX = {b[3]: b[0] for b in BOOKS}
OSIS2IDX = {b[4]: b[0] for b in BOOKS}
TSK2IDX = {b[5]: b[0] for b in BOOKS}
IDX = {b[0]: b for b in BOOKS}

def key(b, c, v):
    return f"{b}.{c}.{v}"

# ---------------------------------------------------------------- 개역한글
# 기본 본문: bluesaurel 판. 독립된 개역한글 판 두 개(thiagobodruk, yuhwan)와 절마다 대조해서
# 두 판이 같고 이 판만 다른 곳(오탈자 3곳)을 고쳤다. scripts/validate.py 가 다시 확인한다.
KRV_FIXES = {
    (11, 19, 16): ("아벨므흘라", "아벨므홀라"),
    (13, 15, 17): ("베레갸", "베레야"),
    (44, 19, 27): ("경홀이", "경홀히"),
}
krv = {}  # key -> text
chapters = defaultdict(dict)  # (b,c) -> {v: text}
joined = {}  # 앞 절에 합쳐 번역된 절: key -> 앞 절 번호
name2idx = {b[6]: b[0] for b in BOOKS}
for bk in json.load(open(f"{SRC}/Korean-Bible-1961-KRV/bible_1961_krv.json")):
    b = name2idx[bk["book"]]
    for ch in bk["chapters"]:
        prev = None
        for vs in ch["verses"]:
            t = vs["text"].strip()
            v = vs["verse"]
            fx = KRV_FIXES.get((b, ch["chapter"], v))
            if fx:
                assert fx[0] in t, (b, ch["chapter"], v)
                t = t.replace(fx[0], fx[1])
            # 개역한글은 몇몇 절을 앞 절과 한 문장으로 옮겼다(예: 신 6:18-19).
            # 이 판은 그런 절에 앞 절 본문을 한 번 더 넣어 두었으므로, 본문을 비우고 '합쳐짐'으로 표시한다.
            if prev and t == prev[1]:
                joined[key(b, ch["chapter"], v)] = joined.get(key(b, ch["chapter"], prev[0]), prev[0])
                krv[key(b, ch["chapter"], v)] = ""
                chapters[(b, ch["chapter"])][v] = ""
                continue
            prev = (v, t)
            krv[key(b, ch["chapter"], v)] = t
            chapters[(b, ch["chapter"])][v] = t
# 삼상 30:31 은 30절에 합쳐 번역되어 이 판에는 절 자체가 없다(다른 판에는 "30절에 포함되어 있음")
krv["9.30.31"] = ""
chapters[(9, 30)][31] = ""
joined["9.30.31"] = 30
print("개역한글 절 수:", len(krv), "/ 앞 절에 합쳐진 절:", len(joined))

# ---------------------------------------------------------------- 개역한글 절 ↔ KJV 절 번호
# 원어(STEPBible), 교차 참조, KJV 는 모두 영어 성경(KJV) 절 번호를 쓴다.
# 개역한글과 절 수가 다른 장은 4곳뿐이며, 본문을 직접 읽고 아래처럼 짝을 정했다.
SPECIAL_MAP = {
    "22.6.13": ["22.6.13"], "22.6.14": ["22.6.13"],        # 아 6:13 을 개역한글은 두 절로 나눔
    "47.13.11": ["47.13.11", "47.13.12"],                   # 고후 13:11 끝에 KJV 12절(거룩한 입맞춤)이 들어 있음
    "47.13.12": ["47.13.13"], "47.13.13": ["47.13.14"],
    "64.1.14": ["64.1.14"], "64.1.15": ["64.1.14"],         # 요삼 14 을 개역한글은 두 절로 나눔
}
PARTIAL = {"22.6.13", "22.6.14", "64.1.14", "64.1.15"}  # KJV 한 절의 일부만 해당
K2E = {}
for k in krv:
    b, c, v = map(int, k.split("."))
    if k in joined:
        K2E[k] = []
    elif k in SPECIAL_MAP:
        K2E[k] = SPECIAL_MAP[k]
    else:
        K2E[k] = [k]
for k, h in joined.items():  # 합쳐진 절은 앞(대표) 절이 KJV 여러 절을 맡는다
    b, c, v = map(int, k.split("."))
    K2E[key(b, c, h)].append(k)
for lst in K2E.values():
    lst.sort(key=lambda x: tuple(map(int, x.split("."))))
E2K = {}
for k, lst in K2E.items():
    for e in lst:
        E2K.setdefault(e, k)

def clean(s):
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n\s*", "\n", s)
    return s.strip()

def short(s, n):
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + " …"

# ---------------------------------------------------------------- 사전 (TBESH/TBESG)
lex = {}
for f in glob.glob(f"{SRC}/step/Lexicons/TBES*"):
    for line in open(f, encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        dk = p[1].split(" ")[0] if len(p) > 1 else ""
        if len(p) < 8 or not re.match(r"^[HG]\d{4}[A-Za-z]?$", dk):
            continue
        lex[dk] = {"lemma": p[3], "tr": p[4], "pos": p[5], "gloss": p[6], "def": short(clean(p[7]), 700)}
print("사전 항목:", len(lex))

LEXMISS = []
def lexkey(s):
    """확장 Strong 번호를 사전 키로. 정확히 같은 번호가 없을 때만 기본 항목(G 접미)으로 대신한다."""
    if s in lex:
        return s
    base = re.match(r"^[HG]\d{4}", s)
    if base:
        for cand in (base.group(0) + "G", base.group(0)):
            if cand in lex:
                return cand
    LEXMISS.append(s)
    return None

def norm_uid(u):
    """'Naomi@Rut.1.2-', 'Mara|Naomi@Rut.1.2-', 'Bethlehem@Gen.35.16' 을 같은 키로"""
    u = u.split("|")[-1].strip()
    return re.sub(r"-[0-9A-Za-z]*(\(.*\))?$", "", u)

def sense_of(tag):  # noqa
    """'{H3117G=יוֹם=: day»day;_when:1_day;_when;_period}' -> ('1 day; when; period', None)"""
    m = re.search(r"»([^}]*)", tag)
    if not m:
        return None, None
    val = m.group(1)
    if "@" in val:
        return None, val
    parts = val.split(":", 1)
    return (parts[1] if len(parts) > 1 else parts[0]).replace("_", " ").strip(), None

# ---------------------------------------------------------------- 원어 (TAHOT/TAGNT)
words = defaultdict(list)  # key -> [[원어, 음역, 영어, strong, morph, 문맥 의미, 사본 표시]]
word_ents = defaultdict(list)  # key -> [정규화된 인물·지명 id]  (단어 단위 태깅)
# 예: "Gen.1.1#01=L", "Psa.23.0(23.1)#01=L"(히브리어 절 번호), "2Co.13.12[13.13]#..."(대괄호 = KJV 절 번호),
#     "Jhn.7.53{8.1}#..."(중괄호 = 일부 사본의 다른 위치)
REF = re.compile(r"^([0-9A-Za-z]{3})\.(\d+)\.(\d+)(?:\([^)]*\))?(?:\[(\d+)\.(\d+)\])?(?:\{[^}]*\})?#\d+=([^\t]+)")

def ref_key(m):
    """KJV 절 번호 기준 키"""
    if m.group(4):
        return key(STEP2IDX[m.group(1)], int(m.group(4)), int(m.group(5)))
    return key(STEP2IDX[m.group(1)], int(m.group(2)), int(m.group(3)))
for f in sorted(glob.glob(f"{SRC}/step/Translators Amalgamated OT+NT/TAHOT*")):
    for line in open(f, encoding="utf-8"):
        m = REF.match(line)
        if not m or m.group(1) not in STEP2IDX:
            continue
        typ = m.group(6)
        if not (typ.startswith("L") or typ.startswith("Q") or typ.startswith("R")):
            continue
        p = line.rstrip("\n").split("\t")
        k = ref_key(m)
        main = re.search(r"\{([HG]\d{4}[A-Za-z]?)\}", p[4])
        main = main.group(1) if main else p[4].split("/")[0]
        tag = re.search(r"\{" + re.escape(main) + r"=[^}]*\}", p[11]) if len(p) > 11 else None
        sense, ent = sense_of(tag.group(0)) if tag else (None, None)
        if ent:
            word_ents[k].append((ent, main))
        lk = lexkey(main)
        words[k].append([p[1].replace("/", "").replace("\\", ""), p[2].replace("/", "").replace("\\", ""),
                         p[3].replace("/ ", " ").replace("/", ""), lk or main, p[5], sense or "", ""])
for f in sorted(glob.glob(f"{SRC}/step/Translators Amalgamated OT+NT/TAGNT*")):
    for line in open(f, encoding="utf-8"):
        m = REF.match(line)
        if not m or m.group(1) not in STEP2IDX:
            continue
        typ = m.group(6).split("(")[0]
        inNA, inTR = "N" in typ, "K" in typ or "k" in typ
        if not inNA and not inTR:
            continue
        p = line.rstrip("\n").split("\t")
        k = ref_key(m)
        gm = re.match(r"(.*?)\s*\((.*)\)", p[1])
        grk, tr = (gm.group(1), gm.group(2)) if gm else (p[1], "")
        sm = p[3].split("=")
        sub = p[9] if len(p) > 9 else ""
        sense = ""
        if "»" in sub:
            _, ent = sense_of("{" + sub + "}")
            if ent:
                word_ents[k].append((ent, sm[0]))
        elif sub and sub not in (p[4].split("=")[-1], p[2]):
            sense = sub
        lk = lexkey(sm[0])
        words[k].append([grk, tr, p[2], lk or sm[0], sm[1] if len(sm) > 1 else "", sense,
                         "" if inNA and inTR else ("TR" if inTR else "NA")])
print("원어 태깅 절 수:", len(words), "/ 사전에 없는 번호:", len(LEXMISS), sorted(set(LEXMISS))[:20])

def rekey(d):
    """KJV 절 번호로 된 자료를 개역한글 절 번호로 옮긴다(K2E 참고)."""
    out = defaultdict(list)
    for k, lst in K2E.items():
        for e in lst:
            if e in d:
                out[k].extend(d[e])
    return out

def join_orig(ws):
    out = ""
    for w in ws:
        if w[6] == "NA":  # 헬라어: KJV의 바탕인 공인 본문(TR) 읽기만
            continue
        out += w[0] if (not out or out.endswith("־")) else " " + w[0]
    return out

ORIG_TEXT = {e: join_orig(ws) for e, ws in words.items()}  # KJV 절 → 원문 읽기 본문
WORDS_KJV = dict(words)  # 라틴어 단어 짝짓기에 쓴다(안의 단어 목록은 같은 객체)
words, word_ents = rekey(words), rekey(word_ents)

# ---------------------------------------------------------------- 교차 참조
def parse_osis(r):
    m = re.match(r"^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)$", r)
    if not m or m.group(1) not in OSIS2IDX:
        return None
    return (OSIS2IDX[m.group(1)], int(m.group(2)), int(m.group(3)))

xref = defaultdict(dict)  # from key -> {to start key: [end key|None, votes, tsk]}
for line in open(f"{SRC}/xref/data/00_raw/openbible/cross_references.txt", encoding="utf-8"):
    p = line.rstrip("\n").split("\t")
    if len(p) < 3 or not p[2].lstrip("-").isdigit():
        continue
    a = parse_osis(p[0])
    rng = p[1].split("-")
    s = parse_osis(rng[0])
    e = parse_osis(rng[1]) if len(rng) > 1 else None
    if not a or not s:
        continue
    xref[key(*a)][key(*s)] = [key(*e) if e else None, int(p[2]), 0]
for f in glob.glob(f"{SRC}/xref/data/00_raw/souliberty/*.json"):
    for _, item in json.load(open(f)).items():
        bk, c, v = item["v"].split()
        fk = key(TSK2IDX[bk], int(c), int(v))
        for r in item.get("r", {}).values():
            rb, rc, rv = r.split()
            tk = key(TSK2IDX[rb], int(rc), int(rv))
            if tk in xref[fk]:
                xref[fk][tk][2] = 1
            else:
                xref[fk][tk] = [None, 0, 1]

def to_krv(ek):
    """KJV 절 번호 → 개역한글 절 번호(합쳐진 절은 대표 절로)"""
    return E2K.get(ek, ek) if ek else ek

def top_refs(k):
    best = {}
    for e in K2E[k]:
        for tk, (ek, votes, tsk) in xref.get(e, {}).items():
            tk2, ek2 = to_krv(tk), to_krv(ek)
            if tk2 not in krv or tk2 == k:
                continue
            if ek2 == tk2:
                ek2 = None
            if votes < 3 and not tsk:
                continue
            score = votes + (8 if tsk else 0) + (10 if tsk and votes >= 3 else 0)
            if tk2 not in best or best[tk2][0] < score:
                best[tk2] = (score, tk2, ek2, votes, tsk)
    cands = sorted(best.values(), key=lambda x: -x[0])
    return cands[:10]

# ---------------------------------------------------------------- 인물·지명 (TIPNR) + Easton
easton = json.load(open(f"{SRC}/easton/eastons.json"))
ents = {}
ent_by_verse = defaultdict(list)
STRONG2UIDS = defaultdict(set)
REFX = re.compile(r"([0-9A-Za-z]{3})\.(\d+)\.(\d+)")
tip = open(glob.glob(f"{SRC}/step/Proper Nouns/*")[0], encoding="utf-8").read()
recs = re.split(r"\n\$=+\s*(PERSON\(s\)|PLACE|OTHER|PLACE\+PERSON)?[^\n]*\n", tip)
kind = None
for chunk in recs:
    if chunk in ("PERSON(s)", "PLACE", "OTHER", "PLACE+PERSON"):
        kind = chunk
        continue
    if kind is None or not chunk:
        continue
    lines = chunk.split("\n")
    head = lines[0].split("\t")
    if "@" not in head[0] or "=" not in head[0]:
        continue
    uid = head[0].split("=")[0]
    name = uid.split("@")[0]
    e = {"id": uid, "name": name, "kind": "person" if kind.startswith("PERSON") else ("place" if kind.startswith("PLACE") else "other")}
    summ = next((h for h in head if h.startswith("#")), "")
    e["summary"] = clean(summ[1:]).replace(")\n", "\n").replace(") \n", "\n")
    if e["kind"] == "person":
        e["period"] = head[1] if len(head) > 1 else ""
    if e["kind"] == "place":
        mm = re.search(r"maps/@(-?[\d.]+),(-?[\d.]+)", chunk)
        if mm:
            e["geo"] = [round(float(mm.group(1)), 4), round(float(mm.group(2)), 4)]
    orig = []
    for ln in lines[1:]:
        if ln.startswith("– ") and not ln.startswith("– Total") and "Variant" not in ln.split("\t")[0]:
            p = ln.split("\t")
            if len(p) >= 5:
                ds = p[2].split("«")[0].strip()
                STRONG2UIDS[ds].add(uid)
                STRONG2UIDS["base:" + ds[:5]].add(uid)
                om = re.search(r"=([^\t]+)$", p[2])
                if om:
                    if om.group(1).strip() not in orig:
                        orig.append(om.group(1).strip())
                for alt in re.split(r";\s*", p[3]):
                    a = alt.split("=")[0].strip()
                    if a and not a.startswith("[") and a not in e.setdefault("alt", []):
                        e["alt"].append(a)
                for r in REFX.finditer(p[4]):
                    if r.group(1) in STEP2IDX:
                        ent_by_verse[key(STEP2IDX[r.group(1)], int(r.group(2)), int(r.group(3)))].append(uid)
        elif ln.startswith("@Brief="):
            e["brief"] = ln[7:].split("\t")[0].strip()
    e["orig"] = orig[:3]
    ents[uid] = e
def norm_key(u):
    u = u.split("|")[-1]
    name, _, rest = u.partition("@")
    r = re.search(r"[0-9A-Za-z]{3}\.\d+\.\d+[a-z]?", rest)
    return re.sub(r"[^a-z]", "", name.lower()) + "@" + (r.group(0) if r else rest)

def norm_name(u):
    return re.sub(r"[^a-z]", "", u.split("|")[-1].split("@")[0].lower())

ent_by_verse = rekey(ent_by_verse)
NORM, BYNAME, ENTREFS = {}, defaultdict(list), defaultdict(set)
for uid in ents:
    NORM.setdefault(norm_key(uid), uid)
    BYNAME[norm_name(uid)].append(uid)
for vk, uids in ent_by_verse.items():
    for uid in uids:
        ENTREFS[uid].add(vk)
TAGMISS = set()

def verse_entities(k):
    """원문 단어에 붙은 인물·지명 태그로 연결한다. 원어 자료가 없는 절만 TIPNR 언급 목록을 쓴다."""
    if k in words:
        out = []
        for n, strong in word_ents.get(k, []):
            uid = NORM.get(norm_key(n))
            if not uid:
                # 표기가 조금 다른 태그: 같은 이름 또는 같은 원어 번호를 가진 항목 중
                # 이 절을 언급 목록에 가진 항목이 하나뿐일 때만 연결한다
                byname = BYNAME.get(norm_name(n), [])
                bystrong = list(STRONG2UIDS.get(strong, ()) or STRONG2UIDS.get("base:" + strong[:5], ()))
                for c in ([u for u in byname if k in ENTREFS[u]],
                          [u for u in bystrong if k in ENTREFS[u]],
                          [u for u in byname if u in bystrong],   # 이름과 원어 번호가 모두 같은 항목
                          bystrong):                               # 그 원어 번호를 쓰는 항목이 하나뿐
                    if len(c) == 1:
                        uid = c[0]
                        break
            if uid:
                out.append(uid)
            else:
                TAGMISS.add((n, k))
        return list(dict.fromkeys(out))
    return list(dict.fromkeys(ent_by_verse.get(k, [])))

namecount = defaultdict(int)
for e in ents.values():
    namecount[e["name"]] += 1
for e in ents.values():
    defs = easton.get(e["name"])
    if defs and namecount[e["name"]] == 1 and len(defs) == 1:
        e["easton"] = short(defs[0]["definition"], 1500)
print("인물·지명:", len(ents))

# ---------------------------------------------------------------- 한글 표기
from korean_names import best_korean_name, verse_stems, OVERRIDES, EXACT, TOKEN, NAMESET, confident, DISTP, PARTICLES
verse_ents = {k: verse_entities(k) for k in krv}
ent_verses = defaultdict(list)
for k, es in verse_ents.items():
    for uid in es:
        ent_verses[uid].append(k)
df = defaultdict(int)
for t in krv.values():
    for c in verse_stems(t):
        df[c] += 1
    for tok in set(TOKEN.findall(t)):
        EXACT[tok] = EXACT.get(tok, 0) + 1
        for pt in PARTICLES:
            if tok.endswith(pt) and len(tok) > len(pt):
                DISTP.setdefault(tok[: -len(pt)], set()).add(pt)
NAMESET.update(OVERRIDES.values())
for uid, vs in ent_verses.items():  # 1차: 확실한 이름 모으기
    e = ents[uid]
    texts = [krv[k] for k in vs[:300]]
    ko = best_korean_name(texts, [e["name"].replace("_", " ")], [], df)
    if ko and confident(texts, e["name"].replace("_", " "), ko):
        NAMESET.add(ko)
print("1차 확정 이름:", len(NAMESET))
named = 0
for uid, vs in ent_verses.items():
    e = ents[uid]
    texts = [krv[k] for k in vs[:300]]
    ko = OVERRIDES.get(e["name"]) or best_korean_name(texts, [e["name"].replace("_", " ")], e.get("alt", []), df)
    if ko:
        e["ko"] = ko
        named += 1
print("한글 표기를 찾은 인물·지명:", named, "/", len(ent_verses))

# ---------------------------------------------------------------- 대조 본문: KJV, 원문, 라틴어(불가타)
from vulgate_align import align_book, tvtms_latin
KJV = json.load(open(f"{SRC}/bible/json/en_kjv.json", encoding="utf-8-sig"))
VUL = json.load(open(f"{SRC}/bible/json/la_vulg.json", encoding="utf-8-sig"))
TV = tvtms_latin(glob.glob(f"{SRC}/step/Versification/TVTMS*")[0], STEP2IDX)
def kjv_text(e):
    b, c, v = map(int, e.split("."))
    try:
        return re.sub(r"\s+([,.;:?!])", r"\1", KJV[b - 1]["chapters"][c - 1][v - 1]).strip()
    except IndexError:
        return None
E2L = defaultdict(list)    # KJV 절 → 라틴어 (장, 절, 본문, 표시)
VOK = VTOT = 0
VBAD = []
for bk in BOOKS:
    bi = bk[0]
    lch = VUL[bi - 1]["chapters"]
    pairs, (ok, tot, bad) = align_book(bi, KJV[bi - 1]["chapters"], lch, TV)
    VOK += ok; VTOT += tot
    VBAD += [(bk[2],) + x for x in bad]
    for n, (es, ls) in enumerate(pairs):
        if not ls:
            continue
        lt = [(c, v, lch[c - 1][v - 1].strip()) for c, v in ls]
        if es:
            for c, v in es:
                E2L[key(bi, c, v)].extend([(lc, lv, t, "" if len(es) == 1 else "공유") for lc, lv, t in lt])
        else:
            # 라틴어에만 있는 절(시편 표제, 에스더·다니엘 추가 본문): 장 첫 절이면 다음 절에, 아니면 앞 절에 붙인다
            tgt = None
            rng = range(n + 1, len(pairs)) if ls[0][1] == 1 else range(n - 1, -1, -1)
            for m in rng:
                if pairs[m][0]:
                    tgt = pairs[m][0][0] if ls[0][1] == 1 else pairs[m][0][-1]
                    break
            if tgt:
                E2L[key(bi, *tgt)].extend([(lc, lv, t, "라틴어에만") for lc, lv, t in lt])
print(f"라틴어 짝 검증(STEPBible TVTMS 대조표와 일치): {VOK}/{VTOT}", VBAD[:20])

# ---------------------------------------------------------------- 원어 단어 ↔ 라틴어 단어
from latin_align import latin_tokens, train, link, is_content, LS, gloss_words
LSD = LS(f"{SRC}/lewis-short-json")
VTOK = {}
lpairs = []
for e, ws in WORDS_KJV.items():
    lt = [x for lc, lv, t, f in E2L.get(e, []) if f != "라틴어에만" for x in latin_tokens(t)]
    VTOK[e] = lt
    greek = int(e.split(".")[0]) >= 40
    src = [w[3][:5] for w in ws if is_content(w[4], greek)]
    lpairs.append((src, [l for _, l in lt]))
FWD, BWD = train(lpairs)
# 드문 단어용 보조 근거: 원어 사전·단어 뜻(영어) ↔ Lewis & Short 뜻(영어)이 겹치는지
SG = defaultdict(set)
for k, e in lex.items():
    SG[k[:5]] |= gloss_words(e.get("gloss")) | gloss_words(re.sub(r"\(.*?\)|\[.*?\]", " ", (e.get("def") or "")[:400]))
for ws in WORDS_KJV.values():
    for w in ws:
        SG[w[3][:5]] |= gloss_words(w[2])
LG = {}
for _, ls in lpairs:
    for l in ls:
        if l not in LG:
            e = LSD.entry(l)
            LG[l] = gloss_words(" ".join(x.split(":")[0] for x in e["d"][:6])) if e else set()
LATLEX = {}
linked = content = 0
for e, ws in WORDS_KJV.items():
    greek = int(e.split(".")[0]) >= 40
    lt = VTOK[e]
    idx = [i for i, w in enumerate(ws) if is_content(w[4], greek)]
    res = link([ws[i][3][:5] for i in idx], [l for _, l in lt], FWD, BWD, SG, LG)
    for i, j in zip(idx, res):
        content += 1
        if j is None:
            continue
        lem = lt[j][1]
        if lem not in LATLEX:
            LATLEX[lem] = LSD.entry(lem)
        ws[i].extend([lt[j][0], lem])
        linked += 1
print(f"라틴어 단어를 짝지은 원어 내용어: {linked}/{content}, 사전에서 찾은 라틴어 기본형: {sum(1 for v in LATLEX.values() if v)}/{len(LATLEX)}")

def parallel(k):
    """개역한글 절 하나에 맞는 KJV·원문·라틴어 본문"""
    es = K2E[k]
    en = [[*map(int, e.split(".")[1:]), kjv_text(e)] for e in es if kjv_text(e) is not None]
    og = []
    for e in es:
        b_, c_, v_ = e.split(".")
        if v_ == "1" and ORIG_TEXT.get(f"{b_}.{c_}.0"):  # 시편 표제(히브리어 성경은 0절로 표기)
            og.append([int(c_), 0, ORIG_TEXT[f"{b_}.{c_}.0"]])
        if ORIG_TEXT.get(e):
            og.append([int(c_), int(v_), ORIG_TEXT[e]])
    la, seen = [], set()
    for e in es:
        for lc, lv, t, flag in E2L.get(e, []):
            if (lc, lv) not in seen:
                seen.add((lc, lv))
                la.append([lc, lv, t, flag])
    out = {"en": en, "o": og, "la": la}
    if k in PARTIAL:
        out["part"] = 1
    return out

# ---------------------------------------------------------------- 주석: 매튜 헨리
from commentary import load_all as load_mh
MH = load_mh(SRC, BOOKS)
print("매튜 헨리 주석 장 수:", len(MH))

# ---------------------------------------------------------------- 출력
def label(k, ek=None):
    b, c, v = map(int, k.split("."))
    s = f"{IDX[b][2]} {c}:{v}"
    if ek:
        b2, c2, v2 = map(int, ek.split("."))
        s += f"-{v2}" if (b2, c2) == (b, c) else f"-{c2}:{v2}"
    return s

def range_text(k, ek):
    b, c, v = map(int, k.split("."))
    if not ek:
        return krv[k]
    b2, c2, v2 = map(int, ek.split("."))
    out = []
    while (c, v) <= (c2, v2) and len(out) < 4:
        t = krv.get(key(b, c, v))
        if t == "":
            v += 1
            continue
        if t is None:
            c, v = c + 1, 1
            if key(b, c, v) not in krv:
                break
            continue
        out.append(f"{v} {t}" if out or ek else t)
        v += 1
    return " ".join(out) + (" …" if (c, v) <= (c2, v2) else "")

index = []
for b in BOOKS:
    idx = b[0]
    nchap = max(c for (bb, c) in chapters if bb == idx)
    counts = [len(chapters[(idx, c)]) for c in range(1, nchap + 1)]
    ed = easton.get(EASTON_BOOK[b[3]], [])
    index.append({"i": idx, "ko": b[1], "ab": b[2], "en": b[6], "ot": idx <= 39, "verses": counts,
                  "easton": {"title": EASTON_BOOK[b[3]], "text": "\n\n".join(d["definition"] for d in ed)} if ed else None})
    os.makedirs(f"{OUT}/{idx}", exist_ok=True)
    for c in range(1, nchap + 1):
        verses, refs, used_ents, used_lex, used_lat = [], {}, {}, {}, {}
        for v in sorted(chapters[(idx, c)]):
            k = key(idx, c, v)
            ws = words.get(k, [])
            for w in ws:
                if w[3] in lex:
                    used_lex[w[3]] = lex[w[3]]
                if len(w) > 8 and LATLEX.get(w[8]):
                    used_lat[w[8]] = LATLEX[w[8]]
            xs = []
            for _, tk, ek, votes, tsk in top_refs(k):
                rk = tk + ("-" + ek if ek else "")
                refs[rk] = {"l": label(tk, ek), "t": range_text(tk, ek)}
                xs.append([rk, votes, tsk])
            es = verse_ents[k]
            for eid in es:
                used_ents[eid] = ents[eid]
            vd = {"v": v, "t": chapters[(idx, c)][v], "w": ws, "x": xs, "e": es, "p": parallel(k)}
            if k in joined:
                vd["j"] = joined[k]
            verses.append(vd)
        data = {"b": idx, "c": c, "verses": verses, "refs": refs, "ents": used_ents, "lex": used_lex, "llex": used_lat}
        with open(f"{OUT}/{idx}/{c}.json", "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
        if (idx, c) in MH:
            os.makedirs(f"{OUT}/mh/{idx}", exist_ok=True)
            with open(f"{OUT}/mh/{idx}/{c}.json", "w", encoding="utf-8") as fh:
                json.dump(MH[(idx, c)], fh, ensure_ascii=False, separators=(",", ":"))
with open(f"{OUT}/books.json", "w", encoding="utf-8") as fh:
    json.dump(index, fh, ensure_ascii=False, separators=(",", ":"))
from keywords_ko import build as build_keywords
with open(f"{OUT}/keywords.json", "w", encoding="utf-8") as fh:
    json.dump(build_keywords(OUT), fh, ensure_ascii=False, separators=(",", ":"))
print("태그는 있으나 인물·지명 항목을 못 찾은 수:", len(TAGMISS), "종류", len({t for t, _ in TAGMISS}), sorted({t for t, _ in TAGMISS})[:40])
print("완료")
