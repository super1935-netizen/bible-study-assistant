"""KJV 절과 클레멘스 불가타(라틴어) 절을 짝짓는다.

불가타는 절 구분이 다르다(시편 장 번호, 시편 표제가 1절, 에스더·다니엘 추가 본문 등).
그래서 책 전체를 한 줄로 펴고, 길이 비율과 고유명사를 근거로 동적 계획법 정렬
(Gale-Church 방식)을 한다. 결과는 STEPBible TVTMS 대조표로 따로 검증한다.
"""
import math, re, unicodedata

MOVES = [(1, 1, 0.0), (1, 0, 4.5), (0, 1, 4.5), (2, 1, 2.3), (1, 2, 2.3), (3, 1, 4.6), (1, 3, 4.6), (2, 2, 5.5)]
STOP_EN = {"I", "O", "LORD", "Lord", "God", "GOD", "Spirit", "Holy", "Ghost", "Son", "Father", "Christ", "Jesus",
           "Selah", "Amen", "Most", "High", "Almighty", "Thou", "Thy", "He", "His", "Him"}
STOP_LA = {"Dominus", "Domine", "Domini", "Domino", "Dominum", "Deus", "Dei", "Deo", "Deum", "Dee", "Spiritus",
           "Sanctus", "Sancti", "Filius", "Pater", "Christus", "Christi", "Christo", "Christum", "Jesus", "Jesu",
           "Jesum", "Amen", "Alleluja", "Ego", "Tu"}

def fold(s):
    s = s.replace("æ", "ae").replace("Æ", "Ae").replace("œ", "oe").replace("Œ", "Oe")
    return "".join(ch for ch in unicodedata.normalize("NFD", s) if unicodedata.category(ch) != "Mn")

def skel(w):
    w = fold(w).lower()
    if w.startswith("ae") or w.startswith("oe"):
        w = "e" + w[2:]
    for a, b in (("ph", "f"), ("th", "t"), ("ch", "c"), ("k", "c"), ("j", "i"), ("y", "i"), ("v", "u"), ("z", "s"), ("h", "")):
        w = w.replace(a, b)
    if not w:
        return ""
    cons = [c for c in w[1:] if c not in "aeiou"]
    out = w[0]
    for c in cons:
        if c != out[-1]:
            out += c
        if len(out) == 3:
            break
    return out if len(out) >= 2 else ""

def names(text, stop):
    out = set()
    for m in re.finditer(r"(?<![.:;?!]\s)(?<!^)\b([A-ZÆŒ][a-zæœëïüé]+)", text):
        w = m.group(1)
        if w in stop:
            continue
        s = skel(w)
        if s:
            out.add(s)
    return out

def align(en, la, band=None, prior=None, wprior=5.0):
    """en, la: 문자열 목록. prior: 예상되는 (en 인덱스, la 인덱스) 짝 집합(TVTMS 대조표).
    반환: [(en 인덱스 목록, la 인덱스 목록)]"""
    prior = prior or set()
    n, m = len(en), len(la)
    le = [max(len(t), 1) for t in en]
    ll = [max(len(t), 1) for t in la]
    c = sum(ll) / sum(le)
    ne = [names(t, STOP_EN) for t in en]
    nl = [names(t, STOP_LA) for t in la]
    if band is None:
        band = min(400, 40 + 2 * abs(n - m))
    INF = float("inf")
    cost = [dict() for _ in range(n + 1)]
    back = [dict() for _ in range(n + 1)]
    cost[0][0] = 0.0

    def seg_cost(i0, i1, j0, j1):
        a = sum(le[i0:i1]); b = sum(ll[j0:j1])
        if a == 0 or b == 0:
            return 0.0
        d = (b - c * a) / math.sqrt(a * 6.8 * c)
        sc = min(d * d / 2, 6.0)  # 덧붙은 본문(70인역 추가 구절 등)이 있어도 짝을 잃지 않게 상한
        if i1 - i0 and j1 - j0:
            se = set().union(*ne[i0:i1]); sl = set().union(*nl[j0:j1])
            sc -= 2.5 * len(se & sl)
            sc += 0.8 * (len(se - sl) + len(sl - se))
            hit = sum(1 for x in range(i0, i1) for y in range(j0, j1) if (x, y) in prior)
            if hit:
                sc -= wprior * hit / max(i1 - i0, j1 - j0)
        return sc

    for i in range(n + 1):
        center = i * m / n if n else 0
        lo, hi = max(0, int(center - band)), min(m, int(center + band))
        for j in range(lo, hi + 1):
            if i == 0 and j == 0:
                continue
            best, arg = INF, None
            for di, dj, pen in MOVES:
                pi, pj = i - di, j - dj
                if pi < 0 or pj < 0:
                    continue
                pc = cost[pi].get(pj)
                if pc is None:
                    continue
                if di and dj:
                    v = pc + pen + seg_cost(pi, i, pj, j)
                else:
                    # 한쪽에만 있는 절: 길이가 길수록 벌점
                    L = le[pi] if di else ll[pj]
                    v = pc + pen + 0.002 * L
                if v < best:
                    best, arg = v, (di, dj)
            if arg:
                cost[i][j] = best
                back[i][j] = arg
    i, j, out = n, m, []
    if j not in cost[i]:
        raise RuntimeError("정렬 실패: 범위를 넓히세요")
    while i or j:
        di, dj = back[i][j]
        out.append((list(range(i - di, i)), list(range(j - dj, j))))
        i, j = i - di, j - dj
    return out[::-1]


