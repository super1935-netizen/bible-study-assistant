import { useEffect, useState } from "react";
import type { Book, Chapter, LatinEntry, LexEntry, Verse, Word } from "../types";
import { loadKeywords, loadShortKeywords, type Keyword } from "../data";
import { describeError, explainWord, getApiKey, uncitedLines } from "../ai";
import Markdown from "./Markdown";
import { SourceNote, SRC } from "./Sources";
import { latinKo, origKo } from "../hangul";

/** "mitis · mansuetudo" → 단어마다 한글 발음을 붙인다 */
function LatinWithKo({ text }: { text: string }) {
  const parts = text.split(" · ");
  return <>{parts.map((p, i) => <span key={i}>{i > 0 && " · "}<i lang="la">{p}</i> <span className="w-ko" lang="ko">({latinKo(p)})</span></span>)}</>;
}

/** 이 절에 나오는 핵심 단어(직접 정리한 우리말 단어 연구) */
export function KeywordCards({ verse }: { verse: Verse }) {
  const [kw, setKw] = useState<Record<string, Keyword> | null>(null);
  const [extra, setExtra] = useState<Record<string, Keyword>>({});
  useEffect(() => { loadKeywords().then(setKw).catch(() => setKw({})); }, []);
  useEffect(() => {
    if (!kw) return;
    let live = true;
    const missing = verse.w.map((w) => w[3].slice(0, 5)).filter((s) => !kw[s]);
    setExtra({});
    if (missing.length) loadShortKeywords(missing).then((x) => { if (live) setExtra(x); });
    return () => { live = false; };
  }, [kw, verse]);
  if (!kw) return null;
  const seen = new Set<string>();
  const found: [Word, Keyword][] = [];
  for (const w of verse.w) {
    const k = kw[w[3].slice(0, 5)] ?? extra[w[3].slice(0, 5)];
    if (k && !seen.has(k.id)) { seen.add(k.id); found.push([w, k]); }
  }
  if (!found.length) return null;
  const full = found.filter(([, k]) => !k.brief);
  const brief = found.filter(([, k]) => k.brief);
  return (
    <section className="keywords">
      <h3 className="section-title">핵심 단어 풀이</h3>
      {full.map(([w, k]) => <KeywordCard key={k.id} w={w} k={k} />)}
      {brief.length > 0 && (
        <div className="kw-brief-list">
          <p className="muted small">이 절의 낱말 {brief.length}개 · 누르면 간추린 풀이가 펼쳐집니다</p>
          {brief.map(([w, k]) => (
            <details key={k.id} className="card kw kw-brief">
              <summary><KeywordHead k={k} /></summary>
              <KeywordBody w={w} k={k} />
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

function keywordTr(k: Keyword) {
  return k.tr || (k.tl ? origKo(k.orig, k.tl, k.lang === "he") : "");
}

function KeywordHead({ k }: { k: Keyword }) {
  return (
    <span className="kw-head">
      <strong>{k.ko}</strong>
      <span className="kw-orig" lang={k.lang}>{k.orig}</span>
      <span className="muted small">{keywordTr(k)}</span>
      {k.la && <span className="kw-la">라틴어 <LatinWithKo text={k.la} /></span>}
    </span>
  );
}

function KeywordBody({ w, k }: { w?: Word; k: Keyword }) {
  return (
    <>
      {w && <p className="muted small">이 절의 형태: <span lang={k.lang}>{w[0]}</span>{w[7] ? <> · 불가타: <i lang="la">{w[7]}</i> <span lang="ko">({latinKo(w[7])})</span></> : null}</p>}
      {k.body.map(([title, text], i) => (
        <div key={i} className="kw-sec">
          <h5>{title}</h5>
          <p>{text}</p>
        </div>
      ))}
      <SourceNote>{k.src}</SourceNote>
    </>
  );
}

export function KeywordCard({ w, k }: { w?: Word; k: Keyword }) {
  return (
    <article className="card kw">
      <header><KeywordHead k={k} /></header>
      <KeywordBody w={w} k={k} />
    </article>
  );
}

/** 단어를 펼쳤을 때 보이는 라틴어 부분 */
export function LatinPart({ w, le }: { w: Word; le?: LatinEntry }) {
  if (!w[7]) return <p className="muted small">불가타에서 이 단어에 대응하는 라틴어를 찾지 못했습니다(의역이거나 절 구분이 달라서일 수 있습니다).</p>;
  return (
    <div className="latin-part">
      <dl>
        <dt>라틴어 <span className="muted small">(자동 짝짓기)</span></dt>
        <dd><i lang="la">{w[7]}</i> <span lang="ko">[{latinKo(w[7])}]</span> {le && <>← 기본형 <b lang="la">{le.h}</b> <span lang="ko">[{latinKo(le.h)}]</span></>}</dd>
        {le?.see && (<><dt>참조 항목</dt><dd lang="la">{le.see}</dd></>)}
        {le?.n && (<><dt>어원·문법</dt><dd lang="en" className="small">{le.n}</dd></>)}
      </dl>
      {le ? (
        <details>
          <summary>라틴어 사전 뜻풀이 (영어 원문)</summary>
          {le.d.map((d, i) => <p key={i} className="small" lang="en">{d}</p>)}
        </details>
      ) : <p className="muted small">사전에서 이 기본형을 찾지 못했습니다.</p>}
      <SourceNote>{SRC.vulgate} · {SRC.ls} · {SRC.latalign}</SourceNote>
    </div>
  );
}

/** AI로 이 단어의 사전 자료를 우리말로 풀이 */
export function WordAi({ book, ch, verse, w, lx, le }: { book: Book; ch: Chapter; verse: Verse; w: Word; lx?: LexEntry; le?: LatinEntry }) {
  const cacheKey = `word_ko_v1:${ch.b}.${ch.c}.${verse.v}:${w[3]}:${w[0]}`;
  const [text, setText] = useState(() => localStorage.getItem(cacheKey) ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!lx && !le) return null;
  async function run() {
    setBusy(true); setError(""); setText("");
    try {
      const t = await explainWord(book, ch, verse, w, lx, le, setText);
      setText(t); localStorage.setItem(cacheKey, t);
    } catch (e) { setError(describeError(e)); } finally { setBusy(false); }
  }
  const uncited = !busy && text ? uncitedLines(text) : [];
  return (
    <div className="word-ai">
      {getApiKey()
        ? <button onClick={run} disabled={busy}>{busy ? "풀이하는 중…" : text ? "다시 풀이" : "사전 뜻을 우리말로 풀이 (AI)"}</button>
        : <p className="muted small">설정에 API 키를 넣으면 이 단어의 원어·라틴어 사전 뜻을 우리말로 풀어 줍니다.</p>}
      {error && <p className="error">{error}</p>}
      {text && <Markdown text={text} onCite={() => {}} />}
      {uncited.length > 0 && <div className="warn">근거 번호가 없는 문장 {uncited.length}개는 사전에서 확인되지 않았으니 참고하지 마세요.</div>}
    </div>
  );
}
