import { useState } from "react";
import { ago, clock, compact } from "../lib/format";
import { lastVisit, type Data } from "../lib/store";
import type { Video } from "../types";

const watch = (id: string, t = 0) => ({ href: `https://www.youtube.com/watch?v=${id}${t ? `&t=${t}s` : ""}`, target: "_blank", rel: "noopener noreferrer" });

/** Chapters as jump links. On a model's page, the chapters about it come first. */
export function Topics({ v, heading, about }: { v: Video; heading?: boolean; about?: string }) {
  const [all, setAll] = useState(false);
  const key = about?.toLowerCase().split(" ").slice(-2).join(" ");
  const mine = key ? v.chapters.filter((c) => c.label.toLowerCase().includes(key)) : [];
  const list = all ? v.chapters : mine.length ? mine : v.chapters.slice(0, 5);
  return (
    <div style={heading ? { padding: "12px 0", borderBottom: "1px solid var(--thread)" } : undefined} className={heading ? "video-in" : undefined}>
      {heading ? <a {...watch(v.id)}><strong>{v.title}</strong><br /><span className="muted small">{ago(v.at)}</span></a> : null}
      {v.chapters.length ? (
        <div className="video" style={{ padding: 0, border: 0 }}>
          <ol>{list.map((c) => <li key={c.t}><a {...watch(v.id, c.t)}><span>{clock(c.t)}</span>{c.label}</a></li>)}</ol>
          {v.chapters.length > list.length ? <button className="more" style={{ minHeight: 44 }} onClick={() => setAll(true)}>Show all {v.chapters.length} topics</button> : null}
        </div>
      ) : null}
    </div>
  );
}

export function Videos({ data }: { data: Data }) {
  const [shown, setShown] = useState(10);
  return (
    <>
      <h1 className="title">WorldofAI</h1>
      <p className="lede">Every new video, with its topics. Tap one to jump straight to it.</p>
      {data.videos.slice(0, shown).map((v) => (
        <article className="video" key={v.id}>
          <a {...watch(v.id)}>
            <span className="thumb"><img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /></span>
            <h2>{v.title}</h2>
            <p className="muted small" style={{ marginTop: 4 }}>{lastVisit && Date.parse(v.at) > lastVisit ? "New, " : ""}{ago(v.at)}{v.views ? `, ${compact(v.views)} views` : ""}</p>
          </a>
          <Topics v={v} />
          {v.models.length ? <p className="small muted" style={{ marginTop: 6 }}>Models covered: {v.models.slice(0, 6).map((id, i) => <span key={id}>{i ? ", " : ""}<a className="more" href={`#/model/${encodeURIComponent(id)}`}>{data.modelById.get(id)?.name ?? id}</a></span>)}</p> : null}
        </article>
      ))}
      {!data.videos.length ? <div className="empty"><h2>No videos yet</h2><p>They appear after the next hourly update.</p></div> : null}
      {data.videos.length > shown ? <button className="wide" onClick={() => setShown(shown + 10)}>Show older videos</button> : null}
    </>
  );
}
