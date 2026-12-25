import { useEffect, useMemo, useState } from "react";
import type { Book, Chapter, Commentary, CommentaryKo, Verse } from "../types";
import mhkoNames from "../mhko_names.json";
import { loadCommentary, loadCommentaryKo } from "../data";
import { describeError, getApiKey, summarizeHenry, uncitedLines } from "../ai";
import Markdown from "./Markdown";
import { SourceNote, SRC } from "./Sources";

/** 주석 문단 안의 *기울임* 표시만 살려서 보여 준다 */
function Prose({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*)/g);
  return <>{parts.map((p, i) => (p.length > 2 && p.startsWith("*") && p.endsWith("*") ? <em key={i}>{p.slice(1, -1)}</em> : p))}</>;
}

/** 우리말이 있으면 우리말을 먼저 보이고, 영어 원문은 눌러서 펼친다 */
function Par({ en, ko, n, id, hit }: { en: string; ko?: string; n?: number; id?: string; hit?: boolean }) {
  const cls = `mh-par${hit ? " hit" : ""}`;
  const num = n ? <span className="pnum">¶{n}</span> : null;
  if (!ko) return <p id={id} className={cls} lang="en">{num}<Prose text={en} /></p>;
  return (
    <div id={id} className={cls}>
      <p>{num}{ko}</p>
      <details className="mh-en"><summary>영어 원문</summary><p lang="en"><Prose text={en} /></p></details>
    </div>
  );
}

/** 문단이 이 절을 직접 언급하는지: "v. 16", "ver. 14-16", "vv. 3, 4", "Jn 3:16" 같은 표기 */
export function mentions(par: string, c: number, vs: number[]): boolean {
  const hit = (a: number, b: number) => vs.some((v) => v >= a && v <= b);
  for (const m of par.matchAll(/\b(?:v|ver|vv|verse|verses)\.?\s+(\d+)((?:\s*[-–,]\s*\d+)*)/gi)) {
    const nums = [m[1], ...(m[2].match(/\d+/g) ?? [])].map(Number);
    if (/[-–]/.test(m[2]) && nums.length === 2 ? hit(nums[0], nums[1]) : nums.some((n) => hit(n, n))) return true;
  }
  for (const m of par.matchAll(/\b[A-Z][a-z]{0,3}\s+(\d+):(\d+)(?:\s*[-–]\s*(\d+))?((?:,\s*\d+)*)/g)) {
    if (Number(m[1]) !== c) continue;
    const a = Number(m[2]), b = m[3] ? Number(m[3]) : a;
    const extra = (m[4].match(/\d+/g) ?? []).map(Number);
    if (hit(a, b) || extra.some((n) => hit(n, n))) return true;
  }
  return false;
}

const CACHE = "henry_ko_v1:";

