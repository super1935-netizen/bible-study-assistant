import type { Book, Chapter, LatinEntry, LexEntry, Verse, Word } from "./types";

export const MODEL = "claude-opus-5-5";
const KEY_STORE = "anthropic_api_key";

export const getApiKey = () => localStorage.getItem(KEY_STORE) ?? "";
export const setApiKey = (k: string) =>
  k ? localStorage.setItem(KEY_STORE, k.trim()) : localStorage.removeItem(KEY_STORE);

export interface Source { id: string; title: string; origin: string; text: string }

/** 선택한 절에 대해 앱이 가진 근거 자료만 모아 번호를 붙인다 */
export function collectSources(book: Book, ch: Chapter, verse: Verse): Source[] {
  const out: Source[] = [];
  const add = (title: string, origin: string, text: string) =>
    out.push({ id: `S${out.length + 1}`, title, origin, text });

  if (book.easton) add(`${book.ko} 개관 (Easton "${book.easton.title}")`, "Easton's Bible Dictionary (1897)", book.easton.text.slice(0, 3000));
  for (const id of verse.e) {
    const e = ch.ents[id];
    if (!e) continue;
    const kind = e.kind === "place" ? "지명" : e.kind === "person" ? "인물" : "고유명사";
    add(`${kind}: ${e.ko ? `${e.ko} (${e.name})` : e.name}`, "STEPBible TIPNR (Tyndale House, CC BY 4.0)",
      [e.period, e.brief, e.summary].filter(Boolean).join("\n"));
    if (e.easton) add(`${kind}: ${e.ko ? `${e.ko} (${e.name})` : e.name} (사전 항목)`, "Easton's Bible Dictionary (1897)", e.easton);
  }
  const seen = new Set<string>();
  for (const w of verse.w) {
    const lx = ch.lex[w[3]];
    if (!lx || seen.has(w[3]) || ["H9001", "H9002", "H9003", "H9009"].includes(w[3])) continue;
    seen.add(w[3]);
    add(`원어 ${lx.lemma} (${lx.tr}, ${w[3]})`, "STEPBible TBESH/TBESG 사전 (CC BY 4.0)",
      `본문 형태: ${w[0]} / 직역: ${w[2]} / 형태 코드: ${w[4]}\n기본 뜻: ${lx.gloss}\n${lx.def.slice(0, 500)}`);
  }
  if (verse.x.length) {
    add("함께 볼 구절 목록", "OpenBible.info 교차참조(CC BY) + Treasury of Scripture Knowledge(1897)",
      verse.x.map(([k, votes, tsk]) => `${ch.refs[k].l}: ${ch.refs[k].t} (${tsk ? "TSK 수록" : ""}${tsk && votes ? ", " : ""}${votes ? `OpenBible 추천 ${votes}표` : ""})`).join("\n"));
  }
  return out;
}

const SYSTEM = `당신은 성경 공부 자료를 정리하는 도우미입니다. 사용자가 고른 성경 구절에 대해, 함께 제공된 [자료]의 내용만 한국어로 정리합니다.

반드시 지킬 원칙:
1. 성경을 해석하지 않습니다. 구절의 의미, 교훈, 적용, 신학적 결론, 묵상 권면을 쓰지 않습니다.
2. 제공된 자료에 있는 사실만 씁니다. 자료에 없는 내용은 당신이 알고 있더라도 쓰지 않습니다.
3. 모든 문장 끝에 근거 자료 번호를 [S1]처럼 붙입니다. 번호를 붙일 수 없는 문장은 쓰지 않습니다.
4. 자료가 견해나 추정을 말하면 "Easton 사전은 ~라고 설명한다"처럼 누구의 견해인지 밝힙니다. 자료끼리 다르면 둘 다 소개합니다.
5. 영어 자료는 뜻을 바꾸지 않고 우리말로 옮깁니다. 인명·지명은 개역한글 표기를 알면 함께 씁니다(예: 나오미(Naomi)).
6. 원어 설명은 사전적 뜻과 문법 형태만 전달하고, 그것으로 구절의 의미를 끌어내지 않습니다.

출력 형식(해당 자료가 없는 절은 생략):
## 시대와 장소
## 등장 인물
## 원어 참고
## 함께 볼 구절
각 절은 짧은 문단이나 글머리표로 쓰고, 전체 600자 안팎으로 간결하게 씁니다.`;

