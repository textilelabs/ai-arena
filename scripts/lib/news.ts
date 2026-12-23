// Headlines from the labs, the press, research and Hacker News, grouped so one
// event is one story. Only headlines, links and a short note are kept.
import { XMLParser } from "fast-xml-parser";
import type { NewsKind, NewsLink, Story } from "../../src/types";
import { getJson, getText } from "./http";
import { brief } from "./catalogue";
import type { Entry } from "./library";
import type { Mentions } from "./mentions";
import { labName } from "./names";

export interface Item extends NewsLink {
  kind: NewsKind;
  lab: string | null;
  note: string | null;
  /** Upvotes or points, where the source has them. */
  points: number;
}

interface Feed {
  source: string;
  kind: NewsKind;
  lab?: string;
  urls: string[]; // tried in order
  /** General outlets: keep only AI headlines. */
  filter?: boolean;
}

// Labs with no feed of their own are covered by the open rss-feeds project.
const MIRROR = "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_";
export const FEEDS: Feed[] = [
  { source: "OpenAI", kind: "lab", lab: "openai", urls: ["https://openai.com/news/rss.xml", `${MIRROR}openai_main.xml`] },
  { source: "Anthropic", kind: "lab", lab: "anthropic", urls: [`${MIRROR}anthropic_news.xml`] },
  { source: "Anthropic research", kind: "lab", lab: "anthropic", urls: [`${MIRROR}anthropic_research.xml`] },
  { source: "Google DeepMind", kind: "lab", lab: "google", urls: ["https://deepmind.google/blog/rss.xml"] },
  { source: "Google", kind: "lab", lab: "google", urls: ["https://blog.google/technology/ai/rss/", `${MIRROR}google_ai.xml`] },
  { source: "Meta", kind: "lab", lab: "meta", urls: [`${MIRROR}meta_ai.xml`] },
  { source: "Mistral", kind: "lab", lab: "mistral", urls: [`${MIRROR}mistral.xml`] },
  { source: "xAI", kind: "lab", lab: "xai", urls: [`${MIRROR}xainews.xml`] },
  { source: "Cohere", kind: "lab", lab: "cohere", urls: [`${MIRROR}cohere.xml`] },
  { source: "Hugging Face blog", kind: "lab", lab: "huggingface", urls: ["https://huggingface.co/blog/feed.xml"] },
  { source: "NVIDIA", kind: "lab", lab: "nvidia", urls: ["https://blogs.nvidia.com/feed/"], filter: true },
  { source: "The Decoder", kind: "press", urls: ["https://the-decoder.com/feed/"] },
  { source: "TechCrunch", kind: "press", urls: ["https://techcrunch.com/category/artificial-intelligence/feed/"] },
  { source: "The Verge", kind: "press", urls: ["https://www.theverge.com/rss/ai-artificial-intelligence/index.xml"] },
  { source: "MIT Technology Review", kind: "press", urls: ["https://www.technologyreview.com/topic/artificial-intelligence/feed"] },
  { source: "VentureBeat", kind: "press", urls: ["https://venturebeat.com/category/ai/feed/", "https://venturebeat.com/feed/"], filter: true },
  { source: "Simon Willison", kind: "press", urls: ["https://simonwillison.net/atom/entries/"], filter: true },
];
export const PAPERS = "Hugging Face papers";
export const HN = "Hacker News";
const KIND = new Map<string, { kind: NewsKind; lab: string | null }>([
  ...FEEDS.map((f) => [f.source, { kind: f.kind, lab: f.lab ?? null }] as const),
  [PAPERS, { kind: "research", lab: null }],
  [HN, { kind: "talk", lab: null }],
]);

const KEEP_DAYS = 30;
const ABOUT_AI =
  /\b(ai|a\.i\.|agi|llms?|gpt|chatgpt|claude|gemini|gemma|llama|mistral|qwen|deepseek|kimi|grok|copilot|openai|anthropic|deepmind|hugging ?face|nvidia|cuda|gpus?|machine learning|neural|transformers?|diffusion|language models?|chatbots?|inference|fine-?tun\w*|open[- ]weights?|agentic|prompt injection|alignment)\b/i;

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", processEntities: true, htmlEntities: true, trimValues: true });
const list = <T>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "object") return str((v as Record<string, unknown>)["#text"]);
  return String(v);
};
const decode = (s: string) =>
  s.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

export function cleanUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|ref$|ref_|source$|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

const iso = (s: string): string | null => {
  const t = Date.parse(s);
  // Drop undated items and anything stamped in the future.
  return Number.isFinite(t) && t < Date.now() + 36e5 ? new Date(Math.min(t, Date.now())).toISOString() : null;
};

