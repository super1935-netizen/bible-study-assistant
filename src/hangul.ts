/**
 * 헬라어·히브리어·라틴어 낱말의 발음을 한글로 적는다(참고용, 규칙에 따른 자동 변환).
 *
 * - 헬라어: 원문 글자에서 바로 옮긴다. 에라스무스식(η=에, ω=오, υ=위, χ=ㅋ, θ=ㅌ, φ=ㅍ)이며
 *   한국 교회에서 흔히 쓰는 표기(아가페, 피스티스, 로고스, 휘포모네)에 맞춘다.
 * - 히브리어: STEPBible 음역(be.re.Shit, 'E.lo.Him)을 바탕으로 한다. ח=ㅎ, כ(kh)=ㅋ, צ=ㅊ, ש=시/샤.
 * - 라틴어: 고전식(c=ㅋ, v=ㅂ, ae=아이, ti=티)이다. 교회 라틴어(이탈리아식) 발음과는 다를 수 있다.
 *
 * 외래어 표기의 일반 규칙을 따른다: 받침은 ㄴ·ㄹ·ㅁ·ㅇ과 (자음 앞의) ㄱ·ㅂ만 쓰고,
 * 그 밖의 자음은 '으'를 붙여 따로 적는다. 모음 사이와 자음 뒤의 l은 ㄹㄹ로 적는다.
 */

type Tok = { c: string } | { v: string };

const ONSET: Record<string, number> = {
  g: 0, n: 2, d: 3, l: 5, r: 5, m: 6, b: 7, v: 7, s: 9, sh: 9, "": 11, z: 12, j: 12,
  ts: 14, k: 15, kh: 15, q: 15, t: 16, th: 16, p: 17, f: 17, h: 18, ch: 18,
};
// 받침 번호: ㄱ1 ㄴ4 ㄹ8 ㅁ16 ㅂ17 ㅇ21
const CODA: Record<string, number> = { k: 1, n: 4, l: 8, m: 16, p: 17, ng: 21 };
const VOWEL: Record<string, number> = { a: 0, e: 5, i: 20, o: 8, u: 13, y: 16, eu: 18 };
const YV: Record<string, number> = { a: 2, e: 7, i: 20, o: 12, u: 17, y: 16 };
const WV: Record<string, number> = { a: 9, e: 15, i: 16, o: 14, u: 13, y: 16 };

interface Syl { on: number; v: number; co: number }

function compose(s: Syl) {
  return String.fromCharCode(0xac00 + (s.on * 21 + s.v) * 28 + s.co);
}

