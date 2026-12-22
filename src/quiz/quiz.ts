import bankJson from "./bank.json";
import text from "./hebrews.json";

export type Level = "중" | "상" | "최상";
export interface Lecture { speaker: string; title: string; url: string; time: string; quote: string }
export interface Question {
  id: string; b: number; c: number; v: number; v2: number;
  lv: Level; k: "주" | "객" | "OX"; q: string;
  a: string[][]; // 답마다 [대표 답, 인정 답…]
  ord: boolean; // 순서대로 답해야 하는지
  ch: string[]; t: string; n: string;
  lec?: Lecture; // 강의 내용으로 만든 문제일 때만
  mine?: boolean;
}
export const BANK = bankJson as Question[];
export const HEBREWS = text as string[][];
export const LEVELS: Level[] = ["중", "상", "최상"];
export const verseText = (c: number, v: number, v2 = v) => (HEBREWS[c - 1] ?? []).slice(v - 1, v2).join(" ");
export const refOf = (q: Question) => `히 ${q.c}:${q.v}${q.v2 > q.v ? `-${q.v2}` : ""}`;
export const answerText = (q: Question) => q.a.map((x) => x[0]).join(", ");

const norm = (s: string) => s.replace(/[^가-힣A-Za-z0-9/]/g, "").toLowerCase();
const TAIL = /(입니다|이에요|예요|이다|이요|으로|에서|을|를|이|가|은|는|로)$/;
/** 띄어쓰기·문장부호를 무시하고, 끝에 붙은 조사 하나까지는 봐준다 */
export function same(input: string, alts: string[]): boolean {
  const x = norm(input);
  if (!x) return false;
  return alts.some((a) => { const n = norm(a); return x === n || (x.startsWith(n) && TAIL.test(x) && x.replace(TAIL, "") === n); });
}
export function grade(q: Question, inputs: string[]): boolean {
  if (q.ord || q.a.length === 1) return q.a.every((alts, i) => same(inputs[i] ?? "", alts));
  const left = [...inputs];
  return q.a.every((alts) => { const i = left.findIndex((x) => same(x, alts)); if (i < 0) return false; left.splice(i, 1); return true; });
}
export function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const read = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? d; } catch { return d; } };
export const store = {
  mine: () => read<unknown[]>("gb_mine", []).map(clean).filter((q): q is Question => !!q),
  setMine: (q: Question[]) => localStorage.setItem("gb_mine", JSON.stringify(q)),
  wrong: () => read<string[]>("gb_wrong", []),
  setWrong: (ids: string[]) => localStorage.setItem("gb_wrong", JSON.stringify(ids)),
  game: () => read<Game | null>("gb_game", null),
  setGame: (g: Game | null) => (g ? localStorage.setItem("gb_game", JSON.stringify(g)) : localStorage.removeItem("gb_game")),
};
export interface Game { qs: Question[]; spare: Question[]; i: number; sec: number; total: number; left: number }

export const safeUrl = (u: string) => (/^https?:\/\//i.test(u.trim()) ? u.trim() : "");
const str = (x: unknown, max = 500) => (typeof x === "string" ? x.trim().slice(0, max) : "");
/** 저장하거나 불러온 내 문제를 검사해 틀이 맞는 것만 받아들인다 */
export function clean(x: unknown): Question | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Record<string, unknown>;
  const c = Number(r.c), v = Number(r.v);
  const q = str(r.q);
  const k = r.k === "OX" ? "OX" : "주";
  const a = Array.isArray(r.a) ? r.a.map((p) => (Array.isArray(p) ? p.map((s) => str(s, 100)).filter(Boolean) : [])).filter((p) => p.length) : [];
  if (!q || !a.length || !HEBREWS[c - 1]?.[v - 1]) return null;
  if (k === "OX" && !["O", "X"].includes(a[0][0])) return null;
  const l = r.lec as Record<string, unknown> | undefined;
  return {
    id: str(r.id, 60) || `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    b: 58, c, v, v2: v, lv: LEVELS.includes(r.lv as Level) ? (r.lv as Level) : "중", k, q, a, ord: r.ord === true, ch: [], t: verseText(c, v), n: str(r.n), mine: true,
    lec: l && typeof l === "object" ? { speaker: str(l.speaker, 60), title: str(l.title, 200), url: safeUrl(str(l.url)), time: str(l.time, 12), quote: str(l.quote, 600) } : undefined,
  };
}
