import { useEffect, useMemo, useState } from "react";
import type { Book, Pos } from "../types";
import { loadFullText, loadKeywordIndex, loadKeywordsFor, loadKoGloss, type Keyword, type KoGloss, type KwRow } from "../data";
import { koSearchScore, searchScore } from "../wordmatch";
import { KoGlossCard } from "./KoGlossCard";
import { KeywordCard } from "./WordStudy";
import { SourceNote, SRC } from "./Sources";
import { origKo } from "../hangul";

interface Hit { b: number; c: number; v: number; t: string }
const KIND = ["핵심 단어", "간추린 풀이", "짧은 풀이"];
const PAGE = 50;

/** 검색창에 구절 주소가 아닌 말을 넣었을 때: 낱말 풀이와 개역한글 본문에서 찾는다 */
export default function SearchPanel({ q, books, onGo, onClose }: { q: string; books: Book[]; onGo: (p: Pos) => void; onClose: () => void }) {
  const [rows, setRows] = useState<KwRow[] | null>(null);
  const [koList, setKoList] = useState<KoGloss[] | null>(null);
  const [text, setText] = useState<string[][][] | null>(null);
  const [error, setError] = useState("");
  const [kwShown, setKwShown] = useState(20);
  const [vShown, setVShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [entry, setEntry] = useState<Keyword | null>(null);
  const [book, setBook] = useState<number | null>(null);

  useEffect(() => {
    loadKeywordIndex().then(setRows).catch((e) => setError(e.message));
    loadFullText().then(setText).catch((e) => setError(e.message));
    loadKoGloss().then(setKoList).catch(() => setKoList([]));
  }, []);
  useEffect(() => { setKwShown(20); setVShown(PAGE); setOpen(null); setBook(null); }, [q]);
  useEffect(() => {
    setEntry(null);
    if (open) loadKeywordsFor([open]).then((m) => setEntry(m[open] ?? null));
  }, [open]);

  // 원어의 한글 발음(정리해 둔 것이 없으면 음역에서 만든다): 결과에 보여 주고 '아가페'처럼 발음으로도 찾는다
  const prons = useMemo(() => new Map((rows ?? []).map((r) => [r[0], r[6] || origKo(r[2], r[3], r[0][0] === "H")])), [rows]);
  const words = useMemo(() => {
    if (!rows) return [];
    return rows
      .map((r) => [r, searchScore(q, r[1], r[2], r[3], r[4], prons.get(r[0]))] as const)
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1] || a[0][5] - b[0][5])
      .map(([r]) => r);
  }, [rows, q, prons]);

  const koHits = useMemo(() => (koList ?? [])
    .map((g) => [g, koSearchScore(q, g)] as const)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || b[0].n - a[0].n)
    .slice(0, 8)
    .map(([g]) => g), [koList, q]);

  const nq = q.replace(/\s+/g, "");
  const hits = useMemo(() => {
    const out: Hit[] = [];
    if (!text || !nq) return out;
    text.forEach((chs, bi) => chs.forEach((vs, ci) => vs.forEach((t, vi) => {
      if (t && t.replace(/\s+/g, "").includes(nq)) out.push({ b: bi + 1, c: ci + 1, v: vi + 1, t });
    })));
    return out;
  }, [text, nq]);
  const perBook = useMemo(() => {
    const m = new Map<number, number>();
    for (const h of hits) m.set(h.b, (m.get(h.b) ?? 0) + 1);
    return [...m];
  }, [hits]);
  const shownHits = book ? hits.filter((h) => h.b === book) : hits;
  const mark = useMemo(() => {
    const chars = [...nq].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return chars.length ? new RegExp(`(${chars.join("\\s*")})`) : null;
  }, [nq]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal search-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="검색 결과">
        <header className="modal-head">
          <strong>‘{q}’ 검색</strong>
          <button className="icon" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        {error && <p className="error">{error}</p>}

        {koHits.length > 0 && (
          <>
            <h3 className="section-title">우리말 풀이 (옛말·한자어) {koHits.length}개</h3>
            {koHits.map((g) => <KoGlossCard key={g.h + (g.hj ?? "")} g={g} />)}
            <p className="muted small">개역한글의 옛말·한자어를 이 앱에서 우리말로 풀어 정리한 것입니다. 사전으로 확인할 수 있습니다.</p>
          </>
        )}

        <h3 className="section-title">원어 낱말 풀이 {rows ? `${words.length}개` : ""}</h3>
        {!rows ? <p className="muted">불러오는 중…</p> : words.length === 0 ? (
          <p className="empty">우리말 뜻·원어 발음·원어·라틴어에서 ‘{q}’를 찾지 못했습니다. ‘사랑하는’보다 ‘사랑’처럼 기본형으로 찾아 보세요.</p>
        ) : (
          <>
            <ul className="kw-results">
              {words.slice(0, kwShown).map((r) => (
                <li key={r[0]} className={open === r[0] ? "open" : ""}>
                  <button onClick={() => setOpen(open === r[0] ? null : r[0])}>
                    <strong>{r[1]}</strong>
                    <span className="kw-orig" lang={r[0][0] === "H" ? "he" : "grc"}>{r[2]}</span>
                    <span className="muted small">{prons.get(r[0])}</span>
                    <span className="badge">{r[0][0] === "H" ? "구약" : "신약"} · {KIND[r[5]]}</span>
                  </button>
                  {open === r[0] && (entry ? <KeywordCard k={entry} /> : <p className="muted small">불러오는 중…</p>)}
                </li>
              ))}
            </ul>
            {words.length > kwShown && <button onClick={() => setKwShown(kwShown + 40)}>낱말 더 보기 ({words.length - kwShown}개 남음)</button>}
          </>
        )}

        <h3 className="section-title">개역한글 본문 {text ? `${hits.length}절` : ""}</h3>
        {!text ? <p className="muted">본문 전체를 불러오는 중… (처음 한 번만 받습니다)</p> : hits.length === 0 ? (
          <p className="empty">개역한글 본문에 ‘{q}’가 들어 있는 절이 없습니다. 띄어쓰기는 무시하고 찾습니다.</p>
        ) : (
          <>
            {perBook.length > 1 && (
              <div className="book-filter">
                <button className={`chip ${book === null ? "on" : ""}`} onClick={() => { setBook(null); setVShown(PAGE); }}>전체 {hits.length}</button>
                {perBook.map(([b, n]) => (
                  <button key={b} className={`chip ${book === b ? "on" : ""}`} onClick={() => { setBook(b); setVShown(PAGE); }}>
                    {books[b - 1]?.ab} {n}
                  </button>
                ))}
              </div>
            )}
            <ol className="refs">
              {shownHits.slice(0, vShown).map((h) => (
                <li key={`${h.b}.${h.c}.${h.v}`}>
                  <button className="ref" onClick={() => { onGo({ b: h.b, c: h.c, v: h.v }); onClose(); }}>
                    <span className="ref-label">{books[h.b - 1]?.ab} {h.c}:{h.v}</span>
                    <span className="ref-text">
                      {mark ? h.t.split(mark).map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s)) : h.t}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            {shownHits.length > vShown && <button onClick={() => setVShown(vShown + PAGE)}>구절 더 보기 ({shownHits.length - vShown}절 남음)</button>}
          </>
        )}
        <SourceNote>본문 {SRC.krv} · 낱말 풀이는 원어 사전(STEPBible)을 우리말로 옮긴 것</SourceNote>
      </div>
    </div>
  );
}
