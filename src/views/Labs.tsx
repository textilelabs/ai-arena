import { useState } from "react";
import { Back, labName, ModelRow } from "../components/bits";
import { Weave } from "../components/Weave";
import { count, date, score } from "../lib/format";
import type { Data } from "../lib/store";
import { StoryItem } from "./News";

export function Labs({ data }: { data: Data }) {
  const [all, setAll] = useState(false);
  const list = all ? data.labs : data.labs.filter((l) => l.best).slice(0, 30);
  return (
    <>
      <h1 className="title">Labs</h1>
      <p className="lede">Everyone making models, in order of their best one.</p>
      <ul className="labs" style={{ marginTop: 12 }}>
        {list.map((l) => (
          <li key={l.key}>
            <a href={`#/lab/${encodeURIComponent(l.key)}`}>
              <Weave lab={l.key} size="big" />
              <span>
                <span className="nm">{l.name}</span><br />
                <span className="muted small">{l.best ? <>Best: {l.best.name}, {score(l.best.score)}<br /></> : null}{l.latest ? `Latest: ${l.latest.name}, ${date(l.latest.released, false)}` : count(l.models, "model")}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {!all && data.labs.length > list.length ? <button className="wide" onClick={() => setAll(true)}>Show all {data.labs.length} labs</button> : null}
    </>
  );
}

export function LabPage({ data, id }: { data: Data; id: string }) {
  const lab = data.labById.get(id);
  const [shown, setShown] = useState(25);
  if (!lab) return <><Back /><div className="empty"><h2>Lab not found</h2></div></>;
  const models = data.models.filter((m) => m.lab === id);
  const news = data.news.filter((s) => s.lab === id && s.kind !== "release").slice(0, 6);
  return (
    <>
      <Back />
      <header className="page-head">
        <Weave lab={id} size="band" />
        <h1 className="title">{lab.name}</h1>
        {lab.about ? <p className="lede">{lab.about}</p> : null}
      </header>
      <dl className="facts">
        <div><dt>Models tracked</dt><dd>{lab.models}</dd></div>
        <div><dt>Best rank</dt><dd>{lab.best?.rank ?? "None yet"}</dd></div>
        <div><dt>Newest</dt><dd>{lab.latest ? date(lab.latest.released) : "Unknown"}</dd></div>
        <div><dt>Based in</dt><dd>{lab.country?.replace(/ of America$/, "") ?? "Unknown"}</dd></div>
      </dl>
      {news.length ? <section><h2 className="h2">Latest from {lab.name}</h2><ul>{news.map((s) => <StoryItem key={s.id} s={s} data={data} />)}</ul></section> : null}
      <h2 className="h2">Models</h2>
      <ul className="ranked plain">
        {models.slice(0, shown).map((m) => (
          <ModelRow key={m.id} id={m.id} name={m.name} lab={m.lab} labLabel={labName(data, m.lab)} meta={m.released ? date(m.released) : null}
            right={m.score != null ? score(m.score) : <span className="muted small" style={{ fontWeight: 450 }}>not scored yet</span>} sub={m.standing === "provisional" ? "provisional" : m.rank ? `ranked ${m.rank}` : null} />
        ))}
      </ul>
      {models.length > shown ? <button className="wide" onClick={() => setShown(shown + 100)}>Show more ({models.length - shown} left)</button> : null}
    </>
  );
}
