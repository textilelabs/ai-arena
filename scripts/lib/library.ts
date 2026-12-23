// One entry per model, merged from every source.
import type { BoardKey, BoardResult, LibraryModel, TestResult } from "../../src/types";
import type { ArenaBoard } from "./arena";
import type { EpochModel } from "./epoch";
import type { Listing, Makes } from "./catalogue";
import { isCopy, keyOf, labKey, plainName, slug } from "./names";

export interface Entry {
  id: string;
  name: string;
  lab: string;
  labRaw: string;
  released: string | null;
  open: boolean | null;
  about: string | null;
  context: number | null;
  priceIn: number | null;
  priceOut: number | null;
  sees: boolean;
  makes: Makes;
  links: { label: string; url: string }[];
  hf: string | null;
  tests: TestResult | null;
  boards: Partial<Record<BoardKey, BoardResult>>;
  results: { test: string; value: number }[];
  country: string | null;
  seen: string;
  /** Release day came from Epoch, which is more careful than a listing date. */
  dated?: boolean;
}

export class Library {
  readonly all: Entry[] = [];
  private byFull = new Map<string, Entry>();
  private sizes = new Map<string, Set<string>>();
  private ids = new Set<string>();

  constructor(private today: string) {}

  /**
   * Tell the library every spelling it is about to see. It needs the whole list
   * up front to know that "Llama 4 Maverick" only comes in one size while
   * "Gemma 3" comes in several, whatever order the sources arrive in.
   */
  prime(names: string[]) {
    for (const n of names) {
      const k = keyOf(n);
      const set = this.sizes.get(k.loose) ?? new Set<string>();
      if (k.size) set.add(k.size);
      this.sizes.set(k.loose, set);
    }
  }

  /** One-size models are filed without the size, so both spellings meet. */
  private key(name: string): string {
    const k = keyOf(name);
    if (!k.size) return k.full;
    const set = this.sizes.get(k.loose);
    const only = !set || set.size === 0 || (set.size === 1 && set.has(k.size));
    return only ? k.loose : k.full;
  }

  find(name: string): Entry | null {
    return this.byFull.get(this.key(name)) ?? null;
  }

  private index(name: string, entry: Entry) {
    const k = this.key(name);
    if (k && !this.byFull.has(k)) this.byFull.set(k, entry);
  }

  upsert(name: string, init: Partial<Entry> & { lab: string }): Entry {
    let e = this.find(name);
    if (!e) {
      const plain = plainName(name);
      let id = init.id ?? slug(plain);
      for (let i = 2; this.ids.has(id); i++) id = `${slug(plain)}-${i}`;
      e = {
        name: plain, labRaw: init.lab, released: null, open: null, about: null, context: null,
        priceIn: null, priceOut: null, sees: false, makes: "text", links: [], hf: null, tests: null, boards: {},
        results: [], country: null, seen: this.today, ...init, id,
      };
      this.ids.add(id);
      this.all.push(e);
    }
    this.index(name, e);
    return e;
  }

  /** Carry over what earlier runs learned. Scores are always worked out afresh. */
  restore(models: LibraryModel[]) {
    for (const m of models) {
      if (isCopy(m.name)) continue;
      const e = this.upsert(m.name, {
        id: m.id, lab: labKey(m.lab), labRaw: m.lab, released: m.released, open: m.open, about: m.about, context: m.context,
        priceIn: m.priceIn, priceOut: m.priceOut, sees: m.sees, makes: m.makes,
        links: m.links, seen: m.seen,
        hf: m.links.find((l) => l.label === "Hugging Face")?.url.replace("https://huggingface.co/", "") ?? null,
      });
      e.seen = m.seen < e.seen ? m.seen : e.seen;
    }
  }

  private addListing(l: Listing) {
    const e = this.upsert(l.name, { lab: l.lab, labRaw: l.labRaw, makes: l.makes });
    if (e.lab === "independent") { e.lab = l.lab; e.labRaw = l.labRaw; }
    if (!e.dated && (!e.released || (l.released && l.released < e.released))) e.released = l.released ?? e.released;
    e.open = e.open ?? l.open;
    if (l.open) e.open = true;
    e.about = l.about ?? e.about;
    e.context = l.context ?? e.context;
    if (l.link.label === "OpenRouter") { e.priceIn = l.priceIn; e.priceOut = l.priceOut; e.makes = l.makes; }
    e.sees = e.sees || l.sees;
    e.hf = e.hf ?? l.hf;
    this.link(e, l.link);
    if (l.hf) this.link(e, { label: "Hugging Face", url: `https://huggingface.co/${l.hf}` });
  }

  private link(e: Entry, link: { label: string; url: string }) {
    const old = e.links.find((x) => x.label === link.label);
    if (old) old.url = link.url;
    else e.links.push({ ...link });
  }

  /**
   * Variants like "Opus 5.6 (Fast)" fold into the main model. Adding them first
   * lets the plain listing have the last word on price and link.
   */
  addListings(list: Listing[]) {
    const plain = (l: Listing) => Number(!/\(/.test(l.name));
    for (const l of [...list].sort((a, b) => plain(a) - plain(b) || (a.released ?? "").localeCompare(b.released ?? ""))) this.addListing(l);
  }

  addEpoch(m: EpochModel) {
    if (isCopy(m.name)) return;
    const e = this.upsert(m.name, { lab: labKey(m.org), labRaw: m.org });
    if (e.lab === "independent" && m.org) { e.lab = labKey(m.org); e.labRaw = m.org; }
    if (!e.dated) e.name = plainName(m.name); // Epoch's naming is the cleanest
    if (m.released) e.released = e.dated && e.released && e.released < m.released ? e.released : m.released;
    e.dated = true;
    e.open = m.open ?? e.open;
    e.country = e.country ?? m.country;
    // Two dated versions of one model can share an entry: keep the stronger.
    if (m.index && (!e.tests || m.index.value > e.tests.value)) e.tests = m.index;
    for (const r of m.results) {
      const prev = e.results.find((x) => x.test === r.test);
      if (!prev) e.results.push({ ...r });
      else prev.value = Math.max(prev.value, r.value);
    }
  }

  addBoard(b: ArenaBoard) {
    const makes: Makes = b.key === "text_to_image" || b.key === "image_edit" ? "image" : b.key.endsWith("to_video") ? "video" : "text";
    for (const r of b.rows) {
      const e = this.upsert(r.name, { lab: labKey(r.org), labRaw: r.org, makes });
      e.open = e.open ?? r.open;
      const prev = e.boards[b.key];
      if (!prev || r.rating > prev.rating) {
        e.boards[b.key] = { rank: r.rank, rating: Math.round(r.rating * 10) / 10, low: Math.round(r.low * 10) / 10, high: Math.round(r.high * 10) / 10, votes: r.votes, as: r.name };
      }
    }
  }
}
