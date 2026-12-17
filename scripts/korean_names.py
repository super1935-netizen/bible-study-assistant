"""인물·지명의 개역한글 표기를 찾는다.

그 인물·지명이 원문 단어로 태깅된 절들의 개역한글 본문에서 후보 낱말을 뽑고,
(1) 그 절들에 얼마나 고르게 나오는지, (2) 영어·원어 이름과 소리 골격이 얼마나 닮았는지를
모두 만족하는 후보만 채택한다. 확신이 낮으면 표기를 비워 둔다(틀린 이름보다 빈칸이 낫다).
"""
import re
from difflib import SequenceMatcher

CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"
JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"
JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"]
C_CLASS = {"ㄱ": "K", "ㄲ": "K", "ㅋ": "K", "ㄴ": "N", "ㄷ": "T", "ㄸ": "T", "ㅌ": "T", "ㄹ": "L", "ㅁ": "M",
           "ㅂ": "P", "ㅃ": "P", "ㅍ": "P", "ㅅ": "S", "ㅆ": "S", "ㅈ": "J", "ㅉ": "J", "ㅊ": "S", "ㅎ": "H", "ㅇ": ""}
F_CLASS = {"ㄱ": "K", "ㄴ": "N", "ㄷ": "T", "ㄹ": "L", "ㅁ": "M", "ㅂ": "P", "ㅅ": "T", "ㅇ": "N", "ㅈ": "T",
           "ㅊ": "T", "ㅋ": "K", "ㅌ": "T", "ㅍ": "P", "ㅎ": ""}
Y_VOWELS = set("ㅑㅒㅕㅖㅛㅠ")


# 모음은 대략만 맞춘다: e/i 는 한 묶음, o/u 는 한 묶음 (Hezekiah → 히스기야)
V_CLASS = {"ㅏ": "A", "ㅑ": "A", "ㅘ": "A", "ㅐ": "I", "ㅔ": "I", "ㅒ": "I", "ㅖ": "I", "ㅙ": "I", "ㅞ": "I",
           "ㅓ": "I", "ㅕ": "I", "ㅗ": "U", "ㅛ": "U", "ㅜ": "U", "ㅠ": "U", "ㅡ": "", "ㅣ": "I", "ㅚ": "I",
           "ㅟ": "I", "ㅢ": "I", "ㅝ": "U"}


