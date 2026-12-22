import { answerText, refOf, type Question } from "./quiz";

export default function Sheet({ qs, onExit }: { qs: Question[]; onExit: () => void }) {
  return (
    <main className="sheet">
      <div className="controls no-print"><button onClick={onExit}>첫 화면으로</button><button className="main" onClick={() => print()}>인쇄하기</button></div>
      <section>
        <h1>히브리서 골든벨 문제</h1>
        <p>이름: ____________________</p>
        <ol>{qs.map((q) => (
          <li key={q.id}>{q.lec?.speaker && `[${q.lec.speaker} 강의] `}{q.q} {q.k === "OX" && "(O, X)"}
            {q.k === "객" && <span className="opts">{q.ch.map((c, i) => `${i + 1}) ${c}`).join("   ")}</span>}
            <span className="line">답: </span></li>
        ))}</ol>
      </section>
      <section className="answers">
        <h1>정답</h1>
        <ol>{qs.map((q) => <li key={q.id}><b>{answerText(q)}</b> ({refOf(q)}){q.n && ` ${q.n}`}{q.lec?.speaker && ` · ${q.lec.speaker} 강의`}</li>)}</ol>
        <p>본문: 개역한글</p>
      </section>
    </main>
  );
}
