// Score against launch date, or against price. Tap anywhere to read the
// nearest model; the line traces the best score so far along the axis.
import { useMemo, useState, type PointerEvent } from "react";
import type { Ranked } from "../types";
import { date, money, score } from "../lib/format";

const W = 360, H = 300, L = 30, R = 14, T = 14, B = 28;

export function Scatter({ rows, by, labels }: { rows: Ranked[]; by: "date" | "price"; labels: (lab: string) => string }) {
  const { points, xTicks, edge, best } = useMemo(() => {
    const from = Date.now() - 540 * 86_400_000;
    const raw = rows
      .map((r) => ({ r, v: by === "date" ? (r.released ? Date.parse(r.released) : NaN) : r.price ? Math.log10(r.price) : NaN }))
      .filter((p) => Number.isFinite(p.v) && (by === "price" || p.v >= from) && p.r.score > 20);
    const lo = Math.min(...raw.map((p) => p.v)), hi = Math.max(...raw.map((p) => p.v));
    const pad = (hi - lo) * 0.04 || 1;
    const x = (v: number) => L + ((v - lo + pad) / (hi - lo + 2 * pad)) * (W - L - R);
    const y = (s: number) => T + ((100 - s) / 80) * (H - T - B);
    const points = raw.map((p) => ({ ...p, x: x(p.v), y: y(p.r.score) })).sort((a, b) => a.x - b.x);

    const xTicks: { x: number; label: string }[] = [];
    if (by === "price") for (const p of [0.1, 0.3, 1, 3, 10, 30, 100]) { const v = Math.log10(p); if (v >= lo - pad && v <= hi + pad) xTicks.push({ x: x(v), label: money(p) }); }
    else {
      const d = new Date(lo);
      d.setDate(1);
      for (; d.getTime() <= hi; d.setMonth(d.getMonth() + 1))
        if (d.getMonth() % 3 === 0 && d.getTime() >= lo) xTicks.push({ x: x(d.getTime()), label: d.toLocaleDateString("en-GB", { month: "short", year: d.getMonth() === 0 ? "2-digit" : undefined }) });
    }
    let top = -1;
    const best: typeof points = [];
    for (const p of points) if (p.r.score > top) { top = p.r.score; best.push(p); }
    const edge = best.map((p, i) => (i ? `H${p.x.toFixed(1)}V${p.y.toFixed(1)}` : `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`)).join("") + `H${W - R}`;
    return { points, xTicks, edge, best };
  }, [rows, by]);

  const [picked, setPicked] = useState<string | null>(null);
  const on = points.find((p) => p.r.id === picked) ?? best[best.length - 1];
  if (!on) return <p className="empty">Not enough scored models with a {by === "date" ? "launch date" : "price"} yet.</p>;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W, py = ((e.clientY - box.top) / box.height) * H;
    let near = points[0], d = Infinity;
    for (const p of points) { const q = (p.x - px) ** 2 + (p.y - py) ** 2; if (q < d) { d = q; near = p; } }
    setPicked(near.r.id);
  };
  const right = on.x > W - 120;

  return (
    <figure className="chart">
      <a className="read" href={`#/model/${encodeURIComponent(on.r.id)}`}>
        <span>
          <strong>{on.r.name}</strong><br />
          <span className="muted small">{labels(on.r.lab)}, {by === "date" ? date(on.r.released) : `${money(on.r.price!)} per million tokens`}</span>
        </span>
        <span style={{ fontWeight: 700, fontSize: 22 }}>{score(on.r.score)}</span>
      </a>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={by === "date" ? "Score by launch date" : "Score by price"} onPointerDown={pick} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && pick(e)}>
        {[20, 40, 60, 80, 100].map((s) => {
          const y = T + ((100 - s) / 80) * (H - T - B);
          return <g key={s}><line className="grid" x1={L} x2={W - R} y1={y} y2={y} /><text x={L - 6} y={y + 4} textAnchor="end">{s}</text></g>;
        })}
        {xTicks.map((t) => <text key={t.x} x={t.x} y={H - 8} textAnchor="middle">{t.label}</text>)}
        <path className="edge" d={edge} />
        {points.map((p) => (
          <circle key={p.r.id} cx={p.x} cy={p.y} r={4} fill={p.r.standing === "ranked" ? "var(--bar)" : "var(--cloth)"} stroke={p.r.standing === "ranked" ? "var(--cloth)" : "var(--bar)"} strokeWidth={1.5} />
        ))}
        <circle cx={on.x} cy={on.y} r={7} fill="var(--indigo)" stroke="var(--cloth)" strokeWidth={2} />
        <text className="on" x={on.x + (right ? -11 : 11)} y={Math.max(12, on.y - 9)} textAnchor={right ? "end" : "start"}>{on.r.name}</text>
      </svg>
      <figcaption className="muted small" style={{ padding: "2px 12px 8px" }}>
        {by === "date" ? "The line is the best score so far." : "Up and to the left is better value. The line is the best score at each price."} Hollow dots are provisional. Tap to read one.
      </figcaption>
    </figure>
  );
}
