import { useMemo, useState } from "react";
import { Back, Bar, labName } from "../components/bits";
import { Weave } from "../components/Weave";
import { BOARD_NAMES, compact, date, money, score } from "../lib/format";
import type { Data } from "../lib/store";
import type { BoardKey } from "../types";
import { StoryItem } from "./News";
import { Topics } from "./Videos";

export function Model({ data, id }: { data: Data; id: string }) {
  const m = data.modelById.get(id);
  const [all, setAll] = useState(false);
  const bests = useMemo(() => {
    const best = new Map<string, number>();
    for (const x of data.models) for (const r of x.results) if (r.value > (best.get(r.test) ?? 0)) best.set(r.test, r.value);
    return best;
  }, [data]);
  if (!m) return <><Back /><div className="empty"><h2>Model not found</h2><p>It may have been merged with another entry. Try searching for it under Models.</p></div></>;

  const row = data.leaderboard.overall.find((r) => r.id === id);
  // Most telling first: how close this result is to the best anyone has managed.
  const results = [...m.results].sort((a, b) => b.value / (bests.get(b.test) || 1) - a.value / (bests.get(a.test) || 1));
  const boards = Object.entries(m.boards) as [BoardKey, NonNullable<(typeof m.boards)[BoardKey]>][];
  const videos = data.videos.filter((v) => v.models.includes(id));
  const news = data.news.filter((s) => s.model === id).slice(0, 8);

  return (
    <>
      <Back />
      <header className="page-head">
        <Weave lab={m.lab} size="band" />
        <h1 className="title">{m.name}</h1>
        <p className="lede"><a href={`#/lab/${encodeURIComponent(m.lab)}`}>{labName(data, m.lab)}</a>{m.about ? <><br />{m.about}</> : null}</p>
      </header>
      <dl className="facts">
        <div><dt>Released</dt><dd>{m.released ? date(m.released) : "Unknown"}</dd></div>
        <div><dt>Weights</dt><dd>{m.open == null ? "Unknown" : m.open ? "Open" : "Closed"}</dd></div>
        <div><dt>Context</dt><dd>{m.context ? `${compact(m.context)} tokens` : "Unknown"}</dd></div>
        <div><dt>Price per million</dt><dd>{m.priceIn != null ? `${money(m.priceIn)} in, ${money(m.priceOut ?? 0)} out` : "Not listed"}</dd></div>
      </dl>

      <section className="score">
        {row ? (
          <>
            <div className="head">
              <span className="big">{score(row.score)}</span>
              <span className="muted">{row.rank ? `Ranked ${row.rank} of ${data.status.ranked}` : "Provisional"}</span>
            </div>
            <div className="halves">
              <div><div className="l"><span>Benchmark tests</span><span>{row.tests != null ? score(row.tests) : "none yet"}</span></div>{row.tests != null ? <Bar value={row.tests} /> : null}</div>
              <div><div className="l"><span>People's votes</span><span>{row.votes != null ? score(row.votes) : "none yet"}</span></div>{row.votes != null ? <Bar value={row.votes} /> : null}</div>
            </div>
            <p className="muted small" style={{ marginTop: 14 }}>
              {row.standing === "provisional" ? (row.votes == null && !data.leaderboard.used.length ? "Arena's votes haven't loaded yet, so for now the score rests on tests alone." : row.votes == null ? "Arena hasn't published votes for this one, so the score rests on tests alone. It gets a rank once both halves are in." : "Epoch hasn't tested this one enough, so the score rests on votes alone. It gets a rank once both halves are in.") : "The score is the average of the two halves."}
              {m.tests?.estimated ? ` Epoch hasn't indexed it yet either, so the test half is worked out from its first ${m.tests.tests} results.` : ""}
            </p>
          </>
        ) : (
          <><strong>Not scored yet</strong><p className="muted small" style={{ marginTop: 6 }}>{m.makes === "text" ? "Neither Epoch nor Arena has enough on this model yet. It's checked every hour." : "Image, video and audio models are ranked on their own Arena boards, not in the overall score."}</p></>
        )}
      </section>

      {boards.length ? (
        <section>
          <h2 className="h2">Arena placings</h2>
          <ul className="lines">
            {boards.map(([k, b]) => (
              <li key={k}><a href={`#/leaderboard/${k}`}>{BOARD_NAMES[k].tab}<br /><span className="muted small">as {b.as}</span></a><span><strong>{b.rank}</strong> of {data.leaderboard.boards.find((x) => x.key === k)?.rows.length ?? "?"}</span></li>
            ))}
          </ul>
        </section>
      ) : null}

      {results.length ? (
        <section>
          <h2 className="h2">Test results</h2>
          <p className="muted small">The upright tick marks the best result any model has on that test.</p>
          <ul className="tests">
            {(all ? results : results.slice(0, 8)).map((r) => (
              <li key={r.test}>
                <span>{r.test}</span><span className="v">{Math.round(r.value * 1000) / 10}%</span>
                <span className="bar" aria-hidden="true"><i style={{ width: `${Math.max(1, r.value * 100)}%` }} /><b style={{ left: `calc(${(bests.get(r.test) ?? 0) * 100}% - 1px)` }} /></span>
              </li>
            ))}
          </ul>
          {results.length > 8 ? <button className="wide" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${results.length} tests`}</button> : null}
        </section>
      ) : null}

      {videos.length ? <section><h2 className="h2">WorldofAI on this model</h2>{videos.slice(0, 4).map((v) => <Topics key={v.id} v={v} heading about={m.name} />)}</section> : null}
      {news.length ? <section><h2 className="h2">In the news</h2><ul>{news.map((s) => <StoryItem key={s.id} s={s.kind === "release" && s.also[0] ? { ...s, title: s.also[0].title, url: s.also[0].url, source: s.also[0].source, kind: "lab", also: s.also.slice(1) } : s} data={data} />)}</ul></section> : null}
      {m.links.length ? <p className="links">{m.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">Open on {l.label}</a>)}</p> : null}
    </>
  );
}