export function parseFeed(text: string, feed: Feed): Item[] {
  const doc = xml.parse(text) as Record<string, any>;
  const raw = [...list(doc.rss?.channel?.item), ...list(doc.feed?.entry), ...list(doc["rdf:RDF"]?.item)];
  if (!raw.length) throw new Error("no items");
  const out: Item[] = [];
  for (const r of raw) {
    const title = decode(str(r.title));
    const links = list<any>(r.link);
    const atom = links.find((l) => typeof l === "object" && (!l["@rel"] || l["@rel"] === "alternate"))?.["@href"];
    const url = cleanUrl(str(atom ?? links[0] ?? r.guid));
    const at = iso(str(r.pubDate ?? r.published ?? r.updated ?? r["dc:date"]));
    if (!title || !url || !at) continue;
    if (feed.filter && !ABOUT_AI.test(title)) continue;
    const note = feed.kind === "lab" ? brief(decode(str(r.description ?? r.summary)), 160) : null;
    out.push({ source: feed.source, kind: feed.kind, lab: feed.lab ?? null, title, url, at, note: note === title ? null : note, points: 0 });
  }
  return out;
}

export async function fetchFeed(feed: Feed): Promise<Item[]> {
  let last: unknown;
  for (const url of feed.urls) {
    try {
      return parseFeed(await getText(url), feed);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export async function fetchPapers(): Promise<Item[]> {
  const rows = await getJson<any[]>("https://huggingface.co/api/daily_papers?limit=100");
  return rows
    .map((r): Item | null => {
      const p = r.paper ?? r;
      const at = iso(String(r.submittedOnDailyAt ?? r.publishedAt ?? p.submittedOnDailyAt ?? p.publishedAt ?? ""));
      const title = decode(String(p.title ?? r.title ?? ""));
      if (!p.id || !title || !at) return null;
      return { source: PAPERS, kind: "research", lab: null, title, url: `https://huggingface.co/papers/${p.id}`, at, note: brief(p.ai_summary ?? p.summary, 180), points: Number(p.upvotes ?? 0) };
    })
    .filter((x): x is Item => !!x && x.points >= 15);
}

export async function fetchHackerNews(): Promise<Item[]> {
  const since = Math.floor(Date.now() / 1000) - 4 * 86400;
  const filters = encodeURIComponent(`points>120,created_at_i>${since}`);
  const { hits } = await getJson<{ hits: any[] }>(`https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=${filters}&hitsPerPage=300`);
  const out: Item[] = [];
  for (const h of hits ?? []) {
    const title = decode(String(h.title ?? ""));
    const url = cleanUrl(h.url || `https://news.ycombinator.com/item?id=${h.objectID}`);
    const at = iso(String(h.created_at ?? ""));
    if (!title || !url || !at || !ABOUT_AI.test(title)) continue;
    out.push({ source: HN, kind: "talk", lab: null, title, url, at, note: null, points: Number(h.points ?? 0) });
  }
  return out;
}

/** Turn last run's stories back into items, so feeds that only list a few days still build up a month. */
export function itemsFrom(stories: Story[]): Item[] {
  const out: Item[] = [];
  for (const s of stories) {
    for (const [i, l] of [{ source: s.source, title: s.title, url: s.url, at: s.at }, ...s.also].entries()) {
      const k = KIND.get(l.source);
      if (k) out.push({ ...l, kind: k.kind, lab: k.lab, note: i === 0 ? s.note : null, points: 0 });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------

const STOP = new Set(
  "a an the and or of to in on for with by from at as is are was be its it this that how what why new now can will your you our we their his her has have more not into about over after up out than but says say ai model models using use just first get gets".split(" "),
);
const words = (s: string) =>
  [...new Set((s.toLowerCase().normalize("NFKD").replace(/[’']s\b/g, "").match(/[a-z0-9]+(?:\.[0-9]+)*/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w)))];

const ORDER: NewsKind[] = ["release", "lab", "press", "research", "talk"];

export function buildStories(items: Item[], entries: Entry[], mentions: Mentions): Story[] {
  const since = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();

  // Same link from two places: keep one, add up the attention.
  const byUrl = new Map<string, Item>();
  for (const it of items) {
    if (it.at < since) continue;
    const prev = byUrl.get(it.url + "|" + it.source);
    if (!prev) byUrl.set(it.url + "|" + it.source, { ...it });
    else { prev.points = Math.max(prev.points, it.points); prev.note ??= it.note; }
  }

  type Node = Item & { model: string | null; about: string[]; bag: string[]; t: number };
  const nodes: Node[] = [...byUrl.values()].map((it) => ({ ...it, model: null, about: mentions.in(it.title), bag: words(it.title), t: Date.parse(it.at) }));

  for (const e of entries) {
    if (!e.released || e.released < since.slice(0, 10) || /[- ](int|fp|w)\d/i.test(e.name)) continue;
    // A release is news when a tracked lab, a benchmark or a public API has it.
    if (!e.links.some((l) => l.label === "OpenRouter") && !e.tests && !e.results.length && !Object.keys(e.boards).length) continue;
    const at = new Date(Math.min(Date.parse(e.released + "T09:00:00Z"), Date.now())).toISOString();
    nodes.push({
      source: labName(e.lab, e.labRaw), kind: "release", lab: e.lab, title: e.name, url: `#/model/${e.id}`, at, note: e.about ? brief(e.about, 180) : null,
      points: 0, model: e.id, about: [e.id], bag: words(e.name), t: Date.parse(at),
    });
  }
  nodes.sort((a, b) => a.t - b.t);

  const seenIn = new Map<string, number>();
  for (const n of nodes) for (const w of n.bag) seenIn.set(w, (seenIn.get(w) ?? 0) + 1);
  const rarity = (w: string) => Math.log(1 + nodes.length / (seenIn.get(w) ?? 1));
  const alike = (a: Node, b: Node) => {
    let shared = 0;
    let all = 0;
    for (const w of a.bag) { all += rarity(w); if (b.bag.includes(w)) shared += rarity(w); }
    for (const w of b.bag) if (!a.bag.includes(w)) all += rarity(w);
    return all ? shared / all : 0;
  };

  const DAY = 86_400_000;
  const groups: Node[][] = [];
  for (const n of nodes) {
    let home: Node[] | null = null;
    let best = 0;
    for (const g of groups) {
      const lead = g[0];
      if (n.t - lead.t > 4 * DAY) continue;
      if (g.some((x) => x.kind === "research") !== (n.kind === "research") && !g.some((x) => x.url === n.url)) continue;
      let s = 0;
      for (const x of g) {
        // Two new models are two stories, unless one post announced both.
        if (x.kind === "release" && n.kind === "release") { s = Math.max(s, 0); continue; }
        if (x.url === n.url) s = 1;
        else if (x.about.length && x.about[0] === n.about[0] && Math.abs(n.t - x.t) < 2.5 * DAY) s = Math.max(s, 0.6);
        else s = Math.max(s, alike(x, n));
      }
      if (n.kind === "release" && g.some((x) => x.kind === "release" && x.model !== n.model)) continue;
      if (s > best) { best = s; home = g; }
    }
    if (home && best >= 0.42) home.push(n);
    else groups.push([n]);
  }

  return groups
    .map((g): Story => {
      const lead = [...g].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.t - b.t)[0];
      const others = g.filter((x) => x !== lead).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.t - b.t);
      const also: NewsLink[] = [];
      for (const x of others) if (!also.some((a) => a.source === x.source)) also.push({ source: x.source, title: x.title, url: x.url, at: x.at });
      // One post can launch two models ("Opus 5.6 and Sonnet 5.6"): credit it to both.
      if (lead.model)
        for (const x of nodes)
          if (x.kind !== "release" && x.about.includes(lead.model) && Math.abs(x.t - lead.t) < 3 * DAY && !also.some((a) => a.source === x.source))
            also.push({ source: x.source, title: x.title, url: x.url, at: x.at });
      const outlets = new Set([lead.source, ...also.map((x) => x.source)]).size;
      const points = Math.max(...g.map((x) => x.points));
      // A busy forum thread is only a top story once someone else reports it too.
      const buzz = lead.kind === "talk" ? 0 : Math.min(3, points / 200);
      const heat = outlets + buzz + (lead.kind === "release" ? 1 : 0) + (lead.kind === "lab" || also.some((x) => KIND.get(x.source)?.kind === "lab") ? 0.5 : 0);
      return {
        id: lead.model ? `m-${lead.model}` : `s-${hash(lead.url)}`,
        kind: lead.kind, title: lead.title, url: lead.url, source: lead.source, at: lead.at, note: lead.note ?? others.find((x) => x.note)?.note ?? null,
        lab: lead.lab, model: lead.model ?? g.find((x) => x.about.length)?.about[0] ?? null, also: also.slice(0, 8), heat: Math.round(heat * 10) / 10,
      };
    })
    .sort((a, b) => b.at.localeCompare(a.at) || b.heat - a.heat)
    .slice(0, 450);
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
