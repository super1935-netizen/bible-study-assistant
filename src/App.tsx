import { useCallback, useEffect, useRef, useState } from "react";
import type { Book, Chapter, Pos } from "./types";
import { loadBooks, loadChapter, parseReference } from "./data";
import { getApiKey, MODEL, setApiKey } from "./ai";
import Picker from "./components/Picker";
import VerseDetail from "./components/VerseDetail";
import SearchPanel from "./components/SearchPanel";
import { SourceNote, SRC } from "./components/Sources";
import { ParallelLines, VERSIONS, type VersionKey } from "./components/ParallelView";

function readHash(): Pos | null {
  const m = location.hash.match(/^#\/(\d+)\/(\d+)(?:\/(\d+))?/);
  return m ? { b: +m[1], c: +m[2], v: m[3] ? +m[3] : null } : null;
}
const LAST = "last_pos";

export default function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [pos, setPos] = useState<Pos>(() => readHash() ?? JSON.parse(localStorage.getItem(LAST) ?? "null") ?? { b: 43, c: 1, v: null });
  const [ch, setCh] = useState<Chapter | null>(null);
  const [error, setError] = useState("");
  const [picker, setPicker] = useState(false);
  const [intro, setIntro] = useState(false);
  const [settings, setSettings] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<string | null>(null);
  const [font, setFont] = useState(() => Number(localStorage.getItem("font") ?? 18));
  const readRef = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<Record<VersionKey, boolean>>(() => JSON.parse(localStorage.getItem("par_show") ?? "null") ?? { en: false, o: false, la: false });
  useEffect(() => localStorage.setItem("par_show", JSON.stringify(show)), [show]);
  const anyPar = show.en || show.o || show.la;

  useEffect(() => {
    loadBooks().then(setBooks).catch((e) => setError(e.message));
    const onHash = () => { const p = readHash(); if (p) setPos(p); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    let alive = true;
    setError("");
    loadChapter(pos.b, pos.c)
      .then((d) => alive && setCh(d))
      .catch((e) => alive && setError(e.message));
    const h = `#/${pos.b}/${pos.c}${pos.v ? `/${pos.v}` : ""}`;
    if (location.hash !== h) history.replaceState(null, "", h);
    localStorage.setItem(LAST, JSON.stringify(pos));
    return () => { alive = false; };
  }, [pos]);

  // 마지막으로 본 절. 해설 창을 닫아도(같은 장) 그 절 자리에 머물게 한다.
  const lastVerse = useRef<Pos | null>(JSON.parse(localStorage.getItem("last_verse") ?? "null"));
  useEffect(() => {
    if (!ch || ch.b !== pos.b || ch.c !== pos.c) return;
    const prev = lastVerse.current;
    if (pos.v) {
      lastVerse.current = pos;
      localStorage.setItem("last_verse", JSON.stringify(pos));
      document.getElementById(`v${pos.v}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    } else if (prev && prev.b === pos.b && prev.c === pos.c && prev.v) {
      // 창이 닫히며 아래 여백이 줄어든 뒤에 다시 맞춘다
      requestAnimationFrame(() => document.getElementById(`v${prev.v}`)?.scrollIntoView({ block: "center" }));
    } else {
      lastVerse.current = null;
      localStorage.removeItem("last_verse");
      readRef.current?.scrollTo({ top: 0 });
    }
  }, [ch, pos]);

  useEffect(() => { document.documentElement.style.setProperty("--read-size", `${font}px`); localStorage.setItem("font", String(font)); }, [font]);

  const go = useCallback((p: Pos) => {
    history.pushState(null, "", `#/${p.b}/${p.c}${p.v ? `/${p.v}` : ""}`);
    setPos(p);
  }, []);

  const book = books.find((b) => b.i === pos.b);
  const ready = ch && book && ch.b === pos.b && ch.c === pos.c;
  const verse = ready && pos.v ? ch.verses.find((v) => v.v === pos.v) : undefined;

  function search(e: React.FormEvent) {
    e.preventDefault();
    const p = parseReference(query, books);
    if (p) { go(p); setQuery(""); return; }
    const q = query.trim();
    if (q) { setError(""); setFound(q); (document.activeElement as HTMLElement | null)?.blur(); }
  }
  const prev = () => book && (pos.c > 1 ? go({ b: pos.b, c: pos.c - 1, v: null }) : pos.b > 1 && go({ b: pos.b - 1, c: books[pos.b - 2].verses.length, v: null }));
  const next = () => book && (pos.c < book.verses.length ? go({ b: pos.b, c: pos.c + 1, v: null }) : pos.b < 66 && go({ b: pos.b + 1, c: 1, v: null }));

  return (
    <div className={`app ${verse ? "has-detail" : ""}`}>
      <header className="top">
        <button className="loc" onClick={() => setPicker(true)} disabled={!books.length}>
          {book ? `${book.ko} ${pos.c}장` : "불러오는 중"} <span aria-hidden>▾</span>
        </button>
        <form className="search" onSubmit={search}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" enterKeyHint="search" placeholder="구절·단어 검색 (룻 1:16, 온유)" aria-label="구절 이동 또는 단어 검색" />
        </form>
        <a className="gb-link" href="./goldenbell.html" aria-label="성경 골든벨" title="성경 골든벨">🔔</a>
        <button className="icon" onClick={() => setSettings(true)} aria-label="설정">⚙</button>
      </header>

      <main className="read" ref={readRef}>
        {error && <p className="error">{error}</p>}
        {ready ? (
          <>
            <div className="chapter-head">
              <h1>{book.ko} {ch.c}장</h1>
              <button className="link" onClick={() => setIntro(true)}>책 개관</button>
            </div>
            <div className="par-toggle" role="group" aria-label="대조 본문">
              <span className="muted small">함께 보기</span>
              {VERSIONS.map(([k, label]) => (
                <button key={k} className={`chip ${show[k] ? "on" : ""}`} aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}>{label}</button>
              ))}
            </div>
            <p className="hint">구절을 누르면 해설, 대조 본문, 관주(함께 볼 구절), 원어, 배경 자료가 열립니다.</p>
            <ol className={`verses ${anyPar ? "with-par" : ""}`}>
              {ch.verses.map((v) => (
                <li key={v.v} id={`v${v.v}`}>
                  <button className={`verse ${pos.v === v.v ? "sel" : ""}`} onClick={() => go({ b: pos.b, c: pos.c, v: pos.v === v.v ? null : v.v })}>
                    <sup>{v.v}</sup>{v.j ? <span className="muted joined">({v.j}절과 합쳐 번역됨)</span> : v.t}
                  </button>
                  {anyPar && <ParallelLines ch={ch} verse={v} show={show} />}
                </li>
              ))}
            </ol>
            <nav className="pager">
              <button onClick={prev} disabled={pos.b === 1 && pos.c === 1}>‹ 이전 장</button>
              <button onClick={next} disabled={pos.b === 66 && pos.c === book.verses.length}>다음 장 ›</button>
            </nav>
            <SourceNote>본문 {SRC.krv}{show.en && ` · ${SRC.kjv}`}{show.o && ` · ${SRC.orig}`}{show.la && ` · ${SRC.vulgate}`}</SourceNote>
          </>
        ) : !error && <p className="muted">불러오는 중…</p>}
      </main>

      {verse && book && ch && (
        <VerseDetail
          book={book} ch={ch} verse={verse}
          onGo={go}
          onClose={() => go({ b: pos.b, c: pos.c, v: null })}
          onBookIntro={() => setIntro(true)}
          onSettings={() => setSettings(true)}
        />
      )}

      {picker && books.length > 0 && (
        <Picker books={books} current={pos.b} onClose={() => setPicker(false)} onPick={(b, c) => { setPicker(false); go({ b, c, v: null }); }} />
      )}
      {found && books.length > 0 && <SearchPanel q={found} books={books} onGo={go} onClose={() => setFound(null)} />}
      {intro && book && <BookIntro book={book} onClose={() => setIntro(false)} />}
      {settings && <Settings font={font} setFont={setFont} onClose={() => setSettings(false)} />}
    </div>
  );
}

function BookIntro({ book, onClose }: { book: Book; onClose: () => void }) {
  const total = book.verses.reduce((a, b) => a + b, 0);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${book.ko} 개관`}>
        <header className="modal-head">
          <strong>{book.ko} 개관</strong>
          <button className="icon" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <dl className="facts">
          <dt>구분</dt><dd>{book.ot ? "구약" : "신약"} {book.i <= 39 ? book.i : book.i - 39}번째 책</dd>
          <dt>분량</dt><dd>{book.verses.length}장 {total}절</dd>
          <dt>원어</dt><dd>{book.ot ? "히브리어(일부 아람어)" : "헬라어"}</dd>
        </dl>
        {book.easton ? (
          <>
            <h3 className="section-title">성경 사전 설명 — “{book.easton.title}”</h3>
            <p className="muted small">원문(영어)을 그대로 싣습니다. 19세기 사전의 견해이므로 저자·연대 등은 최신 연구와 다를 수 있습니다. 우리말 요약이 필요하면 구절을 고른 뒤 “AI 정리” 탭을 쓰세요.</p>
            <p className="pre" lang="en">{book.easton.text}</p>
            <SourceNote>{SRC.easton}</SourceNote>
          </>
        ) : <p className="empty">이 책의 사전 항목이 없습니다.</p>}
      </div>
    </div>
  );
}

function Settings({ font, setFont, onClose }: { font: number; setFont: (n: number) => void; onClose: () => void }) {
  const [key, setKey] = useState(getApiKey());
  const [saved, setSaved] = useState(false);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="설정">
        <header className="modal-head">
          <strong>설정</strong>
          <button className="icon" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <h3 className="section-title">글자 크기</h3>
        <div className="row">
          <button onClick={() => setFont(Math.max(14, font - 1))}>가-</button>
          <span>{font}px</span>
          <button onClick={() => setFont(Math.min(28, font + 1))}>가+</button>
        </div>
        <h3 className="section-title">AI 정리 (선택)</h3>
        <p className="muted small">
          “AI 정리” 탭은 본인의 Anthropic API 키로 {MODEL} 모델을 호출합니다. 키는 이 기기에만 저장되고 Anthropic 외의 곳으로 보내지 않습니다. 사용량에 따라 요금이 청구되니, 다른 사람과 함께 쓰는 기기에서는 입력하지 마세요.
        </p>
        <input type="password" value={key} onChange={(e) => { setKey(e.target.value); setSaved(false); }} placeholder="sk-ant-..." aria-label="API 키" autoComplete="off" />
        <div className="row">
          <button className="primary" onClick={() => { setApiKey(key); setSaved(true); }}>저장</button>
          <button onClick={() => { setApiKey(""); setKey(""); setSaved(true); }}>지우기</button>
          {saved && <span className="muted">저장했습니다</span>}
        </div>
        <h3 className="section-title">자료 출처</h3>
        <ul className="small credits">
          {Object.values(SRC).map((s) => <li key={s}>{s}</li>)}
        </ul>
      </div>
    </div>
  );
}
