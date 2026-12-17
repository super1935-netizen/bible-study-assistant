// AI 정리 결과를 보여주기 위한 아주 작은 마크다운 표시기(제목, 글머리표, 굵게, 근거 번호)
function inline(s: string, onCite: (id: string) => void) {
  const parts = s.split(/(\*\*[^*]+\*\*|\[[SH]\d+\](?:\s*\[[SH]\d+\])*)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (/^\[[SH]\d+\]/.test(p))
      return p.match(/[SH]\d+/g)!.map((id) => (
        <button key={i + id} className="cite" onClick={() => onCite(id)}>{id.slice(1)}</button>
      ));
    return p;
  });
}

export default function Markdown({ text, onCite }: { text: string; onCite: (id: string) => void }) {
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`u${out.length}`}>{list}</ul>);
    list = [];
  };
  text.split("\n").forEach((raw, i) => {
    const l = raw.trim();
    if (!l) return flush();
    if (l.startsWith("#")) {
      flush();
      out.push(<h4 key={i}>{l.replace(/^#+\s*/, "")}</h4>);
    } else if (/^[-*]\s/.test(l)) {
      list.push(<li key={i}>{inline(l.slice(2), onCite)}</li>);
    } else {
      flush();
      out.push(<p key={i}>{inline(l, onCite)}</p>);
    }
  });
  flush();
  return <div className="md">{out}</div>;
}
