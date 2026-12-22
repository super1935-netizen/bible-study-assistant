import { useState } from "react";
import { describeError, getApiKey, setApiKey } from "../ai";
import { answerText, clean, LEVELS, refOf, safeUrl, verseText, type Question } from "./quiz";
import { fromLecture } from "./lecture";

/** 유튜브 검색으로 확인한 히브리서 강의. 앞의 두 강의로 만든 문제는 bank.json에 있다 */
const LECTURES = [
  { speaker: "홍정현 목사", title: "(구) 성경아카데미 신약 59. 히브리서 (2011년 9월 15일)", url: "https://www.youtube.com/watch?v=giH81nLIWNE" },
  { speaker: "이상욱 목사", title: "성경아카데미 히브리서 (2020년 7월 23일)", url: "https://www.youtube.com/watch?v=h93flJi4s3U" },
  { speaker: "이상욱 목사", title: "예수를 깊이 생각하라, 히브리서 3장 (2022년 6월 26일)", url: "https://www.youtube.com/watch?v=W7TGo9lvFUg" },
  { speaker: "홍정현 목사", title: "히브리서 6장 약속의 하나님 (2008년 11월 19일)", url: "https://www.youtube.com/watch?v=VxBeJkfftFI" },
];
const SPEAKERS = ["홍정현 목사", "이상욱 목사"];