# ---------------------------------------------------------------- STEPBible TVTMS 대조표
def _parse_refs(s):
    out = []
    for part in re.split(r";\s*", s.strip()):
        m = re.match(r"(?:([0-9A-Za-z]{3})\.)?(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$", part.strip())
        if not m:
            return None
        c, v1 = int(m.group(2)), int(m.group(3))
        if m.group(5):
            c2, v2 = int(m.group(4) or c), int(m.group(5))
            if c2 != c:
                out += [(c, v1)] + [(c2, x) for x in range(1, v2 + 1)]
            else:
                out += [(c, x) for x in range(v1, v2 + 1)]
        else:
            out.append((c, v1))
    return out

def tvtms_latin(path, step2idx):
    """라틴어 전통의 절 → 표준(영어) 절 후보 목록. {(책, 장, 절): [set((장, 절)), ...]}"""
    lines = open(path, encoding="utf-8").read().split("\n")
    st = next(i for i, l in enumerate(lines) if l.startswith("#DataStart(Expanded)"))
    tv = {}
    for l in lines[st:]:
        p = l.split("\t")
        if len(p) < 4 or "!" in p[1]:
            continue
        if "Latin" not in p[0].split("+"):
            continue
        m = re.match(r"([0-9A-Za-z]{3})\.(\d+):(\d+)$", p[1])
        if not m or m.group(1) not in step2idx:
            continue
        sb = re.match(r"([0-9A-Za-z]{3})\.", p[2])
        std = [] if sb and sb.group(1) != m.group(1) else _parse_refs(p[2])  # 다른 책(외경)은 영어 성경에 없음
        if std is None:
            continue
        tv.setdefault((step2idx[m.group(1)], int(m.group(2)), int(m.group(3))), []).append(set(std))
    return tv

def align_book(bi, en_chapters, la_chapters, tv):
    """반환: (짝 목록 [(KJV (장,절) 목록, 라틴어 (장,절) 목록)], TVTMS 검증 (일치, 전체, 불일치 목록))"""
    en = [(c + 1, v + 1, t) for c, ch in enumerate(en_chapters) for v, t in enumerate(ch)]
    la = [(c + 1, v + 1, t) for c, ch in enumerate(la_chapters) for v, t in enumerate(ch)]
    eidx = {(x[0], x[1]): i for i, x in enumerate(en)}
    prior = set()
    for j, (c, v, _) in enumerate(la):
        cands = tv.get((bi, c, v))
        if cands:
            for cs in cands:
                for r in cs:
                    if r in eidx:
                        prior.add((eidx[r], j))
        elif (c, v) in eidx and not (bi in (17, 19) or (bi == 27 and c == 3)):
            prior.add((eidx[(c, v)], j))
    al = align([x[2] for x in en], [x[2] for x in la], prior=prior)
    pairs = [([en[i][:2] for i in ei], [la[j][:2] for j in lj]) for ei, lj in al]
    lat2en = {}
    for ei, lj in pairs:
        for r in lj:
            lat2en[r] = set(ei)
    ok, tot, bad = 0, 0, []
    for (bb, c, v), cands in tv.items():
        if bb != bi or (c, v) not in lat2en:
            continue
        tot += 1
        got = lat2en[(c, v)]
        if any(got == cs or (got and got <= cs) or (not got and not cs) for cs in cands):
            ok += 1
        else:
            bad.append(((c, v), sorted(got), [sorted(cs) for cs in cands]))
    return pairs, (ok, tot, bad)
