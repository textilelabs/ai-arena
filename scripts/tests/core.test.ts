import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCsv, placeOnIndex } from "../lib/epoch";
import { Library, type Entry } from "../lib/library";
import { Mentions } from "../lib/mentions";
import { isCopy, keyOf, labKey, plainName } from "../lib/names";
import { buildStories, cleanUrl, parseFeed, type Item } from "../lib/news";
import { scoreAll } from "../lib/score";
import { chaptersFrom } from "../lib/videos";

const today = new Date().toISOString().slice(0, 10);

test("one model spelled four ways is one model", () => {
  const same = ["Claude Opus 4.5 (High, 32K, 20251101)", "Anthropic: Claude Opus 4.5", "claude-opus-4-5", "Claude Opus 4.5"];
  assert.equal(new Set(same.map((s) => keyOf(s).full)).size, 1);
  assert.equal(keyOf("DeepSeek-V4.1-Flash-20260910").full, keyOf("DeepSeek V4.1 Flash 1017").full);
});

test("different models stay apart", () => {
  const lib = new Library(today);
  const names = ["Gemma 3 27B", "Gemma 3 4B", "GPT-5", "GPT-5.5", "GPT-5 mini", "Claude Opus 5", "Claude Opus 5.6"];
  lib.prime([...names, "Llama 4 Maverick", "Llama 4 Maverick 17B 128E Instruct"]);
  for (const n of names) lib.upsert(n, { lab: "x" });
  assert.equal(lib.all.length, 7);
  assert.equal(lib.find("Gemma 3"), null);
  lib.upsert("Llama 4 Maverick", { lab: "meta" });
  assert.equal(lib.find("Llama 4 Maverick 17B 128E Instruct")?.name, "Llama 4 Maverick");
});

test("labs fold onto one name", () => {
  assert.equal(labKey("Google DeepMind,Google"), "google");
  assert.equal(labKey("Z.ai (Zhipu AI)"), "zhipu");
  assert.equal(labKey("z-ai"), "zhipu");
  assert.equal(labKey("moonshotai"), "moonshot");
  assert.equal(labKey("ibm-granite"), "ibm");
  assert.equal(labKey("ant-group"), "inclusionai");
  assert.ok(isCopy("Muse Glimmer 1.5 INT4") && !isCopy("Muse Glimmer 1.5") && !isCopy("Mistral Small 4"));
  assert.equal(plainName("Kimi K2 (Sep 2025)"), "Kimi K2");
});

function fakeBoard(swap = (s: string) => s): Entry[] {
  const lib = new Library(today);
  for (let i = 0; i < 40; i++) {
    const e = lib.upsert(swap(`Model ${i}.1 x`), { lab: swap(i % 2 ? "anthropic" : "openai"), released: today });
    if (i !== 3) e.boards.text = { rank: i + 1, rating: 1500 - i * 7 + (i % 3), low: 0, high: 0, votes: 1000, as: "" };
    if (i !== 5) e.tests = { value: 175 - i + (i % 4) / 2, low: null, high: null, tests: 9, estimated: false };
  }
  return lib.all;
}

test("the score ignores who made the model", () => {
  const a = scoreAll(fakeBoard(), today).overall.map((r) => r.score);
  const b = scoreAll(fakeBoard((s) => (s === "anthropic" ? "openai" : s === "openai" ? "anthropic" : s.replace("Model", "Claude Opus"))), today).overall.map((r) => r.score);
  assert.deepEqual(a, b);
});

test("half a score is provisional and gets no rank", () => {
  const { overall } = scoreAll(fakeBoard(), today);
  assert.equal(overall.filter((r) => r.standing === "provisional").length, 2);
  assert.ok(overall.filter((r) => r.standing === "provisional").every((r) => r.rank === null));
  assert.equal(overall[0].score, 100);
});

test("a model that beats harder tests is placed higher", () => {
  const curve = [120, 140, 160].map((difficulty) => ({ difficulty, slope: 0.07 }));
  const place = (ps: number[]) => placeOnIndex(curve.map((c, i) => ({ ...c, p: ps[i] }))).value;
  assert.ok(place([0.95, 0.8, 0.5]) > place([0.9, 0.5, 0.2]) + 10);
});

test("csv with quotes and commas", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\n"x, y","he said ""hi"""\n1,2\n'), [{ a: "x, y", b: 'he said "hi"' }, { a: "1", b: "2" }]);
});

test("video chapters skip ads and bookends", () => {
  const c = chaptersFrom("Intro text\n00:00 Intro\n01:51 World of AI Insider & NVIDIA GPU Credits\n02:11 Agents go rogue\n1:02:03 - Late topic\n04:28 Robots (Sponsor)\n28:52 Final Thoughts");
  assert.deepEqual(c, [{ t: 131, label: "Agents go rogue" }, { t: 3723, label: "Late topic" }]);
});

test("headlines find the right model", () => {
  const lib = new Library(today);
  for (const n of ["Claude Opus 5", "Claude Opus 5.6", "Claude Sonnet 5.6", "Qwen4-35B-A3B"]) lib.upsert(n, { lab: "x", released: today });
  const m = new Mentions(lib.all);
  assert.deepEqual(m.in("Claude Opus 5.6 & Sonnet 5.6 are INSANE!"), ["claude-opus-5.6", "claude-sonnet-5.6"]);
  assert.deepEqual(m.in("Is it better than Qwen 4 35B?"), ["qwen4-35b-a3b"]);
  assert.deepEqual(m.in("The magnum opus of 2026"), []);
});

test("the same event from several outlets is one story", () => {
  const lib = new Library(today);
  lib.addListings([{ name: "Claude Opus 5.6", lab: "anthropic", labRaw: "Anthropic", released: today, open: false, about: null, context: null, priceIn: 5, priceOut: 25, sees: true, makes: "text", link: { label: "OpenRouter", url: "https://openrouter.ai/x/y" }, hf: null }]);
  const at = new Date().toISOString();
  const item = (source: string, title: string, url: string, kind: Item["kind"]): Item => ({ source, title, url, at, kind, lab: null, note: null, points: 0 });
  const stories = buildStories(
    [
      item("Anthropic", "Introducing Claude Opus 5.6", "https://a.test/1", "lab"),
      item("TechCrunch", "Anthropic launches Opus 5.6 with better coding", "https://b.test/2", "press"),
      item("The Verge", "Apple opens a new office in Cork", "https://c.test/3", "press"),
    ],
    lib.all,
    new Mentions(lib.all),
  );
  assert.equal(stories.length, 2);
  const main = stories.find((s) => s.model === "claude-opus-5.6")!;
  assert.deepEqual(main.also.map((a) => a.source).sort(), ["Anthropic", "TechCrunch"]);
});

test("feeds: rss and atom, tracking links cleaned, bad links dropped", () => {
  const feed = { source: "OpenAI", kind: "lab" as const, lab: "openai", urls: [] };
  const rss = `<rss><channel><item><title><![CDATA[A &amp; B]]></title><link>https://x.test/a/?utm_source=rss</link><pubDate>Mon, 21 Dec 2025 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link><pubDate>Mon, 21 Dec 2025 10:00:00 GMT</pubDate></item></channel></rss>`;
  const got = parseFeed(rss, feed);
  assert.equal(got.length, 1);
  assert.equal(got[0].title, "A & B");
  assert.equal(got[0].url, "https://x.test/a");
  assert.equal(cleanUrl("not a url"), null);
});
