/**
 * 개역한글 어절에서 조사·어미를 떼어 기본형을 어림한다.
 * 형태소 분석기가 아니라 규칙과 낱말 목록(원어 풀이의 우리말 뜻 + 옛말·한자어 풀이)으로 맞춰 보는 방식이라,
 * 화면에는 "어림한 기본형"이라고 밝힌다.
 */

const BASE = 0xac00;
const isSyl = (c: string) => c >= "가" && c <= "힣";
const split3 = (c: string) => {
  const n = c.charCodeAt(0) - BASE;
  return [Math.floor(n / 588), Math.floor((n % 588) / 28), n % 28] as const;
};
const join3 = (cho: number, jung: number, jong: number) => String.fromCharCode(BASE + cho * 588 + jung * 28 + jong);

// 받침 번호: ㄴ 4, ㄹ 8, ㅁ 16, ㅆ 20 / 모음 번호: ㅏ0 ㅐ1 ㅓ4 ㅕ6 ㅗ8 ㅘ9 ㅙ10 ㅚ11 ㅜ13 ㅝ14 ㅣ20
const VOWEL_BACK: Record<number, number[]> = { 9: [8], 14: [13], 6: [20], 1: [0], 10: [11], 4: [], 0: [] };

/** 체언 뒤에 붙는 조사 (긴 것부터) */
const PARTICLES = [
  "으로부터", "에게서는", "에게로", "에게서", "에게는", "에게도", "으로서", "으로써", "로부터", "이든지", "에서는", "에서도", "으로는", "으로도",
  "께서는", "께서", "에서", "에게", "까지", "부터", "마다", "조차", "처럼", "같이", "보다", "이여", "이요", "이라", "이니", "이며", "이나", "이오",
  "으로", "로서", "로써", "로는", "와는", "과는", "에는", "에도", "이", "가", "은", "는", "을", "를", "의", "에", "로", "와", "과", "도", "만", "아", "야", "여", "께", "라", "요",
];

/** 용언 뒤에 붙는 어미 (긴 것부터). 개역한글의 옛 말끝을 많이 넣었다 */
const ENDINGS = [
  "었더라", "았더라", "였더라", "였느니라", "었느니라", "았느니라", "였으니", "었으니", "았으니", "였으나", "었으나", "았으나", "였도다", "었도다",
  "시니라", "시리라", "시도다", "시더라", "시나니", "시거늘", "시매", "시며", "시고", "시니", "시사", "시되", "시는", "시던",
  "찌라도", "지라도", "는도다", "는고", "는가", "는뇨", "사오나", "라도", "찌니라", "지니라", "찌어다", "지어다", "찌니", "지니", "찌라", "지라", "찐대", "진대", "컨대", "건대", "리로다", "리이다", "리이까", "니이다", "나이다", "옵소서", "소서",
  "사오니", "사오며", "사오나", "느니라", "으리라", "으리니", "으매", "으며", "으니", "으나", "으사", "으면", "으라", "으려", "으되", "으므로", "므로",
  "리라", "리니", "리요", "니라", "도다", "로다", "노라", "노니", "나니", "거늘", "거든", "더니", "더라", "었고", "였고", "았고", "었고",
  "시기에", "기에", "기를", "기로", "기는", "기도", "기까지", "느뇨", "느냐", "는지", "는데", "도록", "고자", "고저", "려고", "려니", "면서", "어서", "아서", "여서", "어도", "아도", "여도",
  "매", "며", "니", "고", "되", "라", "랴", "뇨", "꼬", "나", "면", "사", "어", "아", "여", "게", "지", "는", "은", "을", "던", "서", "케", "치", "히", "즉", "다",
];

export interface Analysis {
  base: string; // 어림한 기본형 (예: 열납하다, 형제)
  stem: string; // 뜻을 찾을 줄기 (예: 열납, 형제, 먹)
  removed: string; // 뗀 조사·어미 (예: 셨으나)
  kind: "체언" | "용언" | "부사" | "그대로";
  sure: boolean; // 낱말 목록에서 확인했는지
}

/** 줄기 끝 음절을 되돌려 기본형 후보를 만든다 (갔→가, 렸→리, 했→하, 셨→시→(뗌), 할→하 …) */
function stemAlts(s: string): string[] {
  const out = new Set<string>();
  const add = (x: string) => { if (x) out.add(x); };
  const walk = (x: string, depth: number) => {
    if (!x || depth > 3) return;
    add(x);
    const last = x[x.length - 1];
    const head = x.slice(0, -1);
    if (!isSyl(last)) return;
    if (["시", "셨", "으시", "었", "았", "였", "겠", "으", "어", "아", "여"].includes(last)) walk(head, depth + 1);
    if (last === "였" || last === "여" || last === "해" || last === "했") walk(head + "하", depth + 1);
    const [cho, jung, jong] = split3(last);
    if ([4, 8, 16, 20].includes(jong)) walk(head + join3(cho, jung, 0), depth + 1);
    for (const v of VOWEL_BACK[jung] ?? []) walk(head + join3(cho, v, 0), depth + 1);
    if (jong === 0 && depth > 0) add(head + join3(cho, jung, 8)); // ㄹ 탈락 되돌리기 (베푸셨 → 베풀)
  };
  walk(s, 0);
  return [...out];
}

