// The overall score. No model or lab gets special treatment anywhere in here:
// names are never looked at, only results.
//
//   Half comes from tests  — Epoch's index, built from ~50 benchmarks.
//   Half comes from people — Arena votes on chat, coding and agent work.
//
// The two use different scales, so each Arena board is first lined up with
// Epoch's scale using the models that appear on both. A model needs both halves
// to get a rank; with only one it is listed as provisional.
import type { BoardKey, LeaderboardFile, Ranked } from "../../src/types";
import type { Entry } from "./library";

const VOTE_WEIGHTS: Partial<Record<BoardKey, number>> = { text: 0.4, webdev: 0.3, agent: 0.3 };
const MIN_OVERLAP = 12;
const MIN_AGREEMENT = 0.5;

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const sd = (x: number[]) => {
  const m = mean(x);
  return Math.sqrt(mean(x.map((v) => (v - m) ** 2)));
};
const median = (x: number[]) => {
  const s = [...x].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

export interface Scored extends Ranked {
  onScale: number;
}

export function scoreAll(entries: Entry[], today: string): { overall: Scored[]; used: LeaderboardFile["used"] } {
  const cutoff = new Date(Date.parse(today) - 730 * 86_400_000).toISOString().slice(0, 10);
  const used: LeaderboardFile["used"] = [];
  const convert = new Map<BoardKey, (rating: number) => number>();

  for (const [key, weight] of Object.entries(VOTE_WEIGHTS) as [BoardKey, number][]) {
    const both = entries.filter((e) => e.boards[key] && e.tests && !e.tests.estimated && (e.released ?? "") >= cutoff);
    if (both.length < MIN_OVERLAP) continue;
    const a = both.map((e) => e.boards[key]!.rating);
    const t = both.map((e) => e.tests!.value);
    const [ma, sa, mt, st] = [mean(a), sd(a), mean(t), sd(t)];
    const agreement = mean(a.map((v, i) => (v - ma) * (t[i] - mt))) / (sa * st);
    if (!(agreement >= MIN_AGREEMENT)) continue;
    convert.set(key, (r) => mt + ((r - ma) / sa) * st);
    used.push({ key, weight, agreement: Math.round(agreement * 100) / 100, overlap: both.length });
  }

  const rows: { e: Entry; onScale: number; tests: number | null; votes: number | null }[] = [];
  for (const e of entries) {
    if (e.makes !== "text") continue;
    let sum = 0;
    let weight = 0;
    for (const { key, weight: w } of used) {
      const b = e.boards[key];
      if (!b) continue;
      sum += convert.get(key)!(b.rating) * w;
      weight += w;
    }
    const votes = weight ? sum / weight : null;
    const tests = e.tests?.value ?? null;
    if (votes == null && tests == null) continue;
    rows.push({ e, tests, votes, onScale: votes != null && tests != null ? (votes + tests) / 2 : (votes ?? tests)! });
  }
  rows.sort((a, b) => b.onScale - a.onScale || a.e.name.localeCompare(b.e.name));

  const recent = rows.filter((r) => r.tests != null && r.votes != null && (r.e.released ?? "") >= cutoff);
  const top = rows[0]?.onScale ?? 1;
  const mid = recent.length ? median(recent.map((r) => r.onScale)) : top - 50;
  const to100 = (v: number) => Math.min(100, Math.max(0, round1(50 + (50 * (v - mid)) / (top - mid || 1))));

  let rank = 0;
  const overall: Scored[] = rows.map(({ e, onScale, tests, votes }) => {
    const full = tests != null && votes != null;
    return {
      id: e.id, name: e.name, lab: e.lab, released: e.released, open: e.open,
      score: to100(onScale),
      standing: full ? "ranked" : "provisional",
      rank: full ? ++rank : null,
      move: null,
      tests: tests == null ? null : to100(tests),
      votes: votes == null ? null : to100(votes),
      price: e.priceIn != null && e.priceOut != null ? Math.round(((3 * e.priceIn + e.priceOut) / 4) * 1000) / 1000 : null,
      onScale,
    };
  });
  return { overall, used };
}
