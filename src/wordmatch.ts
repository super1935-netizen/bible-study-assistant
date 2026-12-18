import type { KoGloss } from "./data";

/**
 * 우리말 낱말과 원어 풀이의 우리말 뜻을 견주는 규칙.
 * 개역한글 본문과 원문은 낱말 단위로 짝지어진 자료가 없으므로, 그 절에 실제로 나오는 원어 낱말 가운데
 * 우리말 뜻이 누른 낱말과 겹치는 것을 고른다. 자동 짝짓기라 틀릴 수 있음을 화면에 밝힌다.
 */

/** 한글만 남긴다 ("온유한," → "온유한") */
export function hangulOnly(s: string) {
  return s.replace(/[^가-힣]/g, "");
}

/** "사랑하다 · 아끼다(아람어)" → ["사랑하다", "사랑", "아끼다", "아끼"] */
export function glossStems(ko: string): string[] {
  const out = new Set<string>();
  for (const raw of ko.split(/[·,/]/)) {
    const g = hangulOnly(raw.replace(/\([^)]*\)/g, ""));
    if (!g) continue;
    out.add(g);
    for (const end of ["하다", "되다", "이다", "다"]) {
      if (g.length > end.length && g.endsWith(end)) { out.add(g.slice(0, -end.length)); break; }
    }
  }
  return [...out];
}

/** 누른 낱말(어절)과 풀이의 우리말 뜻이 얼마나 맞는지. 0이면 맞지 않음 */
export function matchScore(eojeol: string, ko: string): number {
  const e = hangulOnly(eojeol);
  if (!e) return 0;
  let best = 0;
  for (const s of glossStems(ko)) {
    let sc = 0;
    if (s.length >= 2 && e.includes(s)) sc = s.length * 2 + (e.startsWith(s) ? 1 : 0);
    else if (s.length === 1 && e.startsWith(s)) sc = 1;
    if (sc > best) best = sc;
  }
  return best;
}

/** 검색어와 풀이 한 줄이 얼마나 맞는지 (우리말 뜻, 원어의 한글 발음, 원어, 음역, 라틴어) */
export function searchScore(q: string, ko: string, orig: string, tl: string, la: string, pron = ""): number {
  const qk = hangulOnly(q);
  if (qk) {
    const pr = hangulOnly(pron);
    const pb = pr && pr === qk ? 95 : pr && qk.length >= 2 && pr.startsWith(qk) ? 55 : 0;
    const qs = new Set([qk]);
    for (const end of ["하다", "되다", "다"]) if (qk.length > end.length && qk.endsWith(end)) qs.add(qk.slice(0, -end.length));
    let best = 0;
    const parts = ko.split(/[·,/]/).map((p) => hangulOnly(p.replace(/\([^)]*\)/g, ""))).filter(Boolean);
    const stems = glossStems(ko);
    for (const x of qs) {
      for (const p of parts) {
        if (p === x) best = Math.max(best, 100);
        else if (p.startsWith(x)) best = Math.max(best, 60);
        else if (x.length >= 2 && p.includes(x)) best = Math.max(best, 40);
      }
      if (stems.includes(x)) best = Math.max(best, 80);
    }
    return Math.max(best, pb);
  }
  const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f\u0591-\u05c7]/g, "").toLowerCase().replace(/[^\p{L}]/gu, "");
  const x = plain(q);
  if (!x) return 0;
  let best = 0;
  for (const f of [orig, tl, ...la.split(" · ")]) {
    const p = plain(f);
    if (!p) continue;
    if (p === x) best = Math.max(best, 90);
    else if (p.startsWith(x)) best = Math.max(best, 50);
  }
  return best;
}

/**
 * 누른 어절에 맞는 옛말·한자어 풀이를 찾는다.
 * - 낱말: 어절이 찾을 꼴로 시작하는 것 가운데 가장 긴 꼴('='는 어절 전체가 같을 때만)
 * - 말끝(어미): 어절이 그 꼴로 끝나는 것 가운데 가장 긴 것
 */
export function koGlossFor(eojeol: string, list: KoGloss[]): { words: KoGloss[]; end: KoGloss | null } {
  const e = hangulOnly(eojeol);
  let best = 0;
  let words: KoGloss[] = [];
  let end: KoGloss | null = null;
  let endLen = 0;
  if (!e) return { words, end };
  for (const g of list) {
    for (const f of g.f) {
      if (g.k === "어미") {
        if (e.length > f.length && e.endsWith(f) && f.length > endLen) { end = g; endLen = f.length; }
        continue;
      }
      const ok = f.startsWith("=") ? e === f.slice(1) : e.startsWith(f);
      const len = f.replace(/^=/, "").length;
      if (!ok) continue;
      if (len > best) { best = len; words = [g]; }
      else if (len === best && !words.includes(g)) words.push(g);
    }
  }
  // 낱말 꼴이 어절 전체를 덮으면 말끝은 따로 보이지 않는다
  if (end && best && best + endLen > e.length) end = null;
  return { words, end };
}

/** 검색어와 옛말·한자어 풀이 한 항목이 얼마나 맞는지 */
export function koSearchScore(q: string, g: KoGloss): number {
  const qk = hangulOnly(q);
  const qs = q.trim();
  if (g.hj && qs && g.hj.includes(qs)) return 90;
  if (!qk) return 0;
  const h = hangulOnly(g.h);
  if (h === qk) return 100;
  const forms = g.f.map((f) => f.replace(/^[=-]/, ""));
  if (forms.includes(qk)) return 95;
  if (qk.length >= 2 && h.startsWith(qk)) return 60;
  if (g.k !== "어미" && forms.some((f) => f.length >= 2 && qk.startsWith(f))) return 70;
  if (qk.length >= 2 && hangulOnly(g.m).includes(qk)) return 30;
  return 0;
}
