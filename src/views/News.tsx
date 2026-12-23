import { useMemo, useState } from "react";
import { Strip } from "../components/bits";
import { Weave } from "../components/Weave";
import { labName } from "../components/bits";
import { ago, count, dayName, since } from "../lib/format";
import { lastVisit, type Data } from "../lib/store";
import type { Story } from "../types";

type Filter = "top" | "release" | "lab" | "press" | "research" | "all";
const FILTERS: [Filter, string][] = [["top", "Top stories"], ["release", "New models"], ["lab", "From the labs"], ["press", "Press"], ["research", "Research"], ["all", "Everything"]];
const PAGE = 40;

const says = (s: Story, data: Data) =>
  s.kind === "release" ? `New model from ${labName(data, s.lab)}` : s.source;
const link = (url: string) => (url.startsWith("#") ? { href: url } : { href: url, target: "_blank", rel: "noopener noreferrer" });

function Also({ s }: { s: Story }) {
  const [open, setOpen] = useState(false);
  if (!s.also.length) return null;
  return (
    <div className="also">
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide coverage" : s.also.length === 1 ? `Also on ${s.also[0].source}` : `Also on ${s.also[0].source} and ${s.also.length - 1} more`}
      </button>
      {open ? <ul>{s.also.map((a) => <li key={a.url}><a {...link(a.url)}><span>{a.source}: </span>{a.title}</a></li>)}</ul> : null}
    </div>
  );
}

export function StoryItem({ s, data, fresh }: { s: Story; data: Data; fresh?: boolean }) {
  return (
    <li className="story">
      <Weave lab={s.lab ?? s.source} />
      <div>
        <a {...link(s.url)}>
          <p className={`t ${fresh ? "new" : ""}`}>{s.title}</p>
          {s.note ? <p className="n">{s.note}</p> : null}
          <p className="m">{says(s, data)}, {ago(s.at)}</p>
        </a>
        <Also s={s} />
      </div>
    </li>
  );
}

export function News({ data }: { data: Data }) {
  const [filter, setFilter] = useState<Filter>("top");
  const [shown, setShown] = useState(PAGE);
  const isNew = (at: string) => lastVisit != null && Date.parse(at) > lastVisit;

  // Biggest story of the last three days leads: coverage, faded by age.
  const lead = useMemo(() => {
    const now = Date.now();
    const weight = (s: Story) => {
      const launch = s.kind === "release" ? ((s.model && data.modelById.get(s.model)?.score) || 0) / 60 : 0;
      return (s.heat + launch) * Math.exp(-(now - Date.parse(s.at)) / (2.2 * 86_400_000));
    };
    return [...data.news].sort((a, b) => weight(b) - weight(a))[0];
  }, [data]);

  const list = useMemo(
    () => data.news.filter((s) => (filter === "all" ? true : filter === "top" ? s.heat >= 2 && s !== lead : s.kind === filter || (filter === "press" && s.kind === "talk"))),
    [data, filter, lead],
  );
  const days: [string, Story[]][] = [];
  for (const s of list.slice(0, shown)) {
    const d = dayName(s.at);
    if (days[days.length - 1]?.[0] === d) days[days.length - 1][1].push(s);
    else days.push([d, [s]]);
  }

  const news = data.news.filter((s) => isNew(s.at));
  const models = news.filter((s) => s.kind === "release").length;
  const videos = data.videos.filter((v) => isNew(v.at)).length;
  const parts = [models && count(models, "new model"), news.length - models && count(news.length - models, "story", "stories"), videos && count(videos, "new video")].filter(Boolean) as string[];
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  const week = data.news.filter((s) => s.kind === "release" && Date.now() - Date.parse(s.at) < 7 * 86_400_000).length;

  return (
    <>
      <h1 className="since">
        {lastVisit == null ? <><b>{count(week, "new model")}</b> came out in the past week.</> : joined ? <><b>{joined}</b> since {since(lastVisit)}.</> : <>Nothing new since {since(lastVisit)}. You're caught up.</>}
      </h1>
      {lead && filter === "top" ? (
        <article className="lead">
          <Weave lab={lead.lab ?? lead.source} size="band" />
          <div className="body">
            <a {...link(lead.url)}>
              <h2>{lead.title}</h2>
              <p className="muted small" style={{ marginTop: 6 }}>{says(lead, data)}, {ago(lead.at)}</p>
              {lead.note ? <p style={{ marginTop: 10 }}>{lead.note}</p> : null}
            </a>
            <Also s={lead} />
          </div>
        </article>
      ) : null}
      <Strip label="Filter news" value={filter} options={FILTERS} onPick={(f) => { setFilter(f); setShown(PAGE); }} />
      {days.map(([day, stories]) => (
        <section key={day}>
          <h2 className="day">{day}</h2>
          <ul>{stories.map((s) => <StoryItem key={s.id} s={s} data={data} fresh={isNew(s.at)} />)}</ul>
        </section>
      ))}
      {!list.length ? <p className="empty">Nothing here in the past month.</p> : null}
      {list.length > shown ? <button className="wide" onClick={() => setShown(shown + PAGE)}>Show older stories</button> : null}
    </>
  );
}
