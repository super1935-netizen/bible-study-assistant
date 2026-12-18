import type { KoGloss } from "../data";

/** 개역한글 옛말·한자어 풀이 카드 */
export function KoGlossCard({ g, end = false }: { g: KoGloss; end?: boolean }) {
  const word = g.h.replace(/^-/, "");
  return (
    <div className={`ko-gloss ${end ? "end" : ""}`}>
      <p>
        <span className={`badge ko-${g.k === "한자어" ? "hanja" : g.k === "어미" ? "end" : "old"}`}>{end ? "말끝" : g.k}</span>{" "}
        <b>{g.h}</b>{g.hj && <span className="ko-hj" lang="zh"> {g.hj}</span>}
        <span className="muted small"> · 개역한글 {g.n.toLocaleString()}회</span>
      </p>
      <p>{g.m}</p>
      {g.k !== "어미" && (
        <p className="small">
          <a href={`https://stdict.korean.go.kr/search/searchResult.do?searchKeyword=${encodeURIComponent(word.split(" ")[0])}`} target="_blank" rel="noreferrer">표준국어대사전에서 확인하기</a>
        </p>
      )}
    </div>
  );
}
