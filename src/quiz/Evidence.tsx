import { answerText, refOf, type Question } from "./quiz";

/** 정답과 근거 구절, 강의 출처 */
export function Evidence({ q }: { q: Question }) {
  return (
    <div className="evidence">
      <p className="answer">{answerText(q)}</p>
      {q.n && <p>{q.n}</p>}
      <p className="verse"><b>{refOf(q)}</b> {q.t}</p>
      {q.lec && (
        <p className="verse">{[q.lec.speaker, q.lec.title, q.lec.time].filter(Boolean).join(" · ") || "강의"}{q.lec.quote && `: “${q.lec.quote}”`}{!q.mine && " (음성을 자동으로 옮긴 글)"} {q.lec.url && <a href={q.lec.url} target="_blank" rel="noreferrer">강의 보기</a>}</p>
      )}
      <a href={`./index.html#/${q.b}/${q.c}/${q.v}`} target="_blank" rel="noreferrer">성경도우미에서 해설 보기</a>
    </div>
  );
}