def ko_skeleton(word):
    """자음 골격. 앞 음절 받침과 다음 음절 첫소리가 같은 소리면 하나로 친다(엘리멜렉 → LMLK)."""
    out = []
    prev_final = None
    for ch in word:
        o = ord(ch) - 0xAC00
        if not 0 <= o < 11172:
            continue
        c, v, f = CHO[o // 588], JUNG[(o % 588) // 28], JONG[o % 28]
        cc = C_CLASS[c]
        if cc == "" and v in Y_VOWELS and not out:
            cc = "J"  # 낱말 첫머리의 예, 유, 야 → y/j 소리 (요시야의 '야'는 모음)
        if cc and cc != prev_final:
            out.append(cc)
        prev_final = None
        if f:
            fc = F_CLASS.get(f[0] if len(f) == 1 else f, F_CLASS.get(f, ""))
            if fc:
                out.append(fc)
                prev_final = fc
    return "".join(out)


def ko_vowels(word):
    out = []
    for ch in word:
        o = ord(ch) - 0xAC00
        if 0 <= o < 11172:
            out.append(V_CLASS[JUNG[(o % 588) // 28]])
    return "".join(out)


def en_vowels(name):
    s = re.sub(r"[^a-z]", "", name.lower())
    s = re.sub(r"e$", "", s)
    s = re.sub(r"[aeiouy]+", lambda m: m.group(0)[0], s)  # 이중모음은 첫 모음으로
    return "".join({"a": "A", "e": "I", "i": "I", "o": "U", "u": "U", "y": "I"}[c] for c in s if c in "aeiouy")


def en_skeleton(name):
    s = name.lower()
    s = re.sub(r"[^a-z]", "", s)
    s = re.sub(r"([a-z])\1", r"\1", s)  # nn, ll, zz 같은 겹글자
    for a, b in (("sch", "S"), ("ch", "K"), ("sh", "S"), ("th", "T"), ("ph", "P"), ("ck", "K"), ("kh", "K"),
                 ("tz", "S"), ("ts", "S"), ("gh", "K"), ("qu", "K")):
        s = s.replace(a, b)
    s = re.sub(r"c(?=[eiy])", "S", s)
    table = {"b": "P", "p": "P", "f": "P", "v": "P", "c": "K", "k": "K", "g": "K", "q": "K", "x": "KS",
             "d": "T", "t": "T", "s": "S", "z": "S", "j": "J", "y": "J", "l": "L", "r": "L", "m": "M",
             "n": "N", "h": "H"}
    out = []
    for i, ch in enumerate(s):
        if ch.isupper():
            out.append(ch)
        elif ch in table:
            if ch == "y" and i > 0 and s[i - 1] not in "aeiou":
                continue  # 모음 역할 y
            if ch == "h" and (i == len(s) - 1):
                continue  # 끝 h는 대개 소리 없음 (Judah)
            out.append(table[ch])
    return "".join(out)


def similarity(ko, en_names):
    """자음 골격 유사도. 모음이 전혀 닮지 않으면(늙었 ↔ Anna) 0으로 본다."""
    kv = ko_vowels(ko)
    if kv and not any(SequenceMatcher(None, kv, en_vowels(x)).ratio() >= 0.4 for x in en_names):
        return 0.0
    a = ko_skeleton(ko)
    best = 0.0
    names = set(en_names)
    names |= {re.sub(r"[vw]", "", x, flags=re.I) for x in en_names}  # David → 다윗 (v가 반모음으로 옮겨짐)
    names |= {re.sub(r"r(?![aeiouy])", "", x, flags=re.I) for x in en_names}  # Esther → 에스더, Persia → 바사
    for en in names:
        b = en_skeleton(en)
        if not a or not b:
            continue
        # 헬라어·라틴식 어미 -s, -us, 끝 자음 -t 는 한국어 표기에서 흔히 빠진다
        for bb in {b, re.sub(r"S$", "", b), re.sub(r"T$", "", b)}:
            best = max(best, SequenceMatcher(None, a, bb).ratio())
    return best


TOKEN = re.compile(r"[가-힣]+")

# 개역한글 본문에서 이름 뒤에 붙는 조사·어미 (긴 것부터 검사)
PARTICLES = sorted(set("""
의 와 과 이 가 은 는 을 를 에 에게 에게서 께 께서 께로 에서 으로 로 도 만 아 야 여 이여 이요 요 이라 라
이니 니 이며 며 이더라 더라 이로다 로다 이라도 까지 부터 처럼 같이 이나 나 이든지 든지 과의 와의 에서도
에게도 의게 의게서 으로서 로서 으로부터 로부터 이었더라 이었으니 이었고 이고 고 이니라 니라 이시니 이시라
이시요 이시며 이신 이요 에게로 에로 에까지 까지도 이라는 이란 라는 란 이로 이로되 이라고 라고 이라 하는
들 들이 들의 들과 들을 들은 들에게 들아 이야 이었다 이다 다 이냐 냐 이뇨 뇨 이며 이었는데 인데 인
였 였고 였더라 였으니 였으며 였는데 이었 이었고 이었으며
""".split()), key=len, reverse=True)


def stems(tok):
    out = {tok}
    for p in PARTICLES:
        if tok.endswith(p) and len(tok) > len(p):
            out.add(tok[: -len(p)])
    return out


def verse_stems(text):
    s = set()
    for tok in TOKEN.findall(text):
        s |= stems(tok)
    return s


EXACT = {}  # 낱말 → 조사 없이 그 낱말 그대로 쓰인 절 수 (build_data 에서 채움)
DISTP = {}  # 낱말 → 성경 전체에서 그 뒤에 붙어 나온 서로 다른 조사 수 (진짜 이름은 '가·의·와…'가 두루 붙는다)
NAMESET = set()  # 1차에서 확실하게 찾은 이름들 (여러 사람이 같은 이름을 쓰는 경우 흔한 낱말로 오인하지 않게)


def best_korean_name(verse_texts, primary, alternates, df):
    """대표 영어 이름으로 먼저 찾고, 없을 때만 다른 표기(KJV 등)로 찾는다.
    (다른 표기에는 사드락처럼 바뀐 이름도 섞여 있어 대표 이름을 우선한다)"""
    return _best(verse_texts, primary, df) or _best(verse_texts, alternates, df, strict=True)


def _best(verse_texts, en_names, df, strict=False):
    """verse_texts: 그 인물·지명이 원문 단어로 태깅된 절들의 본문
    df: 낱말 줄기 → 전체 성경에서 그 줄기가 나오는 절 수
    반환: (표기, 근거 점수) 또는 None"""
    n = len(verse_texts)
    if n == 0:
        return None
    cnt = {}
    for t in verse_texts:
        for c in verse_stems(t):
            cnt[c] = cnt.get(c, 0) + 1
    scored = []
    for c, k in cnt.items():
        cov = k / n
        if cov < 0.6:
            continue
        sim = similarity(c, en_names)
        if sim < 0.8 or (len(c) == 1 and sim < 1.0):
            continue
        # 성경 전체에서 너무 흔한 낱말(그, 아들, 사람 …)은 이름이 아니다
        if df.get(c, 0) > max(60, 25 * n) and c not in NAMESET:
            continue
        # 동점이면 조사 없이 홀로 쓰인 횟수가 많은 쪽(시므이 > 시므, 모압 > 모압이라), 그다음 짧은 쪽
        scored.append((round(sim, 2), round(cov, 1), c in NAMESET, len(DISTP.get(c, ())), EXACT.get(c, 0), -len(c), c))
    if not scored:
        return None
    # 소리가 가장 닮고, 그 절들에 가장 고르게 나오며, 조사가 덜 붙은(짧은) 후보
    scored.sort(reverse=True)
    best = scored[0]
    if best[0] < (0.95 if strict else 0.85) or (best[0] < 0.95 and best[1] < 0.8):
        return None
    return best[6]


def confident(verse_texts, name, ko):
    """1차 확정 기준: 3절 이상에서 80% 넘게 나오고 소리가 거의 같다"""
    if len(verse_texts) < 3:
        return False
    cov = sum(ko in verse_stems(t) for t in verse_texts) / len(verse_texts)
    return cov >= 0.8 and similarity(ko, [name]) >= 0.95

# 자동 추출이 어려운 주요 이름은 개역한글 표기를 직접 지정한다
OVERRIDES = {
    "LORD": "여호와", "Jesus": "예수", "Sabbath": "안식일", "Passover": "유월절", "Sheol": "음부",
    "Selah": "셀라", "Euphrates": "유브라데", "Jesse": "이새", "Uzziah": "웃시야", "Ai": "아이",
    "Holy_Place": "성소", "Red_Sea": "홍해", "Gentile": "이방인", "Chaldea": "갈대아", "Isaiah": "이사야",
    "Sinai": "시내", "Kohath": "고핫", "Ahaziah": "아하시야", "Macedonia": "마게도냐", "Jehoiachin": "여호야긴",
    "Golgotha": "골고다", "Nun": "눈", "Ahasuerus": "아하수에로", "Hivites": "히위", "Negeb": "남방",
    "Javan": "야완", "Kiriath-jearim": "기럇여아림", "Hermon_Mount": "헤르몬산", "Engedi": "엔게디",
    "Benjamin": "베냐민", "Shemaiah": "스마야", "Maaseiah": "마아세야", "Akeldama": "아겔다마",
    "Cyrus": "고레스", "James": "야고보", "Assyria": "앗수르", "Egypt": "애굽", "Nile": "하수",
    "Amorites": "아모리", "Hezekiah": "히스기야", "Esther": "에스더", "Josiah": "요시야", "Persia": "바사",
    "Jezreel": "이스르엘", "Jephthah": "입다", "Jehoiada": "여호야다", "Zeruiah": "스루야", "Benaiah": "브나야",
    "Tarshish": "다시스", "Hilkiah": "힐기야", "Micaiah": "미가야", "Ornan": "오르난", "Chronicles": "역대",
    "Shephelah": "평지", "Topheth": "도벳", "Medan": "므단", "Chinnereth": "긴네렛", "Paddan": "밧단",
    "Ittai": "잇대", "Onesimus": "오네시모", "Simon": "시몬", "Naaman": "나아만", "Sadducee": "사두개인",
    "Molech": "몰렉", "Jabbok": "얍복", "Archelaus": "아켈라오", "Neco": "느고", "Zeri": "스리", "Kir": "기르",
    "Abib": "아빕", "Jehu": "예후", "Joshua": "여호수아", "Azariah": "아사랴", "Hananiah": "하나냐",
    "Mishael": "미사엘", "Hophra": "호브라", "Spain": "서바나", "Ham": "함", "Elah": "엘라",
    "Eutychus": "유두고", "Mahalalel": "마할랄렐", "Amaziah": "아마샤",
}
