import { useEffect, useMemo, useState } from "react";
import type { Book, Chapter, Entity, Pos, Verse } from "../types";
import { describeMorph, eraKo } from "../morph";
import { loadKeywordIndex, loadKeywordsFor, loadKoGloss, refKeyToPos, type Keyword, type KoGloss } from "../data";
import { hangulOnly, koGlossFor, matchScore } from "../wordmatch";
import { KoGlossCard } from "./KoGlossCard";
import { analyze, buildLexicon, type Analysis } from "../korean";
import { collectSources, describeError, getApiKey, summarize, uncitedLines, type Source } from "../ai";
import Markdown from "./Markdown";
import { SourceNote, SRC } from "./Sources";
import { ParallelTab } from "./ParallelView";
import CommentaryTab from "./CommentaryTab";
import { KeywordCard, KeywordCards, LatinPart, WordAi } from "./WordStudy";
import { latinKo, origKo } from "../hangul";

type Tab = "par" | "mh" | "refs" | "words" | "bg" | "ai";
const TAB_KEY = "detail_tab";

interface Props {
  book: Book;
  ch: Chapter;
  verse: Verse;
  onGo: (p: Pos) => void;
  onClose: () => void;
  onBookIntro: () => void;
  onSettings: () => void;
}

export default function VerseDetail({ book, ch, verse, onGo, onClose, onBookIntro, onSettings }: Props) {
  const [tab, setTabState] = useState<Tab>(() => (localStorage.getItem(TAB_KEY) as Tab) || "mh");
  const setTab = (t: Tab) => { setTabState(t); localStorage.setItem(TAB_KEY, t); };
  const [pick, setPick] = useState<{ i: number; word: string } | null>(null);
  useEffect(() => setPick(null), [verse]);
  const tabs: [Tab, string, number?][] = [
    ["mh", "해설"],
    ["par", "대조"],
    ["refs", "관주", verse.x.length],
    ["words", "원어", verse.w.length],
    ["bg", "배경", verse.e.length],
    ["ai", "AI 정리"],
  ];
  return (
    <aside className="detail" aria-label="구절 자료">
      <header className="detail-head">
        <div>
          <div className="detail-ref">{book.ko} {ch.c}:{verse.v}</div>
          {verse.j ? <p className="detail-text">(개역한글은 이 절을 {verse.j}절과 합쳐 번역했습니다. 본문은 {verse.j}절에 있습니다.)</p> : (
            <p className="detail-text tappable">
              {verse.t.split(/(\s+)/).map((tok, i) => (/\S/.test(tok) && hangulOnly(tok)
                ? <button key={i} className={`tok ${pick?.i === i ? "on" : ""}`} onClick={() => setPick(pick?.i === i ? null : { i, word: tok })}>{tok}</button>
                : <span key={i}>{tok}</span>))}
            </p>
          )}
          {!verse.j && !pick && <p className="muted small tap-hint">낱말을 누르면 뜻을 찾아 줍니다</p>}
        </div>
        <button className="icon" onClick={onClose} aria-label="닫기">✕</button>
      </header>
      {pick && <WordPick key={`${verse.v}.${pick.i}`} word={pick.word} ch={ch} verse={verse} onClose={() => setPick(null)} onMore={() => { setPick(null); setTab("words"); }} onBg={() => { setPick(null); setTab("bg"); }} />}
      <nav className="tabs" role="tablist">
        {tabs.map(([id, label, n]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {label}
            {n ? <span className="count">{n}</span> : null}
          </button>
        ))}
      </nav>
      <div className="tab-body">
        {tab === "mh" && <CommentaryTab book={book} ch={ch} verse={verse} onSettings={onSettings} />}
        {tab === "par" && <ParallelTab book={book} ch={ch} verse={verse} />}
        {tab === "bg" && <Background ch={ch} verse={verse} book={book} onBookIntro={onBookIntro} />}
        {tab === "refs" && <Refs ch={ch} verse={verse} onGo={onGo} />}
        {tab === "words" && <Words book={book} ch={ch} verse={verse} />}
        {tab === "ai" && <AiSummary key={`${ch.b}.${ch.c}.${verse.v}`} book={book} ch={ch} verse={verse} onSettings={onSettings} />}
      </div>
    </aside>
  );
}

