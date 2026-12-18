import type { Book, Chapter, Verse } from "../types";
import { SourceNote, SRC } from "./Sources";
import { greekKo, hebrewKo, latinKo } from "../hangul";

export type VersionKey = "en" | "o" | "la";
export const VERSIONS: [VersionKey, string][] = [["en", "영어 KJV"], ["o", "원문"], ["la", "라틴어"]];

const isGreek = (b: number) => b >= 40;

/** 번역마다 절 번호가 다르면 그 번호를 보여 준다 (예: 라틴어 시편 22:1) */
function numLabel(c: number, v: number, ch: Chapter, verse: Verse, many: boolean) {
  if (v === 0) return <span className="pnum">표제</span>;
  if (!many && c === ch.c && v === verse.v) return null;
  return <span className="pnum">{c !== ch.c ? `${c}:${v}` : v}</span>;
}

export function ParallelLines({ ch, verse, show }: { ch: Chapter; verse: Verse; show: Record<VersionKey, boolean> }) {
  const p = verse.p;
  if (verse.j) return null;
  const greek = isGreek(ch.b);
  return (
    <div className="par-lines">
      {show.en && p.en.length > 0 && (
        <p className="par en" lang="en"><span className="ptag">KJV</span>
          {p.en.map(([c, v, t]) => <span key={`${c}.${v}`}>{numLabel(c, v, ch, verse, p.en.length > 1)}{t} </span>)}
        </p>
      )}
      {show.o && p.o.length > 0 && (
        <p className={`par orig ${greek ? "grc" : "heb"}`} dir={greek ? "ltr" : "rtl"} lang={greek ? "grc" : "he"}>
          <span className="ptag" dir="ltr">{greek ? "헬라어" : "히브리어"}</span>
          {p.o.map(([c, v, t]) => <span key={`${c}.${v}`}>{numLabel(c, v, ch, verse, p.o.length > 1)}{t} </span>)}
        </p>
      )}
      {show.la && p.la.length > 0 && (
        <p className="par la" lang="la"><span className="ptag">라틴어</span>
          {p.la.map(([c, v, t, f]) => (
            <span key={`${c}.${v}`} className={f === "라틴어에만" ? "la-only" : ""}>
              <span className="pnum">{c !== ch.c ? `${c}:${v}` : v}</span>{t}{" "}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/** 구절 상세의 '대조' 탭 */
export function ParallelTab({ book, ch, verse }: { book: Book; ch: Chapter; verse: Verse }) {
  const p = verse.p;
  const greek = isGreek(ch.b);
  const laShared = p.la.some((x) => x[3] === "공유");
  const laOnly = p.la.some((x) => x[3] === "라틴어에만");
  const laNumDiff = p.la.some(([c, v]) => c !== ch.c || v !== verse.v);
  return (
    <div className="par-tab">
      <section className="par-block">
        <h4>개역한글 <span className="muted small">{book.ko} {ch.c}:{verse.v}</span></h4>
        <p>{verse.t}</p>
      </section>
      <section className="par-block">
        <h4>영어 KJV {p.en.length > 1 || (p.en[0] && p.en[0][1] !== verse.v) ? <span className="muted small">KJV {p.en.map(([c, v]) => `${c}:${v}`).join(", ")}</span> : null}</h4>
        {p.en.map(([c, v, t]) => <p key={`${c}.${v}`} lang="en">{p.en.length > 1 && <span className="pnum">{v}</span>}{t}</p>)}
        {p.part && <p className="note">개역한글은 KJV의 이 절을 두 절로 나누었습니다. KJV 절 전체를 함께 보여 줍니다.</p>}
      </section>
      <section className="par-block">
        <h4>{greek ? "헬라어 원문" : "히브리어 원문"}</h4>
        {p.o.length ? p.o.map(([c, v, t]) => (
          <p key={`${c}.${v}`} className={`orig-text ${greek ? "grc" : "heb"}`} dir={greek ? "ltr" : "rtl"} lang={greek ? "grc" : "he"}>
            {p.o.length > 1 && <span className="pnum">{v === 0 ? "표제" : v}</span>}{t}
          </p>
        )) : <p className="empty">이 절은 원문 자료와 절 구분이 달라 원문을 연결하지 못했습니다.</p>}
        {p.o.length > 0 && (
          <p className="ko-read"><span className="ptag">한글 발음</span>
            {greek ? p.o.map(([, , t]) => greekKo(t)).join(" ") : hebrewKo(verse.w.map((w) => w[1]).join(" "))}
          </p>
        )}
        <p className="muted small">
          {greek
            ? "KJV 번역의 바탕인 공인 본문(TR)의 단어 순서입니다. 현대 비평 본문(NA)과 다른 단어는 ‘원어’ 탭에 표시됩니다."
            : "히브리어 마소라 본문(레닌그라드 사본)입니다. 오른쪽에서 왼쪽으로 읽습니다. 단어별 뜻은 ‘원어’ 탭에 있습니다."}
        </p>
      </section>
      <section className="par-block">
        <h4>라틴어 불가타 {laNumDiff && <span className="muted small">불가타 {p.la.filter((x) => x[3] !== "라틴어에만").map(([c, v]) => `${c}:${v}`).join(", ")}</span>}</h4>
        {p.la.length ? p.la.map(([c, v, t, f]) => (
          <p key={`${c}.${v}`} lang="la" className={f === "라틴어에만" ? "la-only" : ""}>
            <span className="pnum">{c}:{v}</span>{t}
            <span className="ko-read">{latinKo(t)}</span>
          </p>
        )) : <p className="empty">불가타에는 이 절에 해당하는 본문이 없습니다.</p>}
        {laNumDiff && <p className="note">불가타는 절 번호(특히 시편 장 번호)가 다릅니다. 내용이 같은 절끼리 짝지었습니다.</p>}
        {laShared && <p className="note">불가타는 절을 나눈 자리가 달라, 이 라틴어 절에는 앞뒤 절의 내용이 함께 들어 있습니다.</p>}
        <p className="muted small">한글 발음은 규칙으로 자동 변환한 참고용 표기입니다. 헬라어는 에라스무스식, 라틴어는 고전식(c=ㅋ, v=ㅂ, ae=아이), 히브리어는 STEPBible 음역을 따릅니다. 교회 라틴어(이탈리아식)나 현대 이스라엘 발음과는 다를 수 있습니다.</p>
        {laOnly && <p className="note">흐리게 표시된 부분은 라틴어 성경에만 있는 본문입니다(시편 표제, 다니엘·에스더의 추가 본문 등).</p>}
      </section>
      <SourceNote>{SRC.krv} · {SRC.kjv} · {SRC.orig} · {SRC.vulgate} · {SRC.tvtms}</SourceNote>
    </div>
  );
}
