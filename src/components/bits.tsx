import type { ReactNode } from "react";
import type { Data } from "../lib/store";
import { score } from "../lib/format";
import { Weave } from "./Weave";

const ICONS: Record<string, ReactNode> = {
  news: <><path d="M4 5h12v14H6a2 2 0 0 1-2-2z" /><path d="M16 9h4v8a2 2 0 0 1-2 2h-2M7.5 9h5M7.5 12.5h5M7.5 16h3" /></>,
  leaderboard: <path d="M5 20v-6M12 20V5M19 20v-9" />,
  models: <><path d="M4 7.5 12 4l8 3.5-8 3.5z" /><path d="m4 12 8 3.5 8-3.5M4 16.5 12 20l8-3.5" /></>,
  labs: <path d="M9.5 4h5M10.5 4v5.5L5.6 17.4A1.8 1.8 0 0 0 7.1 20h9.8a1.8 1.8 0 0 0 1.5-2.6L13.5 9.500V4M8 14.500h8" />,
  videos: <><rect x="3.500" y="5.500" width="17" height="13" rx="3" /><path d="m10.500 9.500 4 2.500-4 2.500z" /></>,
};

export function TabBar({ at }: { at: string }) {
  const tabs = [["news", "News"], ["leaderboard", "Leaderboard"], ["models", "Models"], ["labs", "Labs"], ["videos", "Videos"]];
  return (
    <nav className="tabs" aria-label="Sections">
      <ul>
        {tabs.map(([key, name]) => (
          <li key={key}>
            <a href={`#/${key}`} aria-current={at === key ? "page" : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[key]}</svg>
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Strip<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="strip" role="group" aria-label={label}>
      {options.map(([key, name]) => (
        <button key={key} aria-pressed={value === key} onClick={() => onPick(key)}>{name}</button>
      ))}
    </div>
  );
}

export const Bar = ({ value, half }: { value: number; half?: boolean }) => (
  <span className={`bar ${half ? "half" : ""}`} aria-hidden="true"><i style={{ width: `${Math.max(1.5, value)}%` }} /></span>
);

export const labName = (data: Data, key: string | null) => (key && data.labById.get(key)?.name) || "Independent";

/** One line in any list of models. */
export function ModelRow({ id, name, lab, labLabel, meta, left, right, sub, bar, half }: {
  id: string | null; name: string; lab: string; labLabel: string; meta?: string | null; left?: ReactNode; right?: ReactNode; sub?: ReactNode; bar?: number | null; half?: boolean;
}) {
  const inner = (
    <>
      <span className="rk">{left}</span>
      <span>
        <span className="nm">{name}</span>
        <span className="mt"><Weave lab={lab} />{labLabel}{meta ? `, ${meta}` : ""}</span>
      </span>
      <span className="sc">{right}{sub ? <small>{sub}</small> : null}</span>
      {bar != null ? <Bar value={bar} half={half} /> : null}
    </>
  );
  return <li>{id ? <a href={`#/model/${encodeURIComponent(id)}`}>{inner}</a> : <a>{inner}</a>}</li>;
}

export const Move = ({ n }: { n: number | null }) =>
  !n ? null : <small className={n > 0 ? "up" : "down"} aria-label={`${n > 0 ? "up" : "down"} ${Math.abs(n)} this week`}>{n > 0 ? "▲" : "▼"} {Math.abs(n)}</small>;

export const Score = ({ n }: { n: number }) => <>{score(n)}</>;

export const Back = () => (
  <button className="back" onClick={() => (history.length > 1 ? history.back() : (location.hash = "#/news"))}>
    <svg width="11" height="18" viewBox="0 0 11 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 2 2 9l7 7" /></svg>
    Back
  </button>
);
