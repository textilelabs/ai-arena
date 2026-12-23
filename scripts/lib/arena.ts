// Arena's human-vote leaderboards (CC BY 4.0), read from its public dataset on
// Hugging Face. No key: the dataset viewer API is open.
import type { BoardKey } from "../../src/types";
import { getJson } from "./http";

export interface ArenaRow {
  name: string;
  org: string;
  open: boolean | null;
  rating: number;
  low: number;
  high: number;
  votes: number | null;
  rank: number;
}
export interface ArenaBoard {
  key: BoardKey;
  published: string | null;
  rows: ArenaRow[];
}

// Style control removes the advantage of long, heavily formatted answers.
export const BOARDS: { key: BoardKey; config: string }[] = [
  { key: "text", config: "text_style_control" },
  { key: "webdev", config: "webdev" },
  { key: "agent", config: "agent_capability" },
  { key: "vision", config: "vision_style_control" },
  { key: "search", config: "search_style_control" },
  { key: "document", config: "document_style_control" },
  { key: "text_to_image", config: "text_to_image" },
  { key: "image_edit", config: "image_edit" },
  { key: "text_to_video", config: "text_to_video" },
  { key: "image_to_video", config: "image_to_video" },
];

const API = "https://datasets-server.huggingface.co/filter?dataset=lmarena-ai/leaderboard-dataset&split=latest";
const PAGE = 100;

interface Page {
  rows: { row: Record<string, unknown> }[];
  num_rows_total: number;
}

const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export async function fetchBoard(key: BoardKey, config: string): Promise<ArenaBoard> {
  const where = encodeURIComponent(`"category"='overall'`);
  const order = encodeURIComponent(`"rank"`);
  const rows: ArenaRow[] = [];
  let published: string | null = null;
  let total = Infinity;
  for (let offset = 0; offset < total && offset < 1000; offset += PAGE) {
    const page = await getJson<Page>(`${API}&config=${config}&where=${where}&orderby=${order}&offset=${offset}&length=${PAGE}`);
    if (!Array.isArray(page.rows)) throw new Error("unexpected answer");
    total = page.num_rows_total ?? 0;
    for (const { row } of page.rows) {
      // Vote boards use rating*, the agent board uses index_score*.
      const rating = n(row.rating) ?? n(row.index_score);
      const rank = n(row.rank);
      if (rating == null || rank == null || typeof row.model_name !== "string" || !row.model_name.trim()) continue;
      published ??= typeof row.leaderboard_publish_date === "string" ? row.leaderboard_publish_date : null;
      rows.push({
        name: row.model_name,
        org: String(row.organization ?? ""),
        open: row.license ? !/^propriet/i.test(String(row.license)) : null,
        rating,
        low: n(row.rating_lower) ?? n(row.index_score_ci_lower) ?? rating,
        high: n(row.rating_upper) ?? n(row.index_score_ci_upper) ?? rating,
        votes: n(row.vote_count) ?? n(row.session_count),
        rank,
      });
    }
    if (!page.rows.length) break;
  }
  if (rows.length < 5) throw new Error(`only ${rows.length} rows`);
  return { key, published, rows };
}