function Background({ book, ch, verse, onBookIntro }: { book: Book; ch: Chapter; verse: Verse; onBookIntro: () => void }) {
  const ents = verse.e.map((id) => ch.ents[id]).filter(Boolean);
  return (
    <div>
      <section className="card intro-link">
        <div>
          <strong>{book.ko} 개관</strong>
          <p className="muted">기록 배경과 구성에 관한 사전 설명</p>
        </div>
        <button onClick={onBookIntro}>열기</button>
      </section>
      <h3 className="section-title">이 절의 인물·지명</h3>
      {ents.length === 0 && <p className="empty">이 절에 연결된 인물·지명 자료가 없습니다. 책 개관이나 함께 볼 구절을 참고하세요.</p>}
      {ents.map((e) => <EntityCard key={e.id} e={e} nt={!book.ot} text={verse.t} />)}
    </div>
  );
}

function EntityCard({ e, nt, text }: { e: Entity; nt: boolean; text: string }) {
  // 신약이면 헬라어 이름을, 구약이면 히브리어 이름을 우선 보여 준다
  const greek = (s: string) => /[\u0370-\u03ff\u1f00-\u1fff]/.test(s);
  const name = (nt ? e.orig.find(greek) : e.orig.find((s) => !greek(s))) ?? e.orig[0];
  const kind = e.kind === "place" ? "지명" : e.kind === "person" ? "인물" : "고유명사";
  const era = eraKo(e.period);
  return (
    <article className="card entity">
      <header>
        <span className={`badge ${e.kind}`}>{kind}</span>
        <strong>{e.ko ? <>{e.ko} <span className="muted en-name">{e.name.replace(/_/g, " ")}</span></> : e.name.replace(/_/g, " ")}</strong>
        {name && <span className="orig" dir={greek(name) ? "ltr" : "rtl"} lang={greek(name) ? "grc" : "he"}>{name}</span>}
      </header>
      {e.ko && !text.replace(/\s/g, "").includes(e.ko) && (
        <p className="muted small">이 절에서는 ‘{e.ko}’라는 표기 대신 다른 이름·대명사·관련 낱말(예: 유대인, 하나님)로 나옵니다. 원문 태깅 기준으로 연결했습니다.</p>
      )}
      <dl>
        {era && (<><dt>시대</dt><dd>{era}</dd></>)}
        {e.brief && (<><dt>요약</dt><dd lang="en">{e.brief}</dd></>)}
        {e.geo && (
          <>
            <dt>위치</dt>
            <dd>
              <a href={`https://www.openstreetmap.org/?mlat=${e.geo[0]}&mlon=${e.geo[1]}#map=11/${e.geo[0]}/${e.geo[1]}`} target="_blank" rel="noreferrer">
                지도에서 보기 ({e.geo[0]}, {e.geo[1]})
              </a>
            </dd>
          </>
        )}
      </dl>
      <details>
        <summary>본문 근거 정보 (관계·언급 위치)</summary>
        <p className="pre" lang="en">{e.summary}</p>
        <SourceNote>{SRC.tipnr}</SourceNote>
      </details>
      {e.easton && (
        <details>
          <summary>성경 사전 설명</summary>
          <p className="pre" lang="en">{e.easton}</p>
          <SourceNote>{SRC.easton} — 19세기 사전의 견해이므로 최신 연구와 다를 수 있습니다.</SourceNote>
        </details>
      )}
      {!e.easton && <SourceNote>{SRC.tipnr}</SourceNote>}
    </article>
  );
}

