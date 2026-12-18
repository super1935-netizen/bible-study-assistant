import type { Book, Chapter, Commentary } from "./types";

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
