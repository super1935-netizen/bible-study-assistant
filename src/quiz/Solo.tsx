import { useState } from "react";
import { Evidence } from "./Evidence";
import { grade, store, type Question } from "./quiz";

export default function Solo({ qs, onExit }: { qs: Question[]; onExit: () => void }) {
  const [i, setI] = useState(0);
  const [inp, setInp] = useState<string[]>([]);
  const [res, setRes] = useState<boolean[]>([]);
  const q = qs[i];
  const done = res.length > i;
  const mark = (ok: boolean) => {
    const w = store.wrong().filter((x) => x !== q.id);
    store.setWrong(ok ? w : [...w, q.id]);
    setRes([...res.slice(0, i), ok]);
  };
  if (!q) {
    const ok = res.filter(Boolean).length;
    return (
      <main className="solo">
        <h1>{qs.length}문제 가운데 {ok}문제를 맞혔습니다</h1>
        <p>{ok === qs.length ? "골든벨을 울렸습니다!" : "틀린 문제는 첫 화면에서 다시 풀 수 있습니다."}</p>
        <button className="main" onClick={onExit}>첫 화면으로</button>
      </main>
    );
  }
  const next = () => { setI(i + 1); setInp([]); };
  return (
    <main className="solo">
      <header><button onClick={onExit}>그만하기</button><strong>{i + 1} / {qs.length}</strong><span>{q.lec?.speaker && `${q.lec.speaker} 강의 · `}난이도 {q.lv}</span></header>
      <p className="question">{q.q}</p>
      {q.k === "주" ? (
        <form key={q.id} onSubmit={(e) => { e.preventDefault(); if (!done) mark(grade(q, inp)); }}>
          {q.a.map((_, j) => (
            <input key={j} autoFocus={j === 0} value={inp[j] ?? ""} readOnly={done} autoComplete="off"
              aria-label={q.a.length > 1 ? `답 ${j + 1}` : "답"} placeholder={q.a.length > 1 ? `답 ${j + 1}` : "답"}
              onChange={(e) => { const c = q.a.map((_, k) => inp[k] ?? ""); c[j] = e.target.value; setInp(c); }} />
          ))}
          {!done && <button className="main">채점하기</button>}
        </form>
      ) : (
        <div className="picks">
          {(q.k === "OX" ? ["O", "X"] : q.ch).map((c) => (
            <button key={c} disabled={done} aria-pressed={inp[0] === c} onClick={() => { setInp([c]); mark(c === q.a[0][0]); }}>{c}</button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {done && (
          <>
            <h2 className={res[i] ? "right" : "wrong"}>{res[i] ? "맞았습니다" : "틀렸습니다"}</h2>
            <Evidence q={q} />
            <div className="controls">
              {q.k === "주" && !res[i] && <button onClick={() => mark(true)}>맞은 것으로 하기</button>}
              <button className="main" onClick={next}>{i + 1 < qs.length ? "다음 문제" : "결과 보기"}</button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
