// Shapes of the JSON files the collector writes and the app reads.

export type BoardKey =
  | "text"
  | "webdev"
  | "agent"
  | "vision"
  | "search"
  | "document"
  | "text_to_image"
  | "image_edit"
  | "text_to_video"
  | "image_to_video";

/** A model's place on one Arena board. */
export interface BoardResult {
  rank: number;
  rating: number;
  low: number;
  high: number;
  votes: number | null;
  /** The exact entry on the board, e.g. "GPT-6.3 Astra (Max)". */
  as: string;
}

/** Position on Epoch's capability scale. */
export interface TestResult {
  value: number;
  low: number | null;
  high: number | null;
  /** How many of Epoch's index tests this model has a result on. */
  tests: number;
  /** True when Epoch hasn't published an index score yet and we worked it out from its raw tests. */
  estimated: boolean;
}

export type Standing = "ranked" | "provisional";

/** One row of the overall leaderboard. */
export interface Ranked {
  id: string;
  name: string;
  lab: string;
  released: string | null;
  open: boolean | null;
  /** 0–100. 100 is the best model right now, 50 is the middle of the board. */
  score: number;
  standing: Standing;
  /** Only ranked models get a number. */
  rank: number | null;
  /** Places gained (+) or lost (−) against a week ago. null when it wasn't ranked then. */
  move: number | null;
  tests: number | null;
  votes: number | null;
  /** $ per million tokens, blended 3 parts in to 1 part out. */
  price: number | null;
}

export interface BoardRow extends BoardResult {
  /** Library id when the entry matches a model we track. */
  id: string | null;
  lab: string;
}

export interface Board {
  key: BoardKey;
  published: string | null;
  rows: BoardRow[];
}

export interface LeaderboardFile {
  overall: Ranked[];
  boards: Board[];
  /** Which Arena boards count towards the overall score, and how well each agrees with the tests. */
  used: { key: BoardKey; weight: number; agreement: number; overlap: number }[];
}

export interface LibraryModel {
  id: string;
  name: string;
  lab: string;
  released: string | null;
  open: boolean | null;
  about: string | null;
  context: number | null;
  priceIn: number | null;
  priceOut: number | null;
  sees: boolean;
  makes: "text" | "image" | "video" | "audio";
  links: { label: string; url: string }[];
  score: number | null;
  rank: number | null;
  standing: Standing | null;
  tests: TestResult | null;
  boards: Partial<Record<BoardKey, BoardResult>>;
  /** Individual test results from Epoch, best effort setting per test, 0–1. */
  results: { test: string; value: number }[];
  /** Day this app first saw the model. */
  seen: string;
}

export interface Lab {
  key: string;
  name: string;
  about: string | null;
  country: string | null;
  models: number;
  latest: { id: string; name: string; released: string } | null;
  best: { id: string; name: string; rank: number | null; score: number } | null;
}

export type NewsKind = "release" | "lab" | "press" | "research" | "talk";

export interface NewsLink {
  source: string;
  title: string;
  url: string;
  at: string;
}

export interface Story {
  id: string;
  kind: NewsKind;
  title: string;
  url: string;
  source: string;
  at: string;
  note: string | null;
  lab: string | null;
  /** Library id, for release stories. */
  model: string | null;
  /** Other outlets covering the same thing. */
  also: NewsLink[];
  /** Higher = more independent sources and attention. */
  heat: number;
}

export interface Video {
  id: string;
  title: string;
  at: string;
  views: number | null;
  chapters: { t: number; label: string }[];
  /** Library ids of models named in the title or chapters. */
  models: string[];
}

export interface SourceStatus {
  name: string;
  what: string;
  url: string;
  ok: boolean;
  /** Last time this source answered. */
  at: string | null;
  note: string | null;
}

export interface StatusFile {
  updated: string;
  models: number;
  ranked: number;
  provisional: number;
  results: number;
  sources: SourceStatus[];
}

/** Daily snapshots of the ranking, used for the up/down arrows. */
export type HistoryFile = Record<string, string[]>;
