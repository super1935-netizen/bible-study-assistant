import mhko from "./mhko.json";
import type { Book, Chapter, Commentary, CommentaryKo } from "./types";

const base = import.meta.env.BASE_URL;
let booksPromise: Promise<Book[]> | null = null;
const chapterCache = new Map<string, Promise<Chapter>>();

export function loadBooks(): Promise<Book[]> {
  booksPromise ??= fetch(`${base}data/books.json`).then((r) => {
    if (!r.ok) throw new Error("책 목록을 불러오지 못했습니다");
    return r.json();
  });
  return booksPromise;
}

export function loadChapter(b: number, c: number): Promise<Chapter> {
  const k = `${b}/${c}`;
  let p = chapterCache.get(k);
  if (!p) {
    p = fetch(`${base}data/${k}.json`).then((r) => {
      if (!r.ok) throw new Error("본문을 불러오지 못했습니다");
      return r.json();
    });
    p.catch(() => chapterCache.delete(k));
    chapterCache.set(k, p);
  }
  return p;
}

/** brief: 간추린 풀이(자주 나오는 낱말). tr이 비어 있으면 tl(원어 음역)로 한글 발음을 만든다 */
export interface Keyword { id: string; ko: string; orig: string; tr: string; tl?: string; lang: string; la: string; body: [string, string][]; src: string; brief?: boolean }
let kwPromise: Promise<Record<string, Keyword>> | null = null;
/** 핵심 단어 풀이: Strong 번호(앞 5자리) → 항목 */
export function loadKeywords(): Promise<Record<string, Keyword>> {
  kwPromise ??= fetch(`${base}data/keywords.json`).then((r) => {
    if (!r.ok) throw new Error("핵심 단어 자료를 불러오지 못했습니다");
    return r.json();
  });
  return kwPromise;
}

const kwShardCache = new Map<string, Promise<Record<string, Keyword>>>();
let kwIndex: Promise<Set<string>> | null = null;
/** 나머지 모든 낱말의 짧은 풀이: Strong 번호 앞 세 자리별 파일에서 필요한 것만 불러온다 */
export async function loadShortKeywords(strongs: string[]): Promise<Record<string, Keyword>> {
  kwIndex ??= fetch(`${base}data/kw/index.json`).then((r) => (r.ok ? r.json() : [])).then((a: string[]) => new Set(a)).catch(() => new Set<string>());
  const have = await kwIndex;
  const keys = [...new Set(strongs.map((s) => s.slice(0, 3)))].filter((k) => have.has(k));
  const parts = await Promise.all(keys.map((k) => {
    let p = kwShardCache.get(k);
    if (!p) {
      p = fetch(`${base}data/kw/${k}.json`).then((r) => {
        if (!r.ok) throw new Error("낱말 풀이를 불러오지 못했습니다");
        return r.json();
      });
      p.catch(() => kwShardCache.delete(k));
      kwShardCache.set(k, p);
    }
    return p.catch(() => ({}));
  }));
  return Object.assign({}, ...parts);
}

/** 우리말 옮김이 있는 장(책 → 장 목록). scripts/make_mh_ko.py가 만든다 */
export const hasKoreanCommentary = (b: number, c: number) => (mhko as Record<string, number[]>)[String(b)]?.includes(c) ?? false;

const mhKoCache = new Map<string, Promise<CommentaryKo | null>>();
export function loadCommentaryKo(b: number, c: number): Promise<CommentaryKo | null> {
  if (!hasKoreanCommentary(b, c)) return Promise.resolve(null);
  const k = `${b}/${c}`;
  let p = mhKoCache.get(k);
  if (!p) {
    p = fetch(`${base}data/mhko/${k}.json`).then((r) => {
      if (!r.ok) throw new Error("우리말 해설을 불러오지 못했습니다");
      return r.json();
    });
    p.catch(() => mhKoCache.delete(k));
    mhKoCache.set(k, p);
  }
  // 우리말을 못 받아도 원문은 보이게 한다
  return p.catch(() => null);
}

