// 원어 형태 코드를 한국어 문법 용어로 풀어 쓴다.
// 히브리어: OpenScriptures Hebrew Morphology 코드(STEPBible TAHOT 사용)
// 헬라어: Robinson 형태 코드(STEPBible TAGNT 사용)

const G: Record<string, string> = { m: "남성", f: "여성", b: "양성", c: "통성" };
const N: Record<string, string> = { s: "단수", p: "복수", d: "쌍수" };
const ST: Record<string, string> = { a: "절대형", c: "연계형", d: "한정형" };
const P: Record<string, string> = { "1": "1인칭", "2": "2인칭", "3": "3인칭" };

const HEB_STEM: Record<string, string> = {
  q: "칼", N: "니팔", p: "피엘", P: "푸알", h: "히필", H: "호팔", t: "히트파엘",
  o: "포엘", O: "포알", r: "히트폴렐", m: "포엘", M: "포알", k: "팔렐", K: "풀랄",
  Q: "칼 수동", l: "필펠", L: "폴랄", f: "필펠", D: "닛파엘", j: "파알랄",
  i: "필펠", u: "히트포엘", c: "티프엘", v: "히슈타펠", w: "폴랄", y: "히트팔펠", z: "히트파알",
};
const ARAM_STEM: Record<string, string> = {
  q: "페알", Q: "페일", u: "히트페엘", N: "니팔", p: "파엘", P: "푸알", M: "히트파알",
  a: "아펠", h: "하펠", s: "샤펠", e: "히슈타펠", H: "호팔", i: "이트페엘", t: "히트파알",
  v: "히슈타팔", w: "히트페엘", o: "이스타펠", z: "히트팔렐",
};
const HEB_VTYPE: Record<string, string> = {
  p: "완료", q: "연속 완료", i: "미완료", w: "연속 미완료", h: "청유형", j: "지시형",
  v: "명령형", r: "능동 분사", s: "수동 분사", a: "부정사 절대형", c: "부정사 연계형",
};

function pgn(s: string) {
  return [P[s[0]], G[s[1]], N[s[2]]].filter(Boolean).join(" ");
}
function gns(s: string) {
  return [G[s[0]], N[s[1]], ST[s[2]]].filter(Boolean).join(" ");
}

function hebSeg(seg: string, aramaic: boolean): string {
  const t = seg[0];
  const r = seg.slice(1);
  switch (t) {
    case "N": {
      const kind = { c: "명사", p: "고유명사", g: "민족 명칭", x: "명사" }[r[0]] ?? "명사";
      if (r[0] === "p") return kind;
      return `${kind} ${gns(r.slice(1))}`.trim();
    }
    case "V": {
      const stem = (aramaic ? ARAM_STEM : HEB_STEM)[r[0]] ?? r[0];
      const vt = HEB_VTYPE[r[1]] ?? "";
      const rest = r.slice(2);
      let detail = "";
      if (r[1] === "r" || r[1] === "s") detail = gns(rest);
      else if (r[1] !== "a" && r[1] !== "c") detail = pgn(rest);
      return `동사 ${stem} ${vt} ${detail}`.replace(/\s+/g, " ").trim();
    }
    case "A": {
      const kind = { a: "형용사", c: "기수", g: "민족 형용사", o: "서수", x: "형용사" }[r[0]] ?? "형용사";
      return `${kind} ${gns(r.slice(1))}`.trim();
    }
    case "P": {
      const kind = { d: "지시대명사", f: "의문대명사", i: "의문대명사", p: "인칭대명사", r: "관계대명사", x: "대명사" }[r[0]] ?? "대명사";
      return `${kind} ${pgn(r.slice(1))}`.trim();
    }
    case "R":
      return r[0] === "d" ? "전치사(+관사)" : "전치사";
    case "C":
      return "접속사";
    case "D":
      return "부사";
    case "T":
      return (
        { a: "긍정 불변사", d: "정관사", e: "제시 불변사(보라)", i: "의문 불변사", j: "감탄사",
          m: "불변사", n: "부정어", o: "목적격 표지", r: "관계사" }[r[0]] ?? "불변사"
      );
    case "S":
      if (r[0] === "p") return `대명 접미사 ${pgn(r.slice(1))}`;
      return { d: "방향 접미사", h: "첨가 헤", n: "첨가 눈" }[r[0]] ?? "접미사";
    default:
      return seg;
  }
}

function hebrew(code: string): string {
  const aramaic = code[0] === "A";
  const segs = code.slice(1).split("/").filter(Boolean);
  return segs.map((s) => hebSeg(s, aramaic)).join(" + ");
}

