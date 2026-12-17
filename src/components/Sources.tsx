export const SRC = {
  krv: "개역한글(1961), 대한성서공회",
  tipnr: "STEPBible TIPNR — Tyndale House, CC BY 4.0",
  easton: "Easton's Bible Dictionary (1897), 퍼블릭 도메인",
  lex: "STEPBible TBESH/TBESG 사전 — Tyndale House, CC BY 4.0",
  words: "STEPBible TAHOT/TAGNT 원문 태깅 — Tyndale House, CC BY 4.0",
  openbible: "OpenBible.info 교차참조, CC BY",
  kjv: "King James Version (1611/1769), 퍼블릭 도메인",
  vulgate: "클레멘스 불가타(Vulgata Clementina, 1592), 퍼블릭 도메인",
  orig: "히브리어: 레닌그라드 사본(WLC 계열) · 헬라어: 공인 본문(TR) — STEPBible TAHOT/TAGNT, CC BY 4.0",
  tvtms: "절 번호 대조: STEPBible TVTMS — Tyndale House, CC BY 4.0",
  henry: "Matthew Henry, Commentary on the Whole Bible (1706–1721), 퍼블릭 도메인 (lyteword 마크다운판, CC0)",
  tsk: "Treasury of Scripture Knowledge (R. A. Torrey, 1897), 퍼블릭 도메인",
};

export function SourceNote({ children }: { children: React.ReactNode }) {
  return <p className="source">출처: {children}</p>;
}
