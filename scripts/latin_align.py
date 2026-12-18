"""원어 단어(Strong 번호) ↔ 불가타 라틴어 단어(기본형) 짝짓기.

절 단위로 짝지어진 원문과 불가타 전체(약 31,000절)에서 IBM Model 1 방식(EM)으로
양방향 번역 확률을 배운 뒤, 각 절 안에서 원어 단어마다 가장 잘 맞는 라틴어 단어를 고른다.
"""
import json, re
from collections import defaultdict
import simplemma

TOKEN = re.compile(r"[A-Za-zÆæŒœëËïÏüÜéÉ]+")
_cache = {}
# -que(그리고)가 붙은 말: 떼고 기본형을 찾는다. 원래 -que로 끝나는 낱말은 제외
QUE_KEEP = {"quisque", "quoque", "atque", "itaque", "usque", "neque", "utique", "ubique", "undique", "quaeque",
            "quicumque", "quaecumque", "quodcumque", "absque", "uterque", "utraque", "utrumque", "plerumque",
            "quoque", "unusquisque", "quemque", "cuique", "quique", "quodque", "denique", "utrique", "namque"}
# 기본형 분석기가 성경 라틴어에서 자주 틀리는 것(직접 확인해서 고침)
LEMMA_FIX = {"pactus": "pactum", "foedissimus": "foedus", "tenebra": "tenebrae", "altare": "altaria",
             "holocaustus": "holocaustum", "revertor": "reverto", "adips": "adeps", "coepi": "coepio",
             "paupero": "pauper", "iustificatus": "iustifico", "sanctificatus": "sanctifico", "glorificatus": "glorifico"}
SURFACE_FIX = [(re.compile(r"^veritat"), "veritas"), (re.compile(r"^vit(a|ae|am)$"), "vita"),
               (re.compile(r"^voc(em|is|e|es|ibus|um)$"), "vox"), (re.compile(r"^reg(is|i|em|es|um|ibus)$"), "rex"),
               (re.compile(r"^altar"), "altaria"), (re.compile(r"^vere$"), "vere"), (re.compile(r"^foeder"), "foedus"),
               (re.compile(r"^foedus$"), "foedus")]
# 짝짓기에서 빼는 라틴어 기능어(전치사·접속사·대명사)
LATIN_STOP = {"et", "in", "ad", "de", "pro", "qui", "non", "cum", "ex", "a", "ab", "per", "super", "sub", "ut", "quia",
              "quoniam", "enim", "autem", "vero", "sed", "si", "is", "hic", "ille", "ipse", "ego", "tu", "meus", "tuus",
              "suus", "noster", "vester", "inter", "post", "ante", "coram", "ecce", "nec", "neque", "quod", "quam", "ne",
              "atque", "ac", "ubi", "sicut", "tamquam", "quasi", "etiam", "nam", "ergo", "igitur", "itaque", "tunc", "nunc", "iam"}

def latin_tokens(text):
    out = []
    for m in TOKEN.finditer(text):
        w = m.group(0)
        n = w.lower().replace("æ", "ae").replace("œ", "oe").replace("ë", "e").replace("ï", "i").replace("ü", "u").replace("é", "e")
        lem = _cache.get(n)
        if lem is None:
            base = n[:-3] if n.endswith("que") and len(n) > 5 and n not in QUE_KEEP else n
            lem = simplemma.lemmatize(base, lang="la").lower()
            lem = LEMMA_FIX.get(lem, lem)
            for rx, fix in SURFACE_FIX:
                if rx.search(base):
                    lem = fix
                    break
            _cache[n] = lem
        out.append((w, lem.replace("j", "i")))  # justitia/iustitia 같은 표기 차이를 하나로
    return out

def is_content(morph, greek):
    """명사·동사·형용사만 짝짓는다(관사·접속사·전치사는 라틴어와 1:1로 대응하지 않음)"""
    if greek:
        return morph[:2] in ("N-", "V-", "A-")
    segs = morph.split("/")
    pos = [segs[0][1:2]] + [x[:1] for x in segs[1:]] if segs and segs[0] else []
    return any(p in ("N", "V", "A") for p in pos)