/** 자음·모음 토큰 → 한글 */
function assemble(toks: Tok[]): string {
  const out: Syl[] = [];
  let i = 0;
  const push = (on: number, v: number) => { out.push({ on, v, co: 0 }); };
  const last = () => out[out.length - 1];
  /** 홀로 남은 자음을 '으' 따위를 붙여 적는다 */
  const lone = (c: string) => {
    if (c === "'" || c === "h") return;
    if (c === "y") { push(11, 20); return; }
    if (c === "w") { push(11, 13); return; }
    if (c === "sh") { push(9, 16); return; }
    if (c === "l") {
      const p = last();
      if (p && p.co === 0) { p.co = 8; return; }
      push(5, 18); return;
    }
    if (c === "ng") { const p = last(); if (p && p.co === 0) p.co = 21; return; }
    push(ONSET[c] ?? 11, 18);
  };
  while (i < toks.length) {
    // 자음 묶음
    let cs: string[] = [];
    while (i < toks.length && "c" in toks[i]) { cs.push((toks[i] as { c: string }).c); i++; }
    const vt = i < toks.length ? (toks[i] as { v: string }).v : null;
    // 알레프·아인(') 앞의 자음은 뒤 모음의 첫소리가 되지 못한다(giv.'o → 기브오)
    const q = cs.lastIndexOf("'");
    if (q > 0 && vt !== null) {
      cs.slice(0, q).filter((c) => c !== "'").forEach((c, k) => {
        const p = last();
        if (k === 0 && p && p.co === 0 && (c === "m" || c === "n" || c === "l")) { p.co = CODA[c]; return; }
        lone(c);
      });
      cs = cs.slice(q);
    }
    // h는 모음 바로 앞(첫소리)에서만 소리 난다. ' (알레프·아인)은 소리 없음
    cs = cs.filter((c, k) => c !== "'" && (c !== "h" || (vt !== null && k === cs.length - 1) || (k === cs.length - 2 && (cs[k + 1] === "y" || cs[k + 1] === "w") && vt !== null)));
    // 겹자음: ll·mm·nn은 받침+첫소리, 나머지는 하나로
    const cc: string[] = [];
    for (const c of cs) {
      if (cc.length && cc[cc.length - 1] === c && !["l", "m", "n"].includes(c)) continue;
      cc.push(c);
    }
    cs = cc;
    if (vt === null) {
      // 낱말 끝
      cs.forEach((c, k) => {
        const p = last();
        const next = cs[k + 1];
        if (k === 0 && p && p.co === 0 && (c === "m" || c === "n" || c === "l" || c === "ng" || (c === "k" && next === "s"))) {
          p.co = c === "n" && (next === "k" || next === "g") ? 21 : CODA[c];
          return;
        }
        if (c === "y" && p && k === 0) { push(11, 20); return; }
        lone(c);
      });
      break;
    }
    i++;
    // 첫소리와 반모음
    let glide = "";
    let onset = "";
    if (cs.length && (cs[cs.length - 1] === "y" || cs[cs.length - 1] === "w")) glide = cs.pop()!;
    if (cs.length) onset = cs.pop()!;
    if (onset === "sh" && !glide) glide = "y";
    // 첫소리 앞에 남은 자음: 첫째는 받침이 될 수 있다
    cs.forEach((c, k) => {
      const p = last();
      const next = k + 1 < cs.length ? cs[k + 1] : onset;
      if (k === 0 && p && p.co === 0) {
        if (c === "n" && (next === "k" || next === "g" || next === "kh" || next === "q")) { p.co = 21; return; }
        if (c === "m" || c === "n" || c === "l" || c === "ng") { p.co = CODA[c]; return; }
        if ((c === "k" || c === "p") && next && next !== "l" && next !== "r") { p.co = CODA[c]; return; }
      }
      lone(c);
    });
    // l 첫소리: 앞 음절에 ㄹ 받침을 더한다(갈릴리, 클레)
    if (onset === "l" && out.length && last().co === 0) last().co = 8;
    // 반모음 y + i, w + u 는 그냥 모음
    let v: number;
    if (glide === "y") v = (onset === "sh" && (vt === "e")) ? 7 : YV[vt] ?? VOWEL[vt];
    else if (glide === "w") v = WV[vt] ?? VOWEL[vt];
    else v = VOWEL[vt] ?? 0;
    if (onset === "sh" && vt === "i") v = 20;
    push(onset ? (ONSET[onset] ?? 11) : 11, v);
  }
  return out.map(compose).join("");
}

// ---------------------------------------------------------------- 헬라어
const GK: Record<string, string> = {
  α: "a", β: "b", γ: "g", δ: "d", ε: "e", ζ: "z", η: "e", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n",
  ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "f", χ: "kh", ψ: "ps", ω: "o",
};

function greekWord(w: string): Tok[] {
  const d = w.normalize("NFD").toLowerCase();
  const rough = /^[αεηιοωυρ]*[\u0300-\u036f]*[αεηιουω]?[\u0300-\u036f]*\u0314/.test(d.replace(/[^\p{L}\u0300-\u036f]/gu, ""));
  const letters: { ch: string; diaer: boolean }[] = [];
  for (const ch of d) {
    if (GK[ch]) letters.push({ ch, diaer: false });
    else if (ch === "\u0308" && letters.length) letters[letters.length - 1].diaer = true;
  }
  const t: Tok[] = [];
  if (rough && letters.length && letters[0].ch !== "ρ") t.push({ c: "h" });
  for (let k = 0; k < letters.length; k++) {
    const { ch, diaer } = letters[k];
    const nx = letters[k + 1];
    const isV = (x?: { ch: string }) => !!x && "αεηιοωυ".includes(x.ch);
    if (ch === "ο" && nx?.ch === "υ" && !nx.diaer) { t.push({ v: "u" }); k++; continue; }
    if (ch === "α" && nx?.ch === "υ" && !nx.diaer) { t.push({ v: "a" }, { v: "u" }); k++; continue; }
    // ευ·ηυ는 한국 교회 관용 표기대로 '유'(εὐαγγέλιον 유앙겔리온, πνεῦμα 프뉴마)
    if ((ch === "ε" || ch === "η") && nx?.ch === "υ" && !nx.diaer) { t.push({ c: "y" }, { v: "u" }); k++; continue; }
    if (ch === "υ" && nx?.ch === "ι") { t.push({ v: "y" }); k++; continue; }
    if (ch === "υ") { t.push({ v: k > 0 && isV(letters[k - 1]) && (diaer || letters[k - 1].ch === "υ") ? "u" : "y" }); continue; }
    if (ch === "γ" && nx && "γκχξ".includes(nx.ch)) { t.push({ c: "ng" }); continue; }
    const r = GK[ch];
    if ("aeiouy".includes(r)) { t.push({ v: r }); continue; }
    if (r === "x") { t.push({ c: "k" }, { c: "s" }); continue; }
    if (r === "ps") { t.push({ c: "p" }, { c: "s" }); continue; }
    t.push({ c: r });
  }
  return t;
}

