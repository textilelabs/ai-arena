// Loading, refreshing and remembering.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lab, LeaderboardFile, LibraryModel, StatusFile, Story, Video } from "../types";

export interface Data {
  status: StatusFile;
  news: Story[];
  leaderboard: LeaderboardFile;
  labs: Lab[];
  videos: Video[];
  models: LibraryModel[];
  modelById: Map<string, LibraryModel>;
  labById: Map<string, Lab>;
}

const get = async <T,>(file: string): Promise<T> => {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}.json`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${file} ${res.status}`);
  return (await res.json()) as T;
};

async function loadAll(): Promise<Data> {
  const [status, news, leaderboard, labs, videos, models] = await Promise.all([
    get<StatusFile>("status"), get<Story[]>("news"), get<LeaderboardFile>("leaderboard"),
    get<Lab[]>("labs"), get<Video[]>("videos"), get<LibraryModel[]>("models"),
  ]);
  return { status, news, leaderboard, labs, videos, models, modelById: new Map(models.map((m) => [m.id, m])), labById: new Map(labs.map((l) => [l.key, l])) };
}

export function useData() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const checked = useRef(0);

  const refresh = useCallback(async () => {
    checked.current = Date.now();
    try {
      setData(await loadAll());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // A home-screen app stays in memory for days, so look again whenever it comes back.
    const wake = async () => {
      if (document.visibilityState !== "visible" || Date.now() - checked.current < 5 * 60_000) return;
      checked.current = Date.now();
      try {
        const s = await get<StatusFile>("status");
        setData((d) => {
          if (d && d.status.updated !== s.updated) void refresh();
          return d;
        });
      } catch {
        /* offline: keep what we have */
      }
    };
    document.addEventListener("visibilitychange", wake);
    return () => document.removeEventListener("visibilitychange", wake);
  }, [refresh]);

  return { data, failed, refresh };
}

// --- small per-phone memory ------------------------------------------------

export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

/**
 * When you last opened the app, for the "new since" markers. Visits within the
 * same half hour count as one, so reopening doesn't wipe the markers.
 */
export const lastVisit: number | null = (() => {
  const now = Date.now();
  const seen = Number(recall("arena-seen")) || null;
  const base = Number(recall("arena-base")) || null;
  if (seen && now - seen < 30 * 60_000) {
    remember("arena-seen", String(now));
    return base;
  }
  remember("arena-seen", String(now));
  if (seen) remember("arena-base", String(seen));
  return seen;
})();

// --- routing ----------------------------------------------------------------

const scrolls = new Map<string, number>();
let forward = false;
export const go = (hash: string) => {
  forward = true;
  location.hash = hash;
};

export function useRoute(): string[] {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    history.scrollRestoration = "manual";
    let current = location.hash;
    const save = () => scrolls.set(current, scrollY);
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href^='#']");
      if (a) forward = true;
    };
    const change = () => {
      current = location.hash;
      setHash(current);
      const y = forward ? 0 : (scrolls.get(current) ?? 0);
      forward = false;
      requestAnimationFrame(() => requestAnimationFrame(() => scrollTo(0, y)));
    };
    addEventListener("scroll", save, { passive: true });
    addEventListener("click", click, true);
    addEventListener("hashchange", change);
    return () => {
      removeEventListener("scroll", save);
      removeEventListener("click", click, true);
      removeEventListener("hashchange", change);
    };
  }, []);
  return hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
}
