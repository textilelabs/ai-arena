// Spot which tracked models a headline or video is talking about.
import type { Entry } from "./library";

const tokens = (s: string) => s.toLowerCase().normalize("NFKD").match(/[a-z]+|\d+(?:\.\d+)*/g) ?? [];
const SKIP = new Set(["preview", "latest", "instruct", "chat", "exp", "beta", "nvidia", "hf"]);

export class Mentions {
  private byFirst = new Map<string, { words: string[]; id: string }[]>();

  constructor(entries: Entry[]) {
    const recent = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
    for (const e of entries) {
      let words = tokens(e.name.replace(/\([^)]*\)/g, " ")).filter((w) => !SKIP.has(w));
      // "Qwen4-35B-A3B" is talked about as "Qwen 4 35B".
      const tail = words.findIndex((w, i) => i > 1 && w === "a" && /^\d/.test(words[i + 1] ?? "") && words[i + 2] === "b");
      if (tail > 0) words = words.slice(0, tail);
      if (words.length < 2 || words.join("").length < 4) continue;
      const versioned = words.some((w) => /\d/.test(w));
      if (!versioned && (e.released ?? "") < recent) continue;
      this.add(words, e.id);
      // People say "Opus 5.6", not always "Claude Opus 5.6".
      if (words.length >= 3 && versioned && /^[a-z]{4,}$/.test(words[1]) && !/^(flash|mini|large|small|medium|nano|plus|turbo|super|ultra|lite)$/.test(words[1])) {
        this.add(words.slice(1), e.id);
      }
    }
    for (const list of this.byFirst.values()) list.sort((a, b) => b.words.length - a.words.length);
  }

  private add(words: string[], id: string) {
    const list = this.byFirst.get(words[0]) ?? [];
    if (!list.some((x) => x.words.join(" ") === words.join(" "))) list.push({ words, id });
    this.byFirst.set(words[0], list);
  }

  in(text: string): string[] {
    const t = tokens(text);
    const found: string[] = [];
    for (let i = 0; i < t.length; i++) {
      const hit = (this.byFirst.get(t[i]) ?? []).find((p) => p.words.every((w, j) => t[i + j] === w));
      if (!hit) continue;
      if (!found.includes(hit.id)) found.push(hit.id);
      i += hit.words.length - 1;
    }
    return found;
  }
}