class LS:
    """Lewis & Short 라틴어 사전"""
    def __init__(self, folder):
        import glob
        self.d = {}
        for f in sorted(glob.glob(f"{folder}/ls_*.json")):
            for e in json.load(open(f, encoding="utf-8")):
                self.d.setdefault(e["key"], e)

    # 같은 철자의 낱말 가운데 성경에서 쓰는 쪽을 직접 지정
    KEY = {"foedus": "foedus2", "malum": "malum1"}

    def find(self, lemma):
        if lemma in self.KEY and self.KEY[lemma] in self.d:
            return self.d[self.KEY[lemma]]
        cands = [lemma]
        j = re.sub(r"^i(?=[aeiou])", "j", lemma)
        j2 = re.sub(r"(?<=[aeiou])i(?=[aeiou])", "j", j)
        for x in (j, j2):
            if x not in cands:
                cands.append(x)
        for c in cands:
            hom = [self.d[k] for k in (c, c + "1", c + "2", c + "3", c + "4") if k in self.d]
            if hom:
                # 같은 철자의 다른 낱말(예: caro '빗질하다' / caro '살')이 있으면 불가타 용례가 많은 쪽
                return max(hom, key=lambda e: (json.dumps(e.get("senses", "")).count("Vulg"), len(json.dumps(e))))
        m = re.match(r"^(.+?)(issim|errim|illim)(us|a|um)$", lemma)  # 최상급(mitissimus) → 원급(mitis)
        if m:
            stem = m.group(1) + ("er" if m.group(2) == "errim" else "il" if m.group(2) == "illim" else "")
            for c in (stem + "is", stem + "us", stem):
                if c != lemma and self.find(c):
                    return self.find(c)
        return None

    @staticmethod
    def flat(senses):
        for s in senses:
            if isinstance(s, list):
                yield from LS.flat(s)
            else:
                yield s

    def entry(self, lemma, _depth=0):
        e = self.find(lemma)
        if not e:
            return None
        notes = re.sub(r"\s+", " ", e.get("main_notes") or "")
        senses = [re.sub(r"\s+", " ", x).strip() for x in self.flat(e.get("senses") or [])]
        senses = [x for x in senses if len(x) > 12]
        # 앞쪽의 굴절형 메모(Gen. sing. ..., Pres. subj. ...)는 뜻풀이가 아니므로 뒤로 보낸다
        gram = re.compile(r"^(Gen|Dat|Acc|Abl|Nom|Voc|Pres|Perf|Pluperf|Fut|Inf|Imper|Part|Plur|Sing|Fin)\.?\b")
        senses = [x for x in senses if not gram.match(x)] + [x for x in senses if gram.match(x)]
        if not senses and _depth == 0:
            # "mansuetus ... v. mansuesco" 처럼 다른 항목을 가리키는 경우 그 항목을 쓴다
            m = re.search(r"\bv\. ([a-zāēīōūăĕĭŏŭ]+)", notes) or re.search(r"\bof ([a-zāēīōūăĕĭŏŭ]+)\.?$", notes.strip())
            if m:
                tgt = self.entry(re.sub(r"[^a-z]", "", m.group(1).translate(str.maketrans("āēīōūăĕĭŏŭ", "aeiouaeiou"))), 1)
                if tgt:
                    tgt["see"] = tgt["h"]
                    tgt["h"] = re.sub(r"\d+$", "", e["key"])
                    return tgt
        short, total = [], 0
        for x in senses:
            if total > 700:
                break
            short.append(x if len(x) < 400 else x[:400].rsplit(" ", 1)[0] + " …")
            total += len(short[-1])
        return {"h": re.sub(r"\d+$", "", e["key"]), "n": notes[:240], "d": short}


def model1(pairs, iters=5):
    """pairs: [(src 목록, tgt 목록)] → t[(s, t)] = P(t|s)"""
    t = defaultdict(lambda: 1.0)
    for _ in range(iters):
        count = defaultdict(float)
        total = defaultdict(float)
        for src, tgt in pairs:
            if not src or not tgt:
                continue
            for w in tgt:
                z = sum(t[(s, w)] for s in src)
                for s in src:
                    c = t[(s, w)] / z
                    count[(s, w)] += c
                    total[s] += c
        t = defaultdict(float, {k: v / total[k[0]] for k, v in count.items()})
    return t

def train(verse_pairs):
    """verse_pairs: [(strong 목록, 라틴어 기본형 목록)] → (P(lat|strong), P(strong|lat))"""
    fwd = model1(verse_pairs)
    bwd = model1([(l, s) for s, l in verse_pairs])
    return fwd, bwd

EN_STOP = set("""a an the of to in on at by for with from as or and be is are was were not no it its this that which who what one any
some into out up down so than then also used etc esp prop lit fig gen trans transf trop orig poet sq cf id ib al ap lat greek gr
very make made do does done have has had his her their him them he she they we you i me my our your thing person something
being become state act manner place time way late class post form see syn neutr ante infra freq only hence but most opp
acc cic diff signif prisc sansc root akin dep inch verb title times particularly complement address emperors aug prose fieri finit
usually also later sense meaning denotes figurative literally general especially properly comp absol plur sing adj adv subst""".split())
STOP5 = {w[:5] for w in EN_STOP}
BOOKS = r"\b(Mat|Mrk|Luk|Jhn|Act|Rom|Gal|Eph|Php|Col|Tit|Jas|Heb|Rev|Sir|Wis|Isa|Jer|Psa|Pro|Gen|Exo|Lev|Num|Deu)\b"

def gloss_words(t):
    """영어 뜻풀이 → 비교용 어간(앞 5글자) 집합. 성경 장절·약어·사전 약호는 뺀다."""
    t = re.sub(r"\b[1-3]?[A-Z][a-z]{1,3}\.?\s?\d+[:.]\d+", " ", t or "")
    t = re.sub(BOOKS, " ", t)
    t = re.sub(r"[^A-Za-z\s-]", " ", t).lower()
    return {w[:5] for w in re.split(r"[\s-]+", t) if len(w) > 3 and w not in EN_STOP and w[:5] not in STOP5}

def link(strongs, lemmas, fwd, bwd, sg, lg, strong=0.02, ovmin=1e-6):
    """한 절 안에서 원어 단어 ↔ 라틴어 위치를 1:1로 짝짓는다(없으면 None).
    통계 점수 P(lat|원어)·P(원어|lat)가 높거나, 점수가 조금이라도 있으면서 영어 뜻(원어 사전 ↔ Lewis & Short)이
    겹치는 짝만 후보로 삼는다. 뜻이 겹치는 후보를 먼저, 그다음 점수 순으로 고른다."""
    cands = []
    for i, s in enumerate(strongs):
        g = sg.get(s, set())
        for j, l in enumerate(lemmas):
            if l in LATIN_STOP:
                continue
            p = fwd.get((s, l), 0.0) * bwd.get((l, s), 0.0)
            ov = bool(g & lg.get(l, set()))
            if p >= strong or (ov and p >= ovmin):
                cands.append((ov, p, i, j))
    cands.sort(reverse=True)
    out, used = [None] * len(strongs), set()
    for _, _, i, j in cands:
        if out[i] is None and j not in used:
            out[i] = j
            used.add(j)
    return out
