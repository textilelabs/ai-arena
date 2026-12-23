import type { BoardKey } from "../types";

const DAY = 86_400_000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function ago(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (m < 2) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? "an hour ago" : `${h} hours ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export function dayName(iso: string): string {
  const d = new Date(iso);
  const gap = Math.round((midnight(new Date()) - midnight(d)) / DAY);
  if (gap <= 0) return "Today";
  if (gap === 1) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

export function since(ms: number): string {
  const d = new Date(ms);
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const gap = Math.round((midnight(new Date()) - midnight(d)) / DAY);
  if (gap <= 0) return `${time} today`;
  if (gap === 1) return `${time} yesterday`;
  if (gap < 7) return d.toLocaleDateString("en-GB", { weekday: "long" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

export const date = (iso: string | null, year = true) =>
  iso ? new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }) : "Date unknown";

export const compact = (n: number) => new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n).toUpperCase();
export const count = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
export const money = (n: number) => `$${n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(2).replace(/\.00$/, "") : n.toFixed(3).replace(/0+$/, "")}`;
export const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};
export const score = (n: number) => (n >= 99.95 ? "100" : n.toFixed(1));

export const BOARD_NAMES: Record<BoardKey, { tab: string; what: string }> = {
  text: { tab: "Chat", what: "People compare two anonymous answers and pick the better one. Formatting tricks are cancelled out." },
  webdev: { tab: "Coding", what: "People pick the better of two web apps built from the same prompt." },
  agent: { tab: "Agents", what: "How well models finish multi-step jobs using tools, from real sessions." },
  vision: { tab: "Vision", what: "Questions about images." },
  search: { tab: "Search", what: "Answers that needed looking things up on the web." },
  document: { tab: "Documents", what: "Questions about PDFs and long files." },
  text_to_image: { tab: "Images", what: "Making a picture from a written prompt." },
  image_edit: { tab: "Image editing", what: "Changing an existing picture as asked." },
  text_to_video: { tab: "Video", what: "Making a clip from a written prompt." },
  image_to_video: { tab: "Image to video", what: "Bringing a still picture to life." },
};