const mhCache = new Map<string, Promise<Commentary>>();
export function loadCommentary(b: number, c: number): Promise<Commentary> {
  const k = `${b}/${c}`;
  let p = mhCache.get(k);
  if (!p) {
    p = fetch(`${base}data/mh/${k}.json`).then((r) => {
      if (!r.ok) throw new Error("주석을 불러오지 못했습니다");
      return r.json();
    });
    p.catch(() => mhCache.delete(k));
    mhCache.set(k, p);
  }
  return p;
}

/** "룻 1:1", "룻기 1장 3절", "요한1서 1:9", "요3:16" 같은 입력을 위치로 바꾼다 */
export function parseReference(input: string, books: Book[]) {
  const s = input.replace(/\s+/g, "");
  // 긴 이름부터 맞춰 봐야 "요한1서"가 "요"로 잘못 잡히지 않는다
  const names = books
    .flatMap((b) => [[b.ko, b] as const, [b.ab, b] as const])
    .sort((a, b) => b[0].length - a[0].length);
  for (const [name, book] of names) {
    if (!s.startsWith(name)) continue;
    const m = s.slice(name.length).match(/^(\d+)(?:(?:[:.]|장)(\d+)절?|장)?$/);
    if (!m) continue;
    const c = Number(m[1]);
    if (c < 1 || c > book.verses.length) return null;
    const v = m[2] ? Number(m[2]) : null;
    if (v !== null && (v < 1 || v > book.verses[c - 1])) return null;
    return { b: book.i, c, v };
  }
  return null;
}

/** 데이터 키 "8.1.1" 또는 "5.28.23-5.28.24" → 위치 */
export function refKeyToPos(k: string) {
  const [b, c, v] = k.split("-")[0].split(".").map(Number);
  return { b, c, v };
}

/** 이 절(또는 여러 원어 번호)의 낱말 풀이: 핵심·간추린 풀이를 먼저, 없으면 짧은 풀이 */
export async function loadKeywordsFor(strongs: string[]): Promise<Record<string, Keyword>> {
  const main = await loadKeywords().catch(() => ({} as Record<string, Keyword>));
  const keys = [...new Set(strongs.map((s) => s.slice(0, 5)))];
  const extra = await loadShortKeywords(keys.filter((k) => !main[k]));
  const out: Record<string, Keyword> = {};
  for (const k of keys) { const e = main[k] ?? extra[k]; if (e) out[k] = e; }
  return out;
}

/** 찾아보기 목록 한 줄: [키, 우리말 뜻, 원어, 음역(로마자), 라틴어, 종류(0 핵심 · 1 간추린 · 2 짧은), 한글 발음(정리해 둔 경우)] */
export type KwRow = [key: string, ko: string, orig: string, tl: string, la: string, kind: 0 | 1 | 2, tr: string];
let kwRows: Promise<KwRow[]> | null = null;
export function loadKeywordIndex(): Promise<KwRow[]> {
  kwRows ??= fetch(`${base}data/search/kw.json`).then((r) => {
    if (!r.ok) throw new Error("낱말 찾아보기 자료를 불러오지 못했습니다");
    return r.json();
  });
  kwRows.catch(() => { kwRows = null; });
  return kwRows;
}

/** 개역한글 전체 본문: [책][장][절] (검색용) */
let krv: Promise<string[][][]> | null = null;
export function loadFullText(): Promise<string[][][]> {
  krv ??= fetch(`${base}data/search/krv.json`).then((r) => {
    if (!r.ok) throw new Error("본문 검색 자료를 불러오지 못했습니다");
    return r.json();
  });
  krv.catch(() => { krv = null; });
  return krv;
}

/** 개역한글 옛말·한자어 풀이 한 항목 (scripts/ko_gloss/*.tsv에서 만든 것) */
export interface KoGloss {
  h: string; // 표제어
  hj?: string; // 한자
  k: "옛말" | "한자어" | "어미";
  m: string; // 뜻
  f: string[]; // 찾을 꼴 ('='로 시작하면 어절 전체가 같을 때만)
  n: number; // 개역한글에 나오는 어절 수
}
let ko: Promise<KoGloss[]> | null = null;
export function loadKoGloss(): Promise<KoGloss[]> {
  ko ??= fetch(`${base}data/search/ko.json`).then((r) => {
    if (!r.ok) throw new Error("우리말 풀이 자료를 불러오지 못했습니다");
    return r.json();
  });
  ko.catch(() => { ko = null; });
  return ko;
}