// ---------------------------------------------------------------- 라틴어
function latinWord(w: string): Tok[] {
  const s = w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/[^a-z]/g, "");
  const t: Tok[] = [];
  const V = "aeiouy";
  for (let k = 0; k < s.length; k++) {
    const ch = s[k], nx = s[k + 1] ?? "", pv = s[k - 1] ?? "";
    // ae·oe는 '아이·오이'. 다만 Israel·Michael처럼 낱말 끝 -ael/-oel은 따로 읽는다
    if ((ch === "a" || ch === "o") && nx === "e" && !(s[k + 2] === "l" && k + 3 === s.length)) { t.push({ v: ch }, { v: "i" }); k++; continue; }
    if (ch === "a" && nx === "u") { t.push({ v: "a" }, { v: "u" }); k++; continue; }
    if (ch === "q" && nx === "u") { t.push({ c: "k" }, { v: "u" }); k++; continue; }
    if ((ch === "c" || ch === "p" || ch === "t" || ch === "r") && nx === "h") { t.push({ c: ch === "c" ? "k" : ch === "p" ? "f" : ch === "t" ? "t" : "r" }); k++; continue; }
    // 자음 i: 낱말 첫머리나 모음 사이(eius 에유스). qu·gu의 u 뒤는 모음으로 읽는다(quia 쿠이아)
    const afterQu = pv === "u" && (s[k - 2] === "q" || s[k - 2] === "g");
    if (ch === "j" || (ch === "i" && V.includes(nx) && (k === 0 || (V.includes(pv) && !afterQu)))) { t.push({ c: "y" }); continue; }
    if (ch === "u" && V.includes(nx) && k === 0) { t.push({ c: "w" }); continue; } // 첫머리 u+모음은 v(=ㅂ)로 쓰이는 일이 많다
    if (ch === "v") { t.push({ c: "v" }); continue; }
    if (V.includes(ch)) { t.push({ v: ch === "y" ? "i" : ch }); continue; }
    if (ch === "x") { t.push({ c: "k" }, { c: "s" }); continue; }
    if (ch === "c" || ch === "k") { t.push({ c: "k" }); continue; }
    t.push({ c: ch });
  }
  // 첫머리 u+모음(uenio)은 v로
  if (t.length && "c" in t[0] && t[0].c === "w") t[0] = { c: "v" };
  return t;
}

// ---------------------------------------------------------------- 히브리어 (STEPBible 음역)
function hebrewTranslit(w: string): Tok[] {
  const s = w.toLowerCase().replace(/[^a-z'.\-ʼʾʿ]/g, "").replace(/[ʼʾʿ]/g, "'");
  const t: Tok[] = [];
  for (let k = 0; k < s.length; k++) {
    const two = s.slice(k, k + 2);
    if (["sh", "ch", "kh", "ts", "tz", "ph", "th"].includes(two)) {
      t.push({ c: two === "tz" ? "ts" : two === "ph" ? "f" : two === "th" ? "t" : two }); k++; continue;
    }
    const ch = s[k];
    if (ch === "." || ch === "-") continue;
    if ("aeiou".includes(ch)) { t.push({ v: ch }); continue; }
    if (ch === "'") { t.push({ c: "'" }); continue; }
    if (ch === "y") { t.push({ c: "y" }); continue; }
    if (ch === "w") { t.push({ c: "w" }); continue; }
    if (ch === "c") { t.push({ c: "k" }); continue; }
    t.push({ c: ch });
  }
  return t;
}

const words = (s: string) => s.split(/[\s\u05be\-–—·]+/).filter(Boolean);

/** 헬라어 원문 낱말 → 한글 */
export function greekKo(s: string): string {
  return words(s).map((w) => assemble(greekWord(w))).filter(Boolean).join(" ");
}
/** STEPBible 히브리어 음역 → 한글 */
export function hebrewKo(tr: string): string {
  return tr.split(/[\s]+/).filter(Boolean).map((w) => assemble(hebrewTranslit(w))).filter(Boolean).join(" ");
}
/** 라틴어 → 한글(고전식) */
export function latinKo(s: string): string {
  return words(s).map((w) => assemble(latinWord(w))).filter(Boolean).join(" ");
}
/** 원어 낱말 하나의 한글 발음: 헬라어는 원문에서, 히브리어는 음역에서 */
export function origKo(orig: string, translit: string, hebrew: boolean): string {
  return hebrew ? hebrewKo(translit) : greekKo(orig);
}