function Refs({ ch, verse, onGo }: { ch: Chapter; verse: Verse; onGo: (p: Pos) => void }) {
  if (!verse.x.length) return <p className="empty">이 절에 연결된 교차 참조 구절이 없습니다.</p>;
  return (
    <div>
      <p className="muted small">아래 구절들은 같은 단어·사건·주제로 연결된다고 참조 자료에 기록된 구절입니다. 연결의 의미를 이 앱이 해석하지는 않습니다.</p>
      <ol className="refs">
        {verse.x.map(([k, votes, tsk]) => {
          const r = ch.refs[k];
          return (
            <li key={k}>
              <button className="ref" onClick={() => onGo(refKeyToPos(k))}>
                <span className="ref-label">{r.l}</span>
                <span className="ref-text">{r.t}</span>
                <span className="badges">
                  {tsk ? <span className="badge tsk">TSK</span> : null}
                  {votes > 0 && <span className="badge votes">추천 {votes}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <SourceNote>{SRC.tsk} · {SRC.openbible} (“추천”은 OpenBible 사용자 투표 수) · 본문 {SRC.krv}</SourceNote>
    </div>
  );
}

/** 조사·어미를 떼어 볼 때 맞춰 보는 우리말 낱말 목록 (원어 풀이의 우리말 뜻 + 옛말·한자어 표제어) */
let lexicon: Promise<Set<string>> | null = null;
function loadLexicon() {
  lexicon ??= Promise.all([loadKeywordIndex(), loadKoGloss()]).then(([rows, ko]) => buildLexicon(rows.map((r) => r[1]), ko.map((g) => g.h)));
  lexicon.catch(() => { lexicon = null; });
  return lexicon;
}

/** 본문의 낱말을 눌렀을 때: 이 절의 원어 가운데 우리말 뜻이 맞는 것을 찾아 보여 준다 */
function WordPick({ word, ch, verse, onClose, onMore, onBg }: { word: string; ch: Chapter; verse: Verse; onClose: () => void; onMore: () => void; onBg: () => void }) {
  const kw = useVerseKeywords(verse);
  const [chosen, setChosen] = useState<string | null>(null);
  const clean = hangulOnly(word);
  const [lex, setLex] = useState<Set<string> | null>(null);
  useEffect(() => { loadLexicon().then(setLex).catch(() => setLex(new Set())); }, []);
  const an: Analysis | null = useMemo(() => (lex ? analyze(clean, lex) : null), [lex, clean]);
  const ents = verse.e.map((id) => ch.ents[id]).filter((e) => e?.ko && clean.startsWith(hangulOnly(e.ko)));
  const items: { w: Verse["w"][number]; k: Keyword; s: number }[] = [];
  if (kw) {
    const seen = new Set<string>();
    for (const w of verse.w) {
      const k = kw[w[3].slice(0, 5)];
      if (!k || seen.has(k.id)) continue;
      seen.add(k.id);
      const sc = Math.max(matchScore(clean, k.ko), an && an.kind !== "그대로" ? Math.max(matchScore(an.stem, k.ko), matchScore(an.base, k.ko)) : 0);
      items.push({ w, k, s: sc });
    }
  }
  const best = Math.max(0, ...items.map((x) => x.s));
  const hits = best > 0 ? items.filter((x) => x.s >= Math.max(1, best - 1)).sort((a, b) => b.s - a.s).slice(0, 3) : [];
  const shown = chosen ? items.filter((x) => x.k.id === chosen) : hits;
  const [koList, setKoList] = useState<KoGloss[] | null>(null);
  useEffect(() => { loadKoGloss().then(setKoList).catch(() => setKoList([])); }, []);
  // 옛말·한자어 풀이: 누른 꼴 그대로 → 떼어 낸 줄기 → 기본형 순서로 찾는다. 말끝(어미) 풀이는 따로 한 줄로 보인다
  const koHit = useMemo(() => {
    if (!koList) return null;
    const direct = koGlossFor(clean, koList);
    let words = direct.words;
    if (!words.length && an && an.kind !== "그대로") {
      for (const x of [an.stem, an.base]) {
        words = koGlossFor(x, koList).words;
        if (words.length) break;
      }
    }
    return { words, end: direct.end };
  }, [koList, clean, an]);
  const koFound = !!koHit && koHit.words.length > 0;
  const showBase = !!an && an.kind !== "그대로" && !!an.removed;
  const shownBase = an ? (an.kind === "부사" ? an.stem : an.base) : "";
  return (
    <section className="word-pick" aria-label={`‘${word}’의 뜻`}>
      <header>
        <strong>‘{word}’</strong>
        <button className="icon" onClick={onClose} aria-label="낱말 뜻 닫기">✕</button>
      </header>
      {showBase && an && (
        <p className="base-form">
          {an.kind === "부사" ? "줄기" : "기본형"} <b>{shownBase}</b>
          {an.removed && <span className="muted"> · 뗀 {an.kind === "체언" ? "조사" : "어미"} ‘-{an.removed}’</span>}
          {!an.sure && <span className="muted"> (어림)</span>}
          {" "}<a className="small" href={`https://stdict.korean.go.kr/search/searchResult.do?searchKeyword=${encodeURIComponent(shownBase)}`} target="_blank" rel="noreferrer">사전</a>
        </p>
      )}
      {koHit && koHit.end && an?.kind !== "체언" && (
        <p className="muted small">말끝 <b>{koHit.end.h}</b>: {koHit.end.m}</p>
      )}
      {koHit && koFound && (
        <div className="ko-part">
          {koHit.words.map((g) => <KoGlossCard key={g.h + (g.hj ?? "")} g={g} />)}
          <p className="muted small">개역한글의 옛말·한자어를 이 앱에서 우리말로 풀어 정리한 것입니다. 같은 꼴이 다른 뜻으로 쓰일 수 있으니 문맥과 사전으로 확인하세요.</p>
        </div>
      )}
      {!kw ? <p className="muted small">찾는 중…</p> : verse.w.length === 0 ? (
        <p className="muted small">이 절은 원어 자료가 연결되지 않아 낱말 뜻을 찾을 수 없습니다.</p>
      ) : (
        <>
          {ents.map((e) => (
            <p key={e.id} className="small">
              <span className={`badge ${e.kind}`}>{e.kind === "place" ? "지명" : e.kind === "person" ? "인물" : "고유명사"}</span> <b>{e.ko}</b> — {e.brief ?? "인물·지명 자료가 있습니다."} <button className="link" onClick={onBg}>배경 탭에서 보기</button>
            </p>
          ))}
          {!chosen && hits.length > 0 && (
            <p className="muted small">이 절의 원어 낱말 가운데 우리말 뜻이 ‘{showBase ? shownBase : word}’와 겹치는 것입니다(자동 짝짓기라 틀릴 수 있습니다).</p>
          )}
          {!chosen && hits.length === 0 && !ents.length && !koFound && (
            <p className="muted small">‘{word}’에 맞는 원어 낱말을 자동으로 찾지 못했습니다. 조사·어미가 많이 붙은 말이면 그럴 수 있습니다. 아래에서 이 절의 원어 낱말을 골라 보세요.</p>
          )}
          {shown.map(({ w, k }) => <KeywordCard key={k.id} w={w} k={k} />)}
          <details className="pick-all" open={!hits.length && !ents.length && !koFound}>
            <summary className="small">이 절의 원어 낱말 모두 보기 ({items.length})</summary>
            <div className="chips">
              {items.map(({ k }) => (
                <button key={k.id} className={`chip ${chosen === k.id ? "on" : ""}`} onClick={() => setChosen(chosen === k.id ? null : k.id)}>{k.ko}</button>
              ))}
            </div>
            <button className="link small" onClick={onMore}>원어 탭에서 단어별로 자세히 보기</button>
          </details>
        </>
      )}
    </section>
  );
}

/** 이 절 원어 낱말들의 우리말 풀이(핵심·간추린·짧은 풀이) */
function useVerseKeywords(verse: Verse) {
  const [kw, setKw] = useState<Record<string, Keyword> | null>(null);
  useEffect(() => {
    let live = true;
    setKw(null);
    loadKeywordsFor(verse.w.map((w) => w[3])).then((m) => live && setKw(m)).catch(() => live && setKw({}));
    return () => { live = false; };
  }, [verse]);
  return kw;
}

function Words({ book, ch, verse }: { book: Book; ch: Chapter; verse: Verse }) {
  const [open, setOpen] = useState<number | null>(null);
  const kw = useVerseKeywords(verse);
  if (verse.j) return <p className="empty">이 절은 개역한글에서 {verse.j}절과 합쳐 번역되었습니다. {verse.j}절의 원어 자료를 보세요.</p>;
  if (!verse.w.length) return <p className="empty">이 절은 원문과 절 구분이 달라 원어 자료를 연결하지 못했습니다.</p>;
  const heb = ch.b <= 39;
  return (
    <div>
      <KeywordCards verse={verse} />
      <h3 className="section-title">원문 단어</h3>
      <p className="muted small">원문 단어를 순서대로 보여 줍니다. 초록 기울임 글자는 불가타(라틴어)에서 그 단어에 대응하는 말입니다. 한글 발음은 규칙으로 바꾼 참고용 표기입니다(헬라어는 에라스무스식, 라틴어는 고전식, 히브리어는 STEPBible 음역 기준). 단어 옆 굵은 글자는 우리말 뜻이고, 단어를 누르면 원어·라틴어 사전 뜻이 나옵니다. {heb ? "히브리어는 오른쪽에서 왼쪽으로 읽습니다." : ""}</p>
      <ul className="words">
        {verse.w.map((w, i) => {
          const lx = ch.lex[w[3]];
          const k = kw?.[w[3].slice(0, 5)];
          return (
            <li key={i} className={open === i ? "open" : ""}>
              <button onClick={() => setOpen(open === i ? null : i)}>
                <span className="w-orig" dir={heb ? "rtl" : "ltr"} lang={heb ? "he" : "grc"}>{w[0]}</span>
                <span className="w-tr">{w[1]}<span className="w-ko" lang="ko">{origKo(w[0], w[1], heb)}</span></span>
                <span className="w-en">{k && <b className="w-mean" lang="ko">{k.ko}</b>}<span lang="en">{w[2]}</span></span>
                {w[7] && <span className="w-la"><i lang="la">{w[7]}</i> <span className="w-ko" lang="ko">{latinKo(w[7])}</span></span>}
                {w[6] && <span className={`badge ms ${w[6]}`} title={w[6] === "TR" ? "공인 본문(TR)에만 있는 단어" : "비평 본문(NA)에만 있는 단어"}>{w[6] === "TR" ? "TR만" : "NA만"}</span>}
              </button>
              {open === i && (
                <div className="lex">
                  <dl>
                    {k && (<><dt>우리말 뜻</dt><dd lang="ko"><b>{k.ko}</b>{k.body[0] ? <> — {k.body[0][1]}</> : null}</dd></>)}
                    <dt>형태</dt><dd>{describeMorph(w[4])} <code>{w[4]}</code></dd>
                    {lx && (<><dt>기본형</dt><dd><span dir={heb ? "rtl" : "ltr"} className="w-lemma">{lx.lemma}</span> ({lx.tr} · <span lang="ko">{origKo(lx.lemma, lx.tr, heb)}</span>)</dd></>)}
                    <dt>번호</dt><dd><code>{w[3]}</code> (Strong 확장 번호)</dd>
                    {lx && (<><dt>기본 뜻</dt><dd lang="en">{lx.gloss}</dd></>)}
                    {w[5] && (<><dt>이 자리의 뜻</dt><dd lang="en">{w[5]} <span className="muted small">(STEPBible이 문맥에 따라 고른 세부 뜻)</span></dd></>)}
                    {w[6] && (<><dt>사본</dt><dd>{w[6] === "TR" ? "공인 본문(TR, KJV의 바탕)에만 있고 현대 비평 본문(NA)에는 없는 단어입니다." : "현대 비평 본문(NA)에만 있고 공인 본문(TR)에는 없는 단어입니다."}</dd></>)}
                  </dl>
                  {lx && <p className="pre small" lang="en">{lx.def}</p>}
                  <SourceNote>{SRC.words} · {SRC.lex}</SourceNote>
                  <LatinPart w={w} le={w[8] ? ch.llex?.[w[8]] : undefined} />
                  <WordAi book={book} ch={ch} verse={verse} w={w} lx={lx} le={w[8] ? ch.llex?.[w[8]] : undefined} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const CACHE = "ai_summary_v1:";

function AiSummary({ book, ch, verse, onSettings }: { book: Book; ch: Chapter; verse: Verse; onSettings: () => void }) {
  const sources = useMemo<Source[]>(() => collectSources(book, ch, verse), [book, ch, verse]);
  const cacheKey = `${CACHE}${ch.b}.${ch.c}.${verse.v}`;
  const [text, setText] = useState<string>(() => localStorage.getItem(cacheKey) ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [focus, setFocus] = useState<string | null>(null);
  const hasKey = !!getApiKey();

  useEffect(() => {
    if (focus) document.getElementById(`src-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [focus]);

  async function run() {
    setBusy(true);
    setError("");
    setText("");
    try {
      const t = await summarize(book, ch, verse, sources, setText);
      setText(t);
      localStorage.setItem(cacheKey, t);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  const uncited = !busy && text ? uncitedLines(text) : [];
  return (
    <div>
      <p className="muted small">
        이 탭은 아래 근거 자료 {sources.length}개만 사용해 AI가 우리말로 정리합니다. 해석이나 적용은 하지 않으며, 문장마다 근거 번호가 붙습니다. 번호를 누르면 해당 자료로 이동합니다.
      </p>
      {!hasKey ? (
        <div className="card">
          <p>AI 정리를 쓰려면 본인의 Anthropic API 키가 필요합니다. 나머지 기능은 키 없이 모두 쓸 수 있습니다.</p>
          <button className="primary" onClick={onSettings}>설정 열기</button>
        </div>
      ) : (
        <button className="primary" onClick={run} disabled={busy}>
          {busy ? "정리하는 중…" : text ? "다시 정리하기" : "근거 자료로 정리하기"}
        </button>
      )}
      {error && <p className="error">{error}</p>}
      {text && <Markdown text={text} onCite={setFocus} />}
      {uncited.length > 0 && (
        <div className="warn">
          근거 번호가 없는 문장이 {uncited.length}개 있습니다. 이 문장들은 자료로 확인되지 않았으니 참고하지 마세요.
          <ul>{uncited.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </div>
      )}
      <h3 className="section-title">근거 자료</h3>
      <ol className="src-list">
        {sources.map((s) => (
          <li key={s.id} id={`src-${s.id}`} className={focus === s.id ? "focus" : ""}>
            <details open={focus === s.id}>
              <summary><b>{s.id.slice(1)}</b> {s.title}</summary>
              <p className="pre small">{s.text}</p>
            </details>
            <SourceNote>{s.origin}</SourceNote>
          </li>
        ))}
      </ol>
    </div>
  );
}
