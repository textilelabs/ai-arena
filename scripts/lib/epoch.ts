// Epoch AI's benchmarking data (CC BY 4.0): one public zip, refreshed daily.
// It holds the published index, every raw test result, and the fitted
// difficulty of each test, which lets us place a model Epoch hasn't indexed yet.
import { unzipSync, strFromU8 } from "fflate";
import type { TestResult } from "../../src/types";
import { getBytes } from "./http";

export const EPOCH_URL = "https://epoch.ai/data/benchmark_data.zip";

export interface EpochModel {
  name: string;
  org: string;
  country: string | null;
  released: string | null;
  open: boolean | null;
  index: TestResult | null;
  results: { test: string; value: number }[];
}

type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() ?? [];
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

const num = (v: string | undefined): number | null => {
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const MIN_TESTS = 4;

/**
 * Epoch models each test as score = sigmoid(slope × (ability − difficulty)).
 * Holding its published slopes and difficulties fixed, find the ability that
 * best explains this model's results, with a 90% range.
 */
export function placeOnIndex(obs: { p: number; difficulty: number; slope: number }[]) {
  const at = (t: number) => {
    let ll = -0.02 * ((t - 140) / 40) ** 2;
    for (const { p, difficulty, slope } of obs) {
      const q = Math.min(1 - 1e-4, Math.max(1e-4, 1 / (1 + Math.exp(-slope * (t - difficulty)))));
      ll += p * Math.log(q) + (1 - p) * Math.log(1 - q);
    }
    return ll;
  };
  let best = 50;
  for (let t = 50; t <= 230; t += 0.1) if (at(t) > at(best)) best = t;
  // Spread of results around the fitted curve, turned into a standard error.
  let info = 0;
  let chi = 0;
  for (const { p, difficulty, slope } of obs) {
    const q = Math.min(1 - 1e-4, Math.max(1e-4, 1 / (1 + Math.exp(-slope * (best - difficulty)))));
    info += slope ** 2 * q * (1 - q);
    chi += (p - q) ** 2 / (q * (1 - q));
  }
  const spread = Math.max(0.02, chi / Math.max(1, obs.length - 1));
  const se = Math.min(15, Math.sqrt(spread / Math.max(info, 1e-9)));
  return { value: best, low: best - 1.645 * se, high: best + 1.645 * se };
}

export async function fetchEpoch(): Promise<EpochModel[]> {
  const files = unzipSync(new Uint8Array(await getBytes(EPOCH_URL)));
  const read = (name: string): Row[] => {
    const path = Object.keys(files).find((f) => f === name || f.endsWith("/" + name));
    return path ? parseCsv(strFromU8(files[path])) : [];
  };

  const meta = read("model_metadata.csv").filter((r) => r.model_group);
  const index = read("eci_scores.csv");
  const tests = read("benchmark_metadata.csv");
  const curves = new Map(
    read("edi_scores.csv").map((r) => [
      r.benchmark_name,
      { difficulty: num(r.edi), slope: num(r.estimated_slope_scaled) },
    ]),
  );
  if (!meta.length || !index.length || !tests.length) throw new Error("Epoch file layout changed");

  const groupOf = new Map(meta.filter((r) => r.model_version).map((r) => [r.model_version.trim(), r.model_group]));
  const models = new Map<string, EpochModel>();
  for (const r of meta) {
    const prev = models.get(r.model_group);
    if (!prev) {
      models.set(r.model_group, {
        name: r.model_group,
        org: r.organization,
        country: r.country || null,
        released: r.date || null,
        open: r.accessibility ? /^open/i.test(r.accessibility) : null,
        index: null,
        results: [],
      });
    } else {
      prev.org ||= r.organization;
      prev.country ||= r.country || null;
      prev.released ||= r.date || null;
      prev.open ??= r.accessibility ? /^open/i.test(r.accessibility) : null;
    }
  }

  // Raw results: best effort setting per model and test, put on a 0–1 scale.
  const forIndex = new Map<string, { p: number; difficulty: number; slope: number }[]>();
  for (const t of tests) {
    if (!t.source_file || !t.score_column) continue;
    const scale = num(t.scale) ?? 1;
    const floor = num(t.random_baseline) ?? 0;
    const ceiling = num(t.score_ceiling) ?? 1;
    const best = new Map<string, number>();
    for (const r of read(t.source_file)) {
      const group = groupOf.get((r["Model version"] ?? "").trim());
      const raw = num(r[t.score_column]);
      if (!group || raw == null) continue;
      const v = raw * scale;
      if (v < 0 || v > 1.0001) continue; // not a 0–1 score after scaling: skip rather than guess
      if (v > (best.get(group) ?? -1)) best.set(group, v);
    }
    const curve = curves.get(t.benchmark);
    for (const [group, v] of best) {
      models.get(group)?.results.push({ test: t.benchmark, value: Math.round(v * 1e4) / 1e4 });
      if (t.in_eci === "True" && !t.superseded_by && curve?.difficulty != null && curve.slope != null) {
        const p = Math.min(1, Math.max(0, (v - floor) / (ceiling - floor)));
        const list = forIndex.get(group) ?? [];
        list.push({ p, difficulty: curve.difficulty, slope: curve.slope });
        forIndex.set(group, list);
      }
    }
  }

  for (const r of index) {
    const value = num(r.eci);
    if (value == null) continue;
    let m = models.get(r.Model);
    if (!m) {
      m = { name: r.Model, org: r.Organization, country: r["Country (of organization)"] || null, released: r.date || null, open: null, index: null, results: [] };
      models.set(r.Model, m);
    }
    if (r["Accessibility group"]) m.open = /open/i.test(r["Accessibility group"]);
    m.index = {
      value,
      low: num(r.eci_ci_low),
      high: num(r.eci_ci_high),
      tests: forIndex.get(r.Model)?.length ?? m.results.length,
      estimated: false,
    };
  }
  for (const [group, obs] of forIndex) {
    const m = models.get(group)!;
    if (m.index || obs.length < MIN_TESTS) continue;
    m.index = { ...placeOnIndex(obs), tests: obs.length, estimated: true };
  }

  return [...models.values()].filter((m) => m.index || m.results.length);
}