export default function Manage({ mine, setMine, onExit }: { mine: Question[]; setMine: (q: Question[]) => void; onExit: () => void }) {
  const [speaker, setSpeaker] = useState(LECTURES[0].speaker);
  const [title, setTitle] = useState(LECTURES[0].title);
  const [url, setUrl] = useState(LECTURES[0].url);
  const [body, setBody] = useState("");
  const [n, setN] = useState(10);
  const [key, setKey] = useState(getApiKey());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [draft, setDraft] = useState<Question[]>([]);
  const [f, setF] = useState({ q: "", a: "", c: "1", v: "1", lv: "중", time: "" });
  const lec = { speaker: speaker.trim(), title: title.trim(), url: url.trim(), time: "" };

  async function make() {
    setBusy(true); setMsg("문제를 만드는 중입니다."); setDraft([]);
    try {
      setApiKey(key);
      const { ok, dropped } = await fromLecture(body, n, lec, () => {});
      setDraft(ok);
      setMsg(`${ok.length}개를 만들었습니다.${dropped ? ` 강의 내용에서 근거를 확인하지 못한 ${dropped}개는 뺐습니다.` : ""}`);
    } catch (e) { setMsg(describeError(e)); }
    setBusy(false);
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    const a = f.a.split(",").map((p) => p.split("/").map((s) => s.trim()).filter(Boolean)).filter((p) => p.length);
    const ox = a.length === 1 && /^[ox]$/i.test(a[0][0]);
    const q = clean({ q: f.q, a: ox ? [[a[0][0].toUpperCase()]] : a, k: ox ? "OX" : "주", c: +f.c, v: +f.v, lv: f.lv, lec: { ...lec, time: f.time, quote: "" } });
    if (!q) { setMsg("문제, 답, 히브리서의 장과 절을 확인해 주세요."); return; }
    setMine([...mine, q]); setF({ ...f, q: "", a: "", time: "" }); setMsg("문제를 더했습니다.");
  }
  function save() {
    const u = URL.createObjectURL(new Blob([JSON.stringify(mine, null, 1)], { type: "application/json" }));
    const l = document.createElement("a"); l.href = u; l.download = "goldenbell-hebrews.json"; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  async function load(file?: File) {
    if (!file) return;
    try {
      const rows: unknown = JSON.parse(await file.text());
      if (!Array.isArray(rows)) throw new Error();
      const have = new Set(mine.map((q) => q.id));
      const got = rows.map(clean).filter((q): q is Question => !!q && !have.has(q.id));
      setMine([...mine, ...got]); setMsg(`${got.length}개를 불러왔습니다.`);
    } catch { setMsg("골든벨 문제 파일이 아닙니다."); }
  }

  return (
    <main className="manage">
      <header><button onClick={onExit}>첫 화면으로</button></header>
      <h1>강의로 문제 만들기</h1>
      <p>유튜브 영상 설명을 펼쳐 “스크립트 표시”를 누르면 자막이 나옵니다(자막이 있는 영상만). 그 자막이나 직접 적은 노트를 붙여 넣으세요. 이 앱은 영상을 직접 듣지 못합니다.</p>
      <section>
        <label>강의 고르기 <select value={LECTURES.findIndex((l) => l.url === url)} onChange={(e) => {
          const l = LECTURES[+e.target.value] ?? { speaker: "", title: "", url: "" };
          setSpeaker(l.speaker); setTitle(l.title); setUrl(l.url);
        }}>
          {LECTURES.map((l, i) => <option key={l.url} value={i}>{l.speaker} · {l.title}</option>)}
          <option value={-1}>다른 강의</option>
        </select></label>
        {safeUrl(url) && <p><a href={safeUrl(url)} target="_blank" rel="noreferrer">유튜브에서 이 강의 열기</a></p>}
        <label>강사 <input list="speakers" value={speaker} onChange={(e) => setSpeaker(e.target.value)} /></label>
        <datalist id="speakers">{SPEAKERS.map((s) => <option key={s} value={s} />)}</datalist>
        <label>강의 제목 <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="히브리서 1강" /></label>
        <label>영상 주소 <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></label>
      </section>

      <section>
        <h2>자막이나 노트로 만들기</h2>
        <label>강의 내용 <textarea rows={8} value={body} maxLength={150000} onChange={(e) => setBody(e.target.value)} /></label>
        <div className="nums">
          <label>만들 문제 수 <input type="number" min={1} max={30} value={n} onChange={(e) => setN(Math.max(1, Math.min(30, +e.target.value || 1)))} /></label>
          <label>Anthropic API 키 <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-..." /></label>
        </div>
        <p className="fine">누르면 붙여 넣은 내용이 Anthropic으로 전송되고, 본인 키로 요금이 청구됩니다. 키는 이 기기에만 저장됩니다.</p>
        <button className="main" disabled={busy || body.trim().length < 50 || !key.trim()} onClick={make}>{busy ? "만드는 중" : "문제 만들기"}</button>
      </section>
      <p className="msg" role="status">{msg}</p>
      {draft.length > 0 && (
        <section>
          <h2>확인하고 저장하기</h2>
          <ul className="list">{draft.map((q) => (
            <li key={q.id}><p>{q.q}</p><p><b>{answerText(q)}</b> · {refOf(q)} · {q.lv}</p><p className="fine">강의: “{q.lec?.quote}”</p>
              <button onClick={() => setDraft(draft.filter((x) => x !== q))}>빼기</button></li>
          ))}</ul>
          <button className="main" onClick={() => { setMine([...mine, ...draft]); setMsg(`${draft.length}개를 저장했습니다.`); setDraft([]); }}>{draft.length}개 저장</button>
        </section>
      )}

      <section>
        <h2>직접 쓰기</h2>
        <form onSubmit={add}>
          <label>문제 <textarea rows={2} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
          <label>답 <input value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} placeholder="실상, 증거" /></label>
          <p className="fine">답이 여러 개면 쉼표로, 함께 인정할 답은 빗금(/)으로 나누세요. O나 X만 쓰면 OX 문제가 됩니다.</p>
          <div className="nums">
            <label>장 <input type="number" min={1} max={13} value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })} /></label>
            <label>절 <input type="number" min={1} max={40} value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })} /></label>
            <label>난이도 <select value={f.lv} onChange={(e) => setF({ ...f, lv: e.target.value })}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
            <label>영상 시각 <input value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} placeholder="12:30" /></label>
          </div>
          <p className="fine">{verseText(+f.c, +f.v) || "없는 구절입니다."}</p>
          <button className="main">문제 더하기</button>
        </form>
      </section>

      <section>
        <h2>만든 문제 {mine.length}개</h2>
        <p className="fine">만든 문제는 이 기기에만 저장됩니다. 다른 기기로 옮기려면 파일로 저장해서 불러오세요.</p>
        <div className="controls">
          <button disabled={!mine.length} onClick={save}>파일로 저장</button>
          <label className="file">파일 불러오기<input type="file" accept="application/json,.json" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
        <ul className="list">{mine.map((q) => (
          <li key={q.id}><p>{q.q}</p><p><b>{answerText(q)}</b> · {refOf(q)} · {q.lv}{q.lec?.speaker && ` · ${q.lec.speaker}`}</p>
            <button onClick={() => { if (confirm("이 문제를 지울까요?")) setMine(mine.filter((x) => x.id !== q.id)); }}>지우기</button></li>
        ))}</ul>
      </section>
    </main>
  );
}
