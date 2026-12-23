// Every lab gets its own woven cloth instead of a logo. Dye and stripe widths
// come from the lab's name, so a lab always looks the same everywhere.
import { memo, type CSSProperties } from "react";

// Hand-picked dyes for the labs you see most: base, stripe, thread.
const DYES: Record<string, [string, string, string]> = {
  openai: ["#1d6f5c", "#0f4a3e", "#cfe6d8"],
  anthropic: ["#a9492f", "#6f2a1c", "#f0cdb4"],
  google: ["#2b5bb8", "#e0b02c", "#dce7fb"],
  meta: ["#5b45c4", "#2f2380", "#cfc8f5"],
  xai: ["#4b515c", "#23262d", "#e4e6ea"],
  deepseek: ["#24408f", "#7fa4ea", "#eef3ff"],
  alibaba: ["#d1691f", "#7b2f8c", "#fbe0c4"],
  moonshot: ["#27305a", "#8f9ad0", "#f3e9b8"],
  zhipu: ["#2c7fa3", "#143f57", "#cdeaf2"],
  mistral: ["#e09a1f", "#b63a22", "#fff0c9"],
  minimax: ["#b8326a", "#5d1637", "#f9cfe0"],
  nvidia: ["#6a8f1f", "#33470e", "#e6f1c4"],
  xiaomi: ["#d4582c", "#2f3340", "#fbdccd"],
  tencent: ["#2f73cc", "#0e2f63", "#d6f0ea"],
  microsoft: ["#3b7d8c", "#c6582f", "#e8edc9"],
  amazon: ["#35506b", "#e39a35", "#dfe7ee"],
  bytedance: ["#3a56c9", "#22b1a5", "#e1e6fa"],
  baidu: ["#3f48b0", "#c33a3a", "#dfe1f7"],
  cohere: ["#5c7a63", "#d9775f", "#efe3d8"],
};

const cache = new Map<string, CSSProperties>();

function cloth(key: string): CSSProperties {
  const hit = cache.get(key);
  if (hit) return hit;
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const next = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0), h / 2 ** 32);
  const hue = Math.round(next() * 360);
  const [base, stripe, thread] = DYES[key] ?? [`hsl(${hue} 38% 42%)`, `hsl(${(hue + 40 + next() * 120) % 360} 40% 26%)`, `hsl(${hue} 45% 86%)`];
  const a = 3 + Math.floor(next() * 5);
  const b = a + 3 + Math.floor(next() * 6);
  const c = b + 1 + Math.floor(next() * 2);
  const d = c + 2 + Math.floor(next() * 4);
  const end = d + 3 + Math.floor(next() * 5);
  const sett = (dir: string) =>
    `repeating-linear-gradient(${dir}, transparent 0 ${a}px, color-mix(in srgb, ${stripe} 62%, transparent) ${a}px ${b}px, transparent ${b}px ${c}px, color-mix(in srgb, ${thread} 70%, transparent) ${c}px ${c + 1}px, transparent ${c + 1}px ${end}px)`;
  const style = {
    "--w1": base,
    backgroundImage: `repeating-linear-gradient(45deg, rgba(255,255,255,.13) 0 1px, transparent 1px 3px), ${sett("0deg")}, ${sett("90deg")}`,
  } as CSSProperties;
  cache.set(key, style);
  return style;
}

export const Weave = memo(({ lab, size }: { lab: string | null; size?: "big" | "band" }) => (
  <span className={`weave ${size ?? ""}`} style={cloth(lab ?? "press")} aria-hidden="true" />
));
