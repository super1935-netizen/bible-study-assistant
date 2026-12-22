import { useCallback, useEffect, useRef, useState } from "react";
import { Evidence } from "./Evidence";
import type { Game } from "./quiz";

let audio: AudioContext | null = null;
function beep(freq: number, ms: number) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq; g.gain.value = 0.15;
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + ms / 1000);
  } catch { /* 소리를 못 내는 기기에서는 화면만 쓴다 */ }
}

/** 문제마다 key를 달리해 새로 그린다. 그래야 넘기는 순간에 다음 문제의 정답이 비치지 않는다 */
export default function Host({ game, onChange, onExit, onEnd }: { game: Game; onChange: (g: Game) => void; onExit: () => void; onEnd: () => void }) {
  const q = game.qs[game.i];
  const [ms, setMs] = useState(game.sec * 1000);
  const [run, setRun] = useState(false);
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(() => localStorage.getItem("gb_sound") !== "off");
  const end = useRef(0);
  const last = useRef(0);
  const s = Math.ceil(ms / 1000);

  useEffect(() => {
    if (!run) return;
    const t = setInterval(() => setMs(Math.max(0, end.current - Date.now())), 100);
    return () => clearInterval(t);
  }, [run]);
  useEffect(() => {
    if (!run || last.current === s) return;
    last.current = s;
    if (s === 0) { setRun(false); if (sound) beep(330, 700); } else if (s <= 5 && sound) beep(880, 90);
  }, [s, run, sound]);

  const timer = useCallback(() => {
    if (run) { setRun(false); return; }
    const from = ms || game.sec * 1000;
    setMs(from); last.current = 0; end.current = Date.now() + from; setRun(true);
  }, [run, ms, game.sec]);
  const reveal = useCallback(() => { setRun(false); setOpen((o) => !o); }, []);
  const move = useCallback((d: number) => { const i = game.i + d; if (i >= 0 && i < game.qs.length) onChange({ ...game, i }); }, [game, onChange]);
  const spare = () => {
    if (!game.spare.length) return;
    const [x, ...rest] = game.spare;
    onChange({ ...game, qs: [...game.qs, x], spare: rest, i: game.qs.length });
  };
  const people = (left: number) => onChange({ ...game, left: Math.max(0, Math.min(game.total, left)) });

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === " ") { e.preventDefault(); if (!e.repeat) timer(); }
      else if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) reveal(); }
      else if (e.key === "ArrowRight" || e.key === "PageDown") move(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") move(-1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [timer, reveal, move]);

  return (
    <main className="stage">
      <header>
        <button onClick={onExit}>나가기</button>
        <strong>{game.i + 1} <span>/ {game.qs.length}</span></strong>
        <span>{q.lec?.speaker && `${q.lec.speaker} 강의 · `}난이도 {q.lv}</span>
        <button onClick={() => { localStorage.setItem("gb_sound", sound ? "off" : "on"); setSound(!sound); }} aria-pressed={sound}>소리 {sound ? "켬" : "끔"}</button>
        {document.fullscreenEnabled && <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>전체 화면</button>}
      </header>
      <div className="board">
        <p className="question">{q.q}</p>
        {q.k === "객" && <ol className="choices">{q.ch.map((c) => <li key={c}>{c}</li>)}</ol>}
        {q.k === "OX" && <p className="ox-hint">O 또는 X</p>}
        {q.a.length > 1 && <p className="ox-hint">답 {q.a.length}개를 {q.ord ? "차례대로" : "모두"} 쓰세요</p>}
        {open && <Evidence q={q} />}
      </div>
      <div className={`clock ${run && s <= 5 ? "hurry" : ""}`} role="timer" aria-label={`남은 시간 ${s}초`}>
        <i style={{ transform: `scaleX(${ms / (game.sec * 1000)})` }} /><b>{s}</b>
      </div>
      <footer>
        <div className="alive">
          <span>남은 사람</span>
          <button onClick={() => people(game.left - 1)} aria-label="한 명 줄이기">−</button>
          <input type="number" value={game.left} min={0} max={game.total} onChange={(e) => people(+e.target.value || 0)} aria-label="남은 사람 수" />
          <button onClick={() => people(game.left + 1)} aria-label="한 명 늘리기">+</button>
          <button onClick={() => people(game.total)}>모두 부활</button>
        </div>
        <div className="controls">
          <button onClick={() => move(-1)} disabled={game.i === 0}>이전</button>
          <button onClick={timer}>{run ? "멈춤" : ms > 0 && ms < game.sec * 1000 ? "계속" : "시작"}</button>
          <button className="main" onClick={reveal}>{open ? "정답 가리기" : "정답 보기"}</button>
          {game.i < game.qs.length - 1
            ? <button onClick={() => move(1)}>다음</button>
            : <><button onClick={spare} disabled={!game.spare.length}>예비 문제</button><button onClick={onEnd}>끝내기</button></>}
        </div>
      </footer>
      <p className="keys">스페이스: 시간 · 엔터: 정답 · 좌우 화살표: 문제 넘기기</p>
    </main>
  );
}
