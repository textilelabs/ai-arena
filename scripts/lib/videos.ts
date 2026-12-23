// WorldofAI's uploads, from YouTube's own public feed. His descriptions carry a
// timestamped chapter list, which becomes tap-to-jump topics in the app.
import { XMLParser } from "fast-xml-parser";
import type { Video } from "../../src/types";
import { getText } from "./http";
import type { Mentions } from "./mentions";

export const CHANNEL = { name: "WorldofAI", id: "UC2WmuBuFq6gL08QYG-JjXKw" };
const URL_ = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL.id}`;

// Ads and bookends aren't topics.
const FLUFF = /sponsor|insider|\bskool\b|^intro(duction)?$|final thoughts|conclusion|^outro|free credits|gpu credits/i;

export function chaptersFrom(description: string): Video["chapters"] {
  const out: Video["chapters"] = [];
  for (const line of description.split(/\r?\n/)) {
    const m = line.trim().match(/^[-–•\s]*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s*[-–:|]?\s+(.{3,120})$/);
    if (!m) continue;
    const label = m[4].replace(/\s+/g, " ").trim();
    if (FLUFF.test(label)) continue;
    out.push({ t: Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]), label });
  }
  return out;
}

export async function fetchVideos(mentions: Mentions): Promise<Video[]> {
  const doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", processEntities: true, htmlEntities: true, trimValues: true }).parse(await getText(URL_)) as any;
  const entries = ([] as any[]).concat(doc.feed?.entry ?? []);
  if (!entries.length) throw new Error("no videos in feed");
  return entries.map((e) => {
    const group = e["media:group"] ?? {};
    const chapters = chaptersFrom(String(group["media:description"] ?? ""));
    const title = String(e.title);
    return {
      id: String(e["yt:videoId"]),
      title,
      at: new Date(String(e.published)).toISOString(),
      views: Number(group["media:community"]?.["media:statistics"]?.["@views"]) || null,
      chapters,
      models: mentions.in([title, ...chapters.map((c) => c.label)].join(" . ")),
    };
  });
}