/** 어절 하나를 나누어 본다. lex는 우리말 낱말 목록(기본형과 줄기) */
export function analyze(eojeol: string, lex: Set<string>): Analysis {
  const e = eojeol.replace(/[^가-힣]/g, "");
  const none: Analysis = { base: e, stem: e, removed: "", kind: "그대로", sure: lex.has(e) };
  if (!e) return none;
  const cands: (Analysis & { score: number })[] = [];
  const push = (a: Analysis, bonus = 0) => cands.push({ ...a, score: (a.sure ? 100 : 0) + a.stem.length * 10 + bonus });

  if (lex.has(e)) push({ ...none, sure: true }, -25);

  // 체언 + 조사 (복수 '들'도 뗀다)
  for (const p of PARTICLES) {
    if (e.length <= p.length || !e.endsWith(p)) continue;
    let n = e.slice(0, -p.length);
    let rm = p;
    if (n.length > 1 && n.endsWith("들") && !lex.has(n)) { n = n.slice(0, -1); rm = "들" + p; }
    if (lex.has(n)) push({ base: n, stem: n, removed: rm, kind: "체언", sure: true }, 2);
  }
  // 부사: ~히 (긍휼히, 속히)
  if (e.length > 1 && e.endsWith("히") && lex.has(e.slice(0, -1))) push({ base: e, stem: e.slice(0, -1), removed: "히", kind: "부사", sure: true }, 3);

  // 용언 + 어미
  for (const end of ["", ...ENDINGS]) {
    if (end && (e.length <= end.length || !e.endsWith(end))) continue;
    const s = e.slice(0, e.length - end.length);
    const alts = stemAlts(s);
    if (end === "케" || end === "치") alts.push(s + "하");
    for (const a of alts) {
      const base = a + "다";
      const noun = a.endsWith("하") || a.endsWith("되") ? a.slice(0, -1) : "";
      const removed = e.startsWith(a) ? e.slice(a.length) : end;
      const penalty = base.endsWith("시다") ? -15 : 0;
      if (lex.has(base)) push({ base, stem: noun && lex.has(noun) ? noun : a, removed, kind: "용언", sure: true }, 1 + penalty + a.length * 10 - (noun && lex.has(noun) ? noun.length * 10 : a.length * 10));
      else if (noun && lex.has(noun)) push({ base, stem: noun, removed, kind: "용언", sure: true }, penalty + 10);
    }
  }
  if (!cands.length) {
    // 목록에 없는 '~하다' 꼴은 어미를 떼어 ~하다로 어림한다 (대면하면 → 대면하다)
    for (const end of ENDINGS) {
      if (e.length <= end.length + 1 || !e.endsWith(end)) continue;
      const a = stemAlts(e.slice(0, -end.length)).find((x) => x.length >= 3 && x.endsWith("하"));
      if (a) return { base: a + "다", stem: a.slice(0, -1), removed: e.slice(a.length), kind: "용언", sure: false };
    }
    // 목록에 없으면 흔한 조사만 떼어 본다
    for (const p of PARTICLES) {
      if (e.length > p.length + 1 && e.endsWith(p)) return { base: e.slice(0, -p.length), stem: e.slice(0, -p.length), removed: p, kind: "체언", sure: false };
    }
    return none;
  }
  cands.sort((a, b) => b.score - a.score);
  const { score: _s, ...best } = cands[0];
  void _s;
  if (best.base === e && best.kind !== "부사") return { ...none, sure: best.sure };
  return best;
}

/** 원어 풀이의 우리말 뜻과 옛말·한자어 표제어로 낱말 목록을 만든다 */
export function buildLexicon(koMeanings: string[], heads: string[]): Set<string> {
  const lex = new Set<string>();
  for (const ko of koMeanings) {
    for (const raw of ko.split(/[·,/]/)) {
      const g = raw.replace(/\([^)]*\)/g, "").replace(/[^가-힣\s]/g, "").trim();
      if (!g) continue;
      lex.add(g.replace(/\s+/g, ""));
    }
  }
  for (const w of ["나", "내", "너", "네", "저", "제", "우리", "너희", "저희"]) lex.add(w);
  for (const h of heads) {
    const g = h.replace(/[^가-힣]/g, "");
    if (g && !h.startsWith("-")) lex.add(g);
  }
  return lex;
}
