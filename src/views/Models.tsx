import { useDeferredValue, useMemo, useState } from "react";
import { labName, ModelRow, Strip } from "../components/bits";
import { compact, date, money, score } from "../lib/format";
import { recall, remember, type Data } from "../lib/store";

type Show = "all" | "scored" | "open" | "sees" | "media";
type Sort = "new" | "score" | "cheap" | "context";
const PAGE = 60;

export function Models({ data }: { data: Data }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [sort, setSort] = useState<Sort>(() => (recall("arena-sort") as Sort) || "new");
  const [shown, setShown] = useState(PAGE);
  const term = useDeferredValue(q.trim().toLowerCase());

  const list = useMemo(() => {
    const words = term.split(/\s+/).filter(Boolean);
    const hit = data.models.filter((m) => {
      if (show === "scored" && m.score == null) return false;
      if (show === "open" && !m.open) return false;
      if (show === "sees" && !m.sees) return false;
      if (show === "media" && m.makes === "text") return false;
      const hay = `${m.name} ${labName(data, m.lab)}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    const price = (m: (typeof hit)[number]) => (m.priceIn != null && m.priceOut != null ? (3 * m.priceIn + m.priceOut) / 4 : Infinity);
    if (sort === "score") hit.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    else if (sort === "cheap") hit.sort((a, b) => price(a) - price(b));
    else if (sort === "context") hit.sort((a, b) => (b.context ?? 0) - (a.context ?? 0));
    return hit;
  }, [data, term, show, sort]);

  return (
    <>
      <h1 className="title">Models</h1>
      <p className="lede">{data.status.models.toLocaleString("en-GB")} models, with {data.status.results.toLocaleString("en-GB")} published test results.</p>
      <input className="search" type="search" placeholder="Search by model or lab" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} aria-label="Search models" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
      <Strip label="Show" value={show} options={[["all", "All"], ["scored", "Scored"], ["open", "Open weights"], ["sees", "Reads images"], ["media", "Makes images or video"]]} onPick={(v) => { setShow(v); setShown(PAGE); }} />
      <div className="row-tools">
        <span className="muted small">{list.length.toLocaleString("en-GB")} shown</span>
        <select className="pick" value={sort} onChange={(e) => { setSort(e.target.value as Sort); remember("arena-sort", e.target.value); }} aria-label="Sort">
          <option value="new">Newest first</option><option value="score">Best score first</option><option value="cheap">Cheapest first</option><option value="context">Longest context first</option>
        </select>
      </div>
      <ul className="ranked plain">
        {list.slice(0, shown).map((m) => (
          <ModelRow key={m.id} id={m.id} name={m.name} lab={m.lab} labLabel={labName(data, m.lab)}
            meta={sort === "cheap" && m.priceIn != null ? `${money(m.priceIn)} in, ${money(m.priceOut ?? 0)} out` : sort === "context" && m.context ? `${compact(m.context)} tokens` : m.released ? date(m.released) : null}
            right={m.score != null ? score(m.score) : <span className="muted small" style={{ fontWeight: 450 }}>not scored yet</span>}
            sub={m.standing === "provisional" ? "provisional" : m.rank ? `ranked ${m.rank}` : null} />
        ))}
      </ul>
      {!list.length ? <div className="empty"><h2>No match</h2><p>Try a shorter name, or switch the filter back to All.</p></div> : null}
      {list.length > shown ? <button className="wide" onClick={() => setShown(shown + PAGE * 2)}>Show more ({list.length - shown} left)</button> : null}
    </>
  );
}
