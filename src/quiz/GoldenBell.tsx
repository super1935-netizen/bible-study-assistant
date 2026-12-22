import { useMemo, useState } from "react";
import { BANK, LEVELS, shuffle, store, type Game, type Level, type Question } from "./quiz";
import Host from "./Host";
import Solo from "./Solo";
import Manage from "./Manage";
import Sheet from "./Sheet";

type View = "home" | "host" | "solo" | "sheet" | "manage";
type Src = "모두" | "강의" | "본문" | "내 문제";
const LECTURE_COUNT = BANK.filter((q) => q.lec).length;
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export default function GoldenBell() {
  const [view, setView] = useState<View>("home");
  const [mine, setMineState] = useState<Question[]>(store.mine);
  const [chs, setChs] = useState<number[]>(() => Array.from({ length: 13 }, (_, i) => i + 1));
  const [lvs, setLvs] = useState<Level[]>(["중", "상"]);
  const [src, setSrc] = useState<Src>("강의");
  const [speaker, setSpeaker] = useState("");
  const [n, setN] = useState(20);
  const [sec, setSec] = useState(30);
  const [total, setTotal] = useState(30);
  const [rising, setRising] = useState(true);
  const [qs, setQs] = useState<Question[]>([]);
  const [game, setGame] = useState<Game | null>(store.game);
  const [wrong, setWrong] = useState<string[]>(store.wrong);
  const setMine = (q: Question[]) => { store.setMine(q); setMineState(q); };

  const all = useMemo(() => [...BANK, ...mine], [mine]);
  const speakers = [...new Set(all.map((q) => q.lec?.speaker).filter((s): s is string => !!s))];
  const pool = all.filter((q) => chs.includes(q.c) && lvs.includes(q.lv)
    && (src === "모두" || (src === "본문" ? !q.mine && !q.lec : src === "내 문제" ? !!q.mine : !!q.lec && (!speaker || q.lec.speaker === speaker))));
  const pick = () => {
    const s = shuffle(pool);
    const got = s.slice(0, n);
    if (rising) got.sort((a, b) => LEVELS.indexOf(a.lv) - LEVELS.indexOf(b.lv));
    return { got, rest: s.slice(n) };
  };
  const saveGame = (g: Game | null) => { store.setGame(g); setGame(g); };
  const wrongQs = all.filter((q) => wrong.includes(q.id));
  const home = () => { setView("home"); setWrong(store.wrong()); };

  if (view === "host" && game) return <Host key={game.i} game={game} onChange={saveGame} onExit={home} onEnd={() => { saveGame(null); home(); }} />;
  if (view === "solo") return <Solo qs={qs} onExit={home} />;
  if (view === "sheet") return <Sheet qs={qs} onExit={home} />;
  if (view === "manage") return <Manage mine={mine} setMine={setMine} onExit={home} />;

  return (
    <main className="home">
      <header>
        <a href="./index.html" className="back">성경도우미로</a>
        <h1>성경 골든벨</h1>
        <p className="lead">히브리서</p>
      </header>

      {game && (
        <p className="resume">진행하던 골든벨이 있습니다({game.i + 1}/{game.qs.length}번). <button onClick={() => setView("host")}>이어서 진행</button></p>
      )}

      <section>
        <h2>어디에서 낼까요</h2>
        <div className="set chapters" role="group" aria-label="장">
          {Array.from({ length: 13 }, (_, i) => i + 1).map((c) => <button key={c} aria-pressed={chs.includes(c)} onClick={() => setChs(toggle(chs, c))}>{c}장</button>)}
        </div>
        <div className="links"><button onClick={() => setChs(Array.from({ length: 13 }, (_, i) => i + 1))}>모두 고르기</button><button onClick={() => setChs([])}>모두 빼기</button></div>
        <div className="set" role="group" aria-label="난이도">
          {LEVELS.map((l) => <button key={l} aria-pressed={lvs.includes(l)} onClick={() => setLvs(toggle(lvs, l))}>난이도 {l}</button>)}
        </div>
        <div className="set" role="group" aria-label="문제 종류">
          {(["모두", "강의", "본문", "내 문제"] as Src[]).map((s) => <button key={s} aria-pressed={src === s} onClick={() => setSrc(s)}>{s}</button>)}
        </div>
        {src === "강의" && speakers.length > 0 && (
          <label>강사 <select value={speaker} onChange={(e) => setSpeaker(e.target.value)}><option value="">모두</option>{speakers.map((s) => <option key={s}>{s}</option>)}</select></label>
        )}
        <div className="nums">
          <label>문제 수 <input type="number" min={1} max={100} value={n} onChange={(e) => setN(Math.max(1, Math.min(100, +e.target.value || 1)))} /></label>
          <label>제한 시간(초) <input type="number" min={5} max={300} value={sec} onChange={(e) => setSec(Math.max(0, Math.min(300, +e.target.value || 0)))} /></label>
          <label>참가 인원 <input type="number" min={1} max={999} value={total} onChange={(e) => setTotal(Math.max(1, Math.min(999, +e.target.value || 1)))} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={rising} onChange={(e) => setRising(e.target.checked)} /> 뒤로 갈수록 어렵게</label>
        <p className="found" aria-live="polite">고른 조건에 맞는 문제 {pool.length}개{pool.length > 0 && pool.length < n ? `, 있는 만큼만 냅니다` : ""}</p>
      </section>

      <section className="starts">
        <button className="main" disabled={!pool.length} onClick={() => {
          if (game && !confirm("진행하던 골든벨을 지우고 새로 시작할까요?")) return;
          const { got, rest } = pick();
          saveGame({ qs: got, spare: rest, i: 0, sec: sec || 30, total, left: total }); setView("host");
        }}>골든벨 진행하기<small>큰 화면에 문제와 시간을 띄웁니다</small></button>
        <button disabled={!pool.length} onClick={() => { setQs(pick().got); setView("solo"); }}>혼자 풀기<small>답을 쓰면 채점합니다</small></button>
        <button disabled={!pool.length} onClick={() => { setQs(pick().got); setView("sheet"); }}>문제지 인쇄<small>문제와 정답을 따로 뽑습니다</small></button>
        {wrongQs.length > 0 && <button onClick={() => { setQs(shuffle(wrongQs)); setView("solo"); }}>틀린 문제 다시 풀기<small>{wrongQs.length}개</small></button>}
        <button onClick={() => setView("manage")}>강의로 문제 만들기<small>홍정현 · 이상욱 목사님 강의 노트나 자막 붙여 넣기 (만든 문제 {mine.length}개)</small></button>
      </section>
      <p className="fine">본문 문제 {BANK.length - LECTURE_COUNT}개는 개역한글 히브리서로 만들고 정답이 근거 구절에 있는지 검사했습니다. 강의 문제 {LECTURE_COUNT}개는 생명의말씀선교회가 공개한 홍정현 · 이상욱 목사님의 성경아카데미 히브리서 음성을 자동으로 글로 옮겨 만들었습니다. 잘못 들은 말이 있을 수 있으니 강의에서 확인해 주세요. 두 목사님이나 선교회가 만든 앱은 아닙니다.</p>
    </main>
  );
}