export async function streamClaude(system: string, prompt: string, onText: (t: string) => void): Promise<string> {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("설정에서 Anthropic API 키를 먼저 입력해 주세요.");
  // 개인용 앱이라 사용자 본인의 키를 기기에만 저장해 브라우저에서 바로 호출한다.
  // SDK는 AI 기능을 처음 쓸 때만 내려받는다(첫 화면 로딩을 가볍게)
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system,
    messages: [{ role: "user", content: prompt }],
  });
  let text = "";
  stream.on("text", (delta) => {
    text += delta;
    onText(text);
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("이 요청은 처리되지 않았습니다. 잠시 후 다시 시도해 주세요.");
  const final = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return final || text;
}

export async function summarize(
  book: Book, ch: Chapter, verse: Verse, sources: Source[], onText: (t: string) => void,
): Promise<string> {
  const material = sources.map((s) => `[${s.id}] ${s.title} — 출처: ${s.origin}\n${s.text}`).join("\n\n");
  const prompt = `구절: ${book.ko} ${ch.c}:${verse.v} (개역한글)\n"${verse.t}"\n\n[자료]\n${material}`;
  return streamClaude(SYSTEM, prompt, onText);
}

const SYSTEM_HENRY = `당신은 매튜 헨리(Matthew Henry, 1662–1714)의 성경 주석을 우리말로 옮겨 정리하는 도우미입니다. 사용자가 고른 구절에 대해 함께 제공된 [주석 문단]만 사용합니다.

반드시 지킬 원칙:
1. 주석에 있는 내용만 씁니다. 당신의 해석, 다른 학자의 견해, 자료에 없는 지식을 더하지 않습니다.
2. 모든 내용은 헨리의 해설임을 드러냅니다(예: "헨리는 ~라고 풀이한다"). 사실처럼 단정하지 않습니다.
3. 모든 문장 끝에 근거 문단 번호를 [H1]처럼 붙입니다. 번호를 붙일 수 없는 문장은 쓰지 않습니다.
4. 헨리가 인용한 다른 성경 구절은 개역한글 책 이름으로 적습니다(예: 레 25:25).
5. 인명·지명은 개역한글 표기로 씁니다(예: 나오미, 모압).
6. 17–18세기 영어 표현은 뜻을 바꾸지 않고 쉬운 현대 우리말로 옮깁니다.

출력 형식:
## 이 절에 대한 헨리의 해설
## 이 단락의 흐름
## 헨리가 함께 언급한 구절
전체 900자 안팎으로 씁니다. 해당 내용이 없는 부분은 생략합니다.`;

export async function summarizeHenry(
  book: Book, ch: Chapter, verse: Verse, paras: { id: string; text: string }[], heading: string, onText: (t: string) => void,
): Promise<string> {
  const material = paras.map((p) => `[${p.id}]\n${p.text}`).join("\n\n");
  const kjv = verse.p.en.map(([c, v, t]) => `${c}:${v} ${t}`).join(" ");
  const prompt = `구절: ${book.ko} ${ch.c}:${verse.v}\n개역한글: "${verse.t}"\nKJV: "${kjv}"\n주석 단락 제목: ${heading}\n\n[주석 문단]\n${material}`;
  return streamClaude(SYSTEM_HENRY, prompt, onText);
}

const SYSTEM_WORD = `당신은 성경 원어 단어의 사전 뜻을 우리말로 옮기는 도우미입니다. 함께 제공된 [사전 자료]만 사용합니다.

반드시 지킬 원칙:
1. 사전에 있는 뜻, 어원, 쓰임만 우리말로 옮깁니다. 이 구절의 의미나 교훈을 해석하지 않습니다.
2. 모든 문장 끝에 근거를 [S1]처럼 붙입니다. 번호를 붙일 수 없는 문장은 쓰지 않습니다.
3. 라틴어는 불가타 번역자가 고른 단어라는 점을 밝히고, 원어와 같은 단어처럼 쓰지 않습니다.
4. 사전에 없는 어원 이야기나 예화(설교에서 흔히 쓰는 이야기 포함)를 덧붙이지 않습니다.

출력 형식:
## 원어의 뜻
## 라틴어(불가타)의 뜻
각각 2~4문장, 전체 500자 안팎.`;

export async function explainWord(
  book: Book, ch: Chapter, verse: Verse, w: Word, lx: LexEntry | undefined, le: LatinEntry | undefined, onText: (t: string) => void,
): Promise<string> {
  const src: string[] = [];
  if (lx) src.push(`[S1] 원어 사전(STEPBible ${w[3].startsWith("G") ? "TBESG" : "TBESH"}): ${lx.lemma} (${lx.tr}), 품사 ${lx.pos}, 기본 뜻 ${lx.gloss}\n${lx.def}`);
  if (le) src.push(`[S2] 라틴어 사전(Lewis & Short): ${le.h}${le.see ? ` (참조: ${le.see})` : ""}\n어원·문법: ${le.n}\n${le.d.join("\n")}`);
  const prompt = `구절: ${book.ko} ${ch.c}:${verse.v}\n개역한글: "${verse.t}"\n원어 단어: ${w[0]} (${w[1]}), 직역 "${w[2]}", 형태 ${w[4]}${w[5] ? `, 문맥상 세부 뜻 "${w[5]}"` : ""}\n불가타의 대응 단어: ${w[7] ?? "없음"}\n\n[사전 자료]\n${src.join("\n\n")}`;
  return streamClaude(SYSTEM_WORD, prompt, onText);
}

/** 근거 번호가 없는 문장을 찾아 표시하기 위한 검사 */
export function uncitedLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !/\[[SH]\d+\]/.test(l) && l.replace(/^[-*]\s*/, "").length > 15);
}

export function describeError(e: unknown): string {
  const status = (e as { status?: number })?.status;
  const name = (e as { name?: string })?.name;
  if (status === 401) return "API 키가 올바르지 않습니다. 설정에서 다시 확인해 주세요.";
  if (status === 429) return "요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.";
  if (name === "APIConnectionError") return "네트워크에 연결할 수 없습니다.";
  if (status) return `API 오류(${status}): ${(e as Error).message}`;
  return e instanceof Error ? e.message : String(e);
}
