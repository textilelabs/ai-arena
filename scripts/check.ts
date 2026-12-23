// Last gate before a new version goes live. If anything here fails, the deploy
// stops and the site keeps showing the previous good version.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { LeaderboardFile, LibraryModel, StatusFile, Story } from "../src/types";

const DATA = resolve(process.env.DATA_DIR ?? "public/data");
const read = <T>(f: string) => JSON.parse(readFileSync(resolve(DATA, f), "utf-8")) as T;
const problems: string[] = [];
const must = (ok: boolean, what: string) => { if (!ok) problems.push(what); };

const models = read<LibraryModel[]>("models.json");
const board = read<LeaderboardFile>("leaderboard.json");
const news = read<Story[]>("news.json");
const status = read<StatusFile>("status.json");

must(models.length >= 300, `only ${models.length} models in the library`);
must(new Set(models.map((m) => m.id)).size === models.length, "two models share an id");
must(board.overall.length >= 100, `only ${board.overall.length} models scored`);
must(board.overall.every((r) => Number.isFinite(r.score) && r.score >= 0 && r.score <= 100), "a score is outside 0–100");
must(board.overall.every((r, i, a) => i === 0 || a[i - 1].score >= r.score), "leaderboard is out of order");
const ranks = board.overall.filter((r) => r.rank != null).map((r) => r.rank);
must(ranks.every((r, i) => r === i + 1), "rank numbers skip or repeat");
must(board.overall.every((r) => (r.standing === "ranked") === (r.tests != null && r.votes != null)), "a model is ranked without both halves of its score");
must(news.every((s) => /^(https?:|#\/)/.test(s.url)), "a story has a bad link");
must(status.sources.filter((s) => s.ok).length >= 5, "fewer than 5 sources answered");

if (problems.length) {
  console.error("Not publishing:\n - " + problems.join("\n - "));
  process.exit(1);
}
console.log(`Checks passed. Top five: ${board.overall.slice(0, 5).map((r) => `${r.name} ${r.score}${r.rank ? "" : " (provisional)"}`).join(", ")}`);