export default function CommentaryTab({ book, ch, verse, onSettings }: { book: Book; ch: Chapter; verse: Verse; onSettings: () => void }) {
  const [mh, setMh] = useState<Commentary | null>(null);
  const [ko, setKo] = useState<CommentaryKo | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    setMh(null);
    setErr("");
    Promise.all([loadCommentary(ch.b, ch.c), loadCommentaryKo(ch.b, ch.c)])
      .then(([d, k]) => { if (alive) { setKo(k); setMh(d); } }).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [ch.b, ch.c]);

  // 주석은 KJV 절 번호를 따른다
  const kv = verse.p.en.filter(([c]) => c === ch.c).map(([, v]) => v);
  const vs = kv.length ? kv : [verse.v];
  const unit = mh?.units.find((u) => vs.some((v) => v >= u.v[0] && v <= u.v[1]));
  const paras = useMemo(() => (unit ? unit.t.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean) : []), [unit]);
  const direct = paras.map((p, i) => [p, i] as const).filter(([p]) => mentions(p, ch.c, vs));

  if (err) return <p className="error">{err}</p>;
  if (!mh) return <p className="muted">주석을 불러오는 중…</p>;
  if (!unit) return <p className="empty">이 절에 해당하는 주석 단락을 찾지 못했습니다.</p>;
  const kunit = ko?.units[mh.units.indexOf(unit)];
  const heading = kunit?.h ?? unit.h;
  const range = unit.v[0] === unit.v[1] ? `${unit.v[0]}절` : `${unit.v[0]}–${unit.v[1]}절`;
  return (
    <div className="henry">
      <div className="card notice">
        <strong>매튜 헨리 성경 주석</strong>
        <p className="small">
          영국 청교도 목회자 매튜 헨리(1662–1714)의 해설입니다. 한 사람의 신학 전통(개혁주의 개신교)에서 나온 견해이며,
          이 앱이 내린 해석이 아닙니다. 다른 주석과 함께 비교해 보시기를 권합니다. 절 번호는 KJV를 따릅니다.
        </p>
        {ch.b >= 45 && <p className="small">
          헨리는 사도행전까지 쓰고 세상을 떠났습니다. 로마서부터 요한계시록까지는 동료 목회자들이 그가 남긴 자료를 바탕으로 이어 쓴 것입니다.
          이 책의 해설에서 "헨리"는 이 주석을 가리키며, 헨리 자신의 말이 아닐 수 있습니다.
        </p>}
        {kunit
          ? <p className="small"><b>우리말은 Claude(AI)가 헨리의 글을 간추려 옮긴 것입니다.</b> 전문 번역이 아니며 사람이 감수하지 않았습니다. 문단마다 "영어 원문"을 눌러 견주어 볼 수 있습니다.</p>
          : <p className="small"><b>이 장의 우리말 해설은 아직 없습니다.</b> 아래는 영어 원문입니다. 지금 우리말로 볼 수 있는 책: {mhkoNames.join(", ")}.</p>}
      </div>

      {!kunit && <HenryKorean key={`${ch.b}.${ch.c}.${verse.v}`} book={book} ch={ch} verse={verse}
        heading={unit.h ?? `${ch.c}장 ${range}`} paras={[...direct.map(([p, i]) => ({ i, p })), ...paras.map((p, i) => ({ i, p })).filter(({ i }) => !direct.some(([, j]) => j === i))]}
        onSettings={onSettings} />}

      <h3 className="section-title">{heading ?? "주석"} <span className="muted small">({ch.c}장 {range} 해설)</span></h3>
      {direct.length > 0 ? (
        <>
          <p className="muted small">이 단락 가운데 {ch.c}:{vs.join(", ")}절을 직접 언급한 문단 {direct.length}개입니다.</p>
          {direct.map(([p, i]) => <Par key={i} en={p} ko={kunit?.p[i]} n={i + 1} hit />)}
        </>
      ) : (
        <p className="muted small">헨리는 이 절을 {range} 단락 안에서 함께 다룹니다. 아래 단락 전체를 참고하세요.</p>
      )}
      <details open={direct.length === 0}>
        <summary>단락 전체 보기 (문단 {paras.length}개)</summary>
        {paras.map((p, i) => <Par key={i} id={`mh-p${i + 1}`} en={p} ko={kunit?.p[i]} n={i + 1} hit={direct.some(([, j]) => j === i)} />)}
      </details>
      {mh.intro && (
        <details>
          <summary>{ch.c}장 머리말</summary>
          <Par en={mh.intro} ko={ko?.intro} />
        </details>
      )}
      <SourceNote>{SRC.henry}{kunit && <> · {SRC.henryKo}</>}</SourceNote>
    </div>
  );
}

function HenryKorean({ book, ch, verse, heading, paras, onSettings }: {
  book: Book; ch: Chapter; verse: Verse; heading: string; paras: { i: number; p: string }[]; onSettings: () => void;
}) {
  const cacheKey = `${CACHE}${ch.b}.${ch.c}.${verse.v}`;
  const [text, setText] = useState(() => localStorage.getItem(cacheKey) ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 너무 긴 단락은 앞에서부터 약 14,000자까지만 보낸다
  const sent: { id: string; text: string }[] = [];
  let total = 0;
  for (const { i, p } of paras) {
    if (total + p.length > 14000 && sent.length) continue;
    sent.push({ id: `H${i + 1}`, text: p });
    total += p.length;
  }
  async function run() {
    setBusy(true); setError(""); setText("");
    try {
      const t = await summarizeHenry(book, ch, verse, sent, heading, setText);
      setText(t);
      localStorage.setItem(cacheKey, t);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  }
  const jump = (id: string) => {
    const el = document.getElementById(`mh-p${id.slice(1)}`);
    el?.closest("details")?.setAttribute("open", "");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const uncited = !busy && text ? uncitedLines(text) : [];
  return (
    <section className="card">
      <strong>우리말 해설 요약 (AI)</strong>
      <p className="muted small">헨리의 주석 문단 {sent.length}개를 AI가 우리말로 옮겨 요약합니다. 새로운 해석은 더하지 않고, 문장마다 근거 문단 번호(¶)를 붙입니다.</p>
      {!getApiKey() ? (
        <button onClick={onSettings}>설정에서 API 키 입력</button>
      ) : (
        <button className="primary" onClick={run} disabled={busy}>{busy ? "옮기는 중…" : text ? "다시 요약하기" : "우리말로 요약하기"}</button>
      )}
      {error && <p className="error">{error}</p>}
      {text && <Markdown text={text} onCite={jump} />}
      {uncited.length > 0 && (
        <div className="warn">근거 문단 번호가 없는 문장이 {uncited.length}개 있습니다. 주석에서 확인되지 않은 내용일 수 있으니 참고하지 마세요.
          <ul>{uncited.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
