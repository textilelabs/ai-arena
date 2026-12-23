// Runs every hour on GitHub. Reads every source, rebuilds the data files in
// public/data, and never lets one broken source take the rest down: if a source
// fails, its last good data stays and the app says so.
//   npm run collect
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { BoardKey, HistoryFile, Lab, LeaderboardFile, LibraryModel, SourceStatus, StatusFile, Story, Video } from "../src/types";
import { BOARDS, fetchBoard, type ArenaBoard } from "./lib/arena";
import { fetchCardIntro, fetchHuggingFace, fetchOpenRouter } from "./lib/catalogue";
import { fetchEpoch } from "./lib/epoch";
import { Library } from "./lib/library";
import { Mentions } from "./lib/mentions";
import { labName } from "./lib/names";
import { buildStories, FEEDS, fetchFeed, fetchHackerNews, fetchPapers, HN, itemsFrom, PAPERS, type Item } from "./lib/news";
import { scoreAll } from "./lib/score";
import { CHANNEL, fetchVideos } from "./lib/videos";

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : resolve(HERE, "../public/data");
const now = new Date();
const today = now.toISOString().slice(0, 10);

const read = <T>(file: string, fallback: T): T => {
  const p = resolve(DATA, file);
  try {
    return existsSync(p) ? (JSON.parse(readFileSync(p, "utf-8")) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (file: string, data: unknown) => writeFileSync(resolve(DATA, file), JSON.stringify(data) + "\n");

const before = read<StatusFile | null>("status.json", null);
const sources: SourceStatus[] = [];

async function attempt<T>(name: string, what: string, url: string, run: () => Promise<T>, count: (t: T) => string): Promise<T | null> {
  try {
    const value = await run();
    sources.push({ name, what, url, ok: true, at: now.toISOString(), note: count(value) });
    console.log(`ok    ${name}: ${count(value)}`);
    return value;
  } catch (e) {
    const note = (e as Error).message.slice(0, 120);
    sources.push({ name, what, url, ok: false, at: before?.sources.find((s) => s.name === name)?.at ?? null, note });
    console.warn(`FAIL  ${name}: ${note}`);
    return null;
  }
}

async function main() {
  mkdirSync(DATA, { recursive: true });
  const oldModels = read<LibraryModel[]>("models.json", []);
  const oldBoards = read<LeaderboardFile | null>("leaderboard.json", null);
  const library = new Library(today);

  // --- models and scores ----------------------------------------------------
  const [openrouter, hf, epoch] = await Promise.all([
    attempt("OpenRouter", "New models, prices and context sizes", "https://openrouter.ai/models", fetchOpenRouter, (x) => `${x.length} models`),
    attempt("Hugging Face", "Trending open-weight releases", "https://huggingface.co/models", fetchHuggingFace, (x) => `${x.length} releases`),
    attempt("Epoch AI", "Benchmark results and the capability index", "https://epoch.ai/benchmarks", fetchEpoch, (x) => `${x.length} models, ${x.reduce((n, m) => n + m.results.length, 0)} results`),
  ]);
  const boards: ArenaBoard[] = [];
  const boardErrors: string[] = [];
  await attempt("Arena", "Human votes on chat, coding, agents, images and video", "https://arena.ai/leaderboard", async () => {
    // One at a time: it's a free public API.
    for (const b of BOARDS) {
      try {
        boards.push(await fetchBoard(b.key, b.config));
      } catch (e) {
        boardErrors.push(`${b.key}: ${(e as Error).message}`);
        const old = oldBoards?.boards.find((x) => x.key === b.key);
        if (old) boards.push({ key: b.key, published: old.published, rows: old.rows.map((r) => ({ name: r.as, org: r.lab, open: null, rating: r.rating, low: r.low, high: r.high, votes: r.votes, rank: r.rank })) });
      }
    }
    if (boardErrors.length) console.warn("      " + boardErrors.join("\n      "));
    if (boardErrors.length === BOARDS.length) throw new Error(boardErrors[0]);
    return boards;
  }, (x) => `${x.length - boardErrors.filter((e) => x.some((b) => e.startsWith(b.key + ":"))).length} of ${BOARDS.length} boards, newest ${x.map((b) => b.published ?? "").sort().pop() || "undated"}`);

  library.prime([
    ...oldModels.map((m) => m.name),
    ...(epoch ?? []).map((m) => m.name),
    ...[...(openrouter ?? []), ...(hf ?? [])].map((m) => m.name),
    ...boards.flatMap((b) => b.rows.map((r) => r.name)),
  ]);
  library.restore(oldModels);

  // Epoch first: its names are the cleanest, so they win for new entries.
  if (epoch) for (const m of epoch) library.addEpoch(m);
  else
    for (const m of oldModels)
      if (m.tests || m.results.length) library.addEpoch({ name: m.name, org: m.lab, country: null, released: m.released, open: m.open, index: m.tests, results: m.results });
  library.addListings(openrouter ?? []);
  library.addListings(hf ?? []);
  for (const b of boards) library.addBoard(b);

  // A sentence about any recent model that has none yet.
  const silent = library.all.filter((e) => !e.about && e.hf).sort((a, b) => (b.released ?? "").localeCompare(a.released ?? "")).slice(0, 25);
  await Promise.all(silent.map(async (e) => { e.about = await fetchCardIntro(e.hf!); }));

  const { overall, used } = scoreAll(library.all, today);
  const place = new Map(overall.map((r) => [r.id, r]));

  // --- arrows: compare with the ranking about a week ago --------------------
  const history = read<HistoryFile>("history.json", {});
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const days = Object.keys(history).sort();
  const base = days.filter((d) => d <= weekAgo).pop() ?? days.find((d) => d < today);
  if (base) {
    const then = new Map(history[base].map((id, i) => [id, i + 1]));
    for (const r of overall) if (r.rank != null && then.has(r.id)) r.move = then.get(r.id)! - r.rank;
  }
  history[today] = overall.filter((r) => r.rank != null).slice(0, 150).map((r) => r.id);
  for (const d of Object.keys(history).sort().slice(0, -60)) delete history[d];

  const leaderboard: LeaderboardFile = {
    overall: overall.map(({ onScale: _, ...r }) => r),
    used,
    boards: boards.map((b) => ({
      key: b.key,
      published: b.published,
      rows: b.rows.map((r) => {
        const e = library.find(r.name);
        return { id: e?.id ?? null, lab: e?.lab ?? "independent", as: r.name, rank: r.rank, rating: Math.round(r.rating * 10) / 10, low: Math.round(r.low * 10) / 10, high: Math.round(r.high * 10) / 10, votes: r.votes };
      }),
    })),
  };

  const models: LibraryModel[] = library.all
    .map((e): LibraryModel => {
      const p = place.get(e.id);
      return {
        id: e.id, name: e.name, lab: e.lab, released: e.released, open: e.open, about: e.about, context: e.context,
        priceIn: e.priceIn, priceOut: e.priceOut, sees: e.sees, makes: e.makes, links: e.links,
        score: p?.score ?? null, rank: p?.rank ?? null, standing: p?.standing ?? null,
        tests: e.tests && { ...e.tests, value: r1(e.tests.value), low: e.tests.low && r1(e.tests.low), high: e.tests.high && r1(e.tests.high) },
        boards: e.boards as Partial<Record<BoardKey, LibraryModel["boards"][BoardKey]>> as LibraryModel["boards"],
        results: e.results.sort((a, b) => a.test.localeCompare(b.test)), seen: e.seen,
      };
    })
    .sort((a, b) => (b.released ?? "").localeCompare(a.released ?? "") || a.name.localeCompare(b.name));

  // --- labs -----------------------------------------------------------------
  const blurbs = JSON.parse(readFileSync(resolve(HERE, "labs.json"), "utf-8")) as Record<string, string>;
  const byLab = new Map<string, typeof library.all>();
  for (const e of library.all) byLab.set(e.lab, [...(byLab.get(e.lab) ?? []), e]);
  const labs: Lab[] = [...byLab].map(([key, list]) => {
    const dated = list.filter((e) => e.released).sort((a, b) => b.released!.localeCompare(a.released!));
    const best = overall.find((r) => r.lab === key) ?? null;
    return {
      key,
      name: labName(key, list.map((e) => e.labRaw).find((n) => /[A-Z]/.test(n)) ?? list[0].labRaw),
      about: blurbs[key] ?? null,
      country: list.find((e) => e.country)?.country ?? null,
      models: list.length,
      latest: dated[0] ? { id: dated[0].id, name: dated[0].name, released: dated[0].released! } : null,
      best: best && { id: best.id, name: best.name, rank: best.rank, score: best.score },
    };
  });
  labs.sort((a, b) => (b.best?.score ?? -1) - (a.best?.score ?? -1) || b.models - a.models);

  // --- news and videos ------------------------------------------------------
  const mentions = new Mentions(library.all);
  const fresh: Item[] = [];
  await Promise.all([
    ...FEEDS.map(async (f) => {
      const items = await attempt(f.source, f.kind === "lab" ? "Official announcements" : "AI news", new URL(f.urls[0]).origin.replace("https://raw.githubusercontent.com", "https://github.com/Olshansk/rss-feeds"), () => fetchFeed(f), (x) => `${x.length} posts`);
      if (items) fresh.push(...items);
    }),
    attempt(PAPERS, "Research people are upvoting", "https://huggingface.co/papers", fetchPapers, (x) => `${x.length} papers`).then((x) => x && fresh.push(...x)),
    attempt(HN, "What developers are discussing", "https://news.ycombinator.com", fetchHackerNews, (x) => `${x.length} threads`).then((x) => x && fresh.push(...x)),
  ]);
  const stories = buildStories([...fresh, ...itemsFrom(read<Story[]>("news.json", []))], library.all, mentions);

  const newVideos = await attempt(CHANNEL.name, "New videos and their chapters", "https://www.youtube.com/@intheworldofai", () => fetchVideos(mentions), (x) => `${x.length} recent videos`);
  const videos = new Map(read<Video[]>("videos.json", []).map((v) => [v.id, v]));
  for (const v of newVideos ?? []) videos.set(v.id, v);

  // --- save -----------------------------------------------------------------
  const status: StatusFile = {
    updated: now.toISOString(),
    models: models.length,
    ranked: overall.filter((r) => r.standing === "ranked").length,
    provisional: overall.filter((r) => r.standing === "provisional").length,
    results: models.reduce((n, m) => n + m.results.length, 0),
    sources: sources.sort((a, b) => Number(a.ok) - Number(b.ok) || a.name.localeCompare(b.name)),
  };
  write("models.json", models);
  write("leaderboard.json", leaderboard);
  write("labs.json", labs);
  write("news.json", stories);
  write("videos.json", [...videos.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 120));
  write("history.json", history);
  write("status.json", status);
  console.log(`\n${status.models} models, ${status.ranked} ranked, ${status.provisional} provisional, ${stories.length} stories, ${videos.size} videos. ${sources.filter((s) => s.ok).length}/${sources.length} sources answered.`);
}

const r1 = (n: number) => Math.round(n * 10) / 10;

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
