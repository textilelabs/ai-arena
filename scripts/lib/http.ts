// Small fetch wrapper: timeout, one retry, and an offline mode for tests.
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const UA = "ai-arena/3 (+https://textilelabs.github.io/ai-arena/)";

async function get(url: string, timeout = 30_000): Promise<Buffer> {
  // Tests point FIXTURE_DIR at saved copies so nothing touches the network.
  const dir = process.env.FIXTURE_DIR;
  if (dir) {
    const file = resolve(dir, createHash("sha1").update(url).digest("hex"));
    if (existsSync(file)) return readFileSync(file);
    throw new Error("no saved copy");
  }
  let last: Error = new Error("failed");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "*/*" },
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      last = e as Error;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 2500));
    }
  }
  throw last;
}

export const getText = async (url: string) => (await get(url)).toString("utf-8");
export const getJson = async <T>(url: string) => JSON.parse(await getText(url)) as T;
export const getBytes = (url: string) => get(url, 90_000);