const CASE: Record<string, string> = { N: "주격", G: "속격", D: "여격", A: "대격", V: "호격" };
const GN: Record<string, string> = { M: "남성", F: "여성", N: "중성" };
const NUM: Record<string, string> = { S: "단수", P: "복수" };
const TENSE: Record<string, string> = { P: "현재", I: "미완료", F: "미래", A: "부정과거", R: "현재완료", L: "과거완료" };
const VOICE: Record<string, string> = { A: "능동태", M: "중간태", P: "수동태", E: "중간/수동태", D: "중간태(디포넌트)", O: "수동태(디포넌트)", N: "중간/수동태(디포넌트)", Q: "수동태", X: "" };
const MOOD: Record<string, string> = { I: "직설법", S: "가정법", O: "희구법", M: "명령법", N: "부정사", P: "분사", R: "명령적 분사" };

function cng(s: string) {
  // 예: NSM (격 수 성), 1GS (인칭 격 수)
  if (/^[123]/.test(s)) return [P[s[0]], CASE[s[1]], NUM[s[2]]].filter(Boolean).join(" ");
  return [CASE[s[0]], NUM[s[1]], GN[s[2]]].filter(Boolean).join(" ");
}

function greek(code: string): string {
  const [head, ...rest] = code.split("-");
  const tail = rest.join("-");
  switch (head) {
    case "V": {
      const m = tail.match(/^(\d?)([PIFARL])([AMPEDONQX])([ISOMNPR])(?:-(.+))?$/);
      if (!m) return `동사 ${tail}`;
      const tense = (m[1] === "2" ? "제2 " : "") + TENSE[m[2]];
      const extra = m[5] ? (m[4] === "P" || m[4] === "R" ? cng(m[5]) : [P[m[5][0]], NUM[m[5][1]]].filter(Boolean).join(" ")) : "";
      return `동사 ${tense} ${VOICE[m[3]]} ${MOOD[m[4]]} ${extra}`.replace(/\s+/g, " ").trim();
    }
    case "N":
      return tail.startsWith("PRI") || tail.startsWith("LI") || tail.startsWith("OI") ? "고유명사(불변)" : `명사 ${cng(tail)}`;
    case "A":
      return `형용사 ${cng(tail)}`;
    case "T":
      return `정관사 ${cng(tail)}`;
    case "P":
      return `인칭대명사 ${cng(tail)}`;
    case "R":
      return `관계대명사 ${cng(tail)}`;
    case "D":
      return `지시대명사 ${cng(tail)}`;
    case "I":
      return `의문대명사 ${cng(tail)}`;
    case "X":
      return `부정대명사 ${cng(tail)}`;
    case "F":
      return `재귀대명사 ${cng(tail)}`;
    case "S":
      return `소유대명사 ${cng(tail)}`;
    case "C":
      return `상호대명사 ${cng(tail)}`;
    case "K":
      return `상관대명사 ${cng(tail)}`;
    case "Q":
      return `상관/의문대명사 ${cng(tail)}`;
    case "CONJ":
      return "접속사";
    case "COND":
      return "조건 접속사";
    case "PREP":
      return "전치사";
    case "ADV":
      return "부사";
    case "PRT":
      return tail === "N" ? "부정 불변사" : tail === "I" ? "의문 불변사" : "불변사";
    case "INJ":
      return "감탄사";
    case "HEB":
      return "히브리어 음역어";
    case "ARAM":
      return "아람어 음역어";
    default:
      return code;
  }
}

export function describeMorph(code: string): string {
  if (!code) return "";
  if (/^[HA][A-Za-z]/.test(code)) return hebrew(code);
  return greek(code);
}

const ERA: [RegExp, string][] = [
  [/before the Flood/, "홍수 이전"],
  [/Egypt and Wilderness and Conquest/, "출애굽·광야·가나안 정복 시대"],
  [/Egypt and Wilderness/, "출애굽·광야 시대"],
  [/Patriarchs/, "족장 시대"],
  [/before Israel's Monarchy/, "왕정 이전(사사 시대 무렵)"],
  [/United Monarchy\s*and Divided Monarchy/, "통일 왕국~분열 왕국 시대"],
  [/United Monarchy/, "통일 왕국 시대"],
  [/Divided Monarchy/, "분열 왕국 시대"],
  [/Exile and Return/, "포로기·귀환 시대"],
  [/New Testament/, "신약 시대"],
];

export function eraKo(period?: string): string | null {
  if (!period) return null;
  for (const [re, ko] of ERA) if (re.test(period)) return ko;
  return null;
}
