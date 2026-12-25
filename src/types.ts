/** 원문 단어: 문맥 의미(sense)는 STEPBible이 이 자리에 붙인 세부 뜻, ms는 사본 차이(TR=공인 본문에만, NA=비평 본문에만) */
export type Word = [orig: string, translit: string, english: string, strong: string, morph: string, sense: string, ms: "" | "TR" | "NA", latin?: string, latinLemma?: string];

/** Lewis & Short 라틴어 사전 항목: h 기본형, n 어원·문법 메모, d 뜻풀이(영어), see 참조한 항목 */
export interface LatinEntry { h: string; n: string; d: string[]; see?: string }
export type XRef = [refKey: string, votes: number, tsk: 0 | 1];

/** 대조 본문. 각 항목은 [장, 절, 본문] — 번호는 그 번역의 절 번호 */
export interface Parallel {
  en: [number, number, string][];
  o: [number, number, string][];
  la: [number, number, string, "" | "공유" | "라틴어에만"][];
  part?: 1;
}

/** j: 이 절이 앞 절(j절)에 합쳐 번역되어 본문이 그쪽에 있음 */
export interface Verse { v: number; t: string; w: Word[]; x: XRef[]; e: string[]; p: Parallel; j?: number }

export interface CommentaryUnit { h: string | null; v: [number, number]; t: string }
export interface Commentary { intro: string; units: CommentaryUnit[] }

export interface Entity {
  id: string;
  name: string;
  kind: "person" | "place" | "other";
  summary: string;
  period?: string;
  brief?: string;
  geo?: [number, number];
  orig: string[];
  easton?: string;
  ko?: string;
  alt?: string[];
}

export interface LexEntry { lemma: string; tr: string; pos: string; gloss: string; def: string }

export interface Chapter {
  b: number;
  c: number;
  verses: Verse[];
  refs: Record<string, { l: string; t: string }>;
  ents: Record<string, Entity>;
  lex: Record<string, LexEntry>;
  llex?: Record<string, LatinEntry>;
}

export interface Book {
  i: number;
  ko: string;
  ab: string;
  en: string;
  ot: boolean;
  verses: number[];
  easton: { title: string; text: string } | null;
}

export interface Pos { b: number; c: number; v: number | null }
/** 주석의 우리말 간추린 옮김. units와 p의 순서는 Commentary의 단락·문단 순서와 같다 */
export interface CommentaryKo { intro: string; units: { h: string; p: string[] }[] }
