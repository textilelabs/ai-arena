// The email digest, also used for the in-app preview. Plain rules, no AI.
import type { Data } from "./store";
import { count, date, score } from "./format";

const SITE = "https://textilelabs.github.io/ai-arena/";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const full = (url: string) => (url.startsWith("#") ? SITE + url : url);

export function buildDigest(data: Pick<Data, "news" | "leaderboard" | "videos" | "labs">, frequency: "daily" | "weekly", now = Date.now()) {
  const from = new Date(now - (frequency === "daily" ? 1 : 7) * 86_400_000).toISOString();
  const recent = data.news.filter((s) => s.at >= from);
  const lab = (k: string | null) => data.labs.find((l) => l.key === k)?.name ?? "Independent";
  const models = recent.filter((s) => s.kind === "release").slice(0, 12);
  const stories = recent.filter((s) => s.kind !== "release").sort((a, b) => b.heat - a.heat).slice(0, 8);
  const videos = data.videos.filter((v) => v.at >= from).slice(0, 5);
  const top = data.leaderboard.overall.filter((r) => r.rank).slice(0, 10);

  const sections: { title: string; lines: { text: string; sub: string; url: string }[] }[] = [
    { title: "New models", lines: models.map((s) => ({ text: s.title, sub: `${lab(s.lab)}, ${date(s.at, false)}`, url: full(s.url) })) },
    { title: "Top stories", lines: stories.map((s) => ({ text: s.title, sub: [s.source, ...s.also.map((a) => a.source)].slice(0, 4).join(", "), url: full(s.url) })) },
    { title: "Leaderboard", lines: top.map((r) => ({ text: `${r.rank}. ${r.name}`, sub: `${lab(r.lab)}, ${score(r.score)}${r.move ? `, ${r.move > 0 ? "up" : "down"} ${Math.abs(r.move)}` : ""}`, url: `${SITE}#/model/${encodeURIComponent(r.id)}` })) },
    { title: "WorldofAI", lines: videos.map((v) => ({ text: v.title, sub: date(v.at, false), url: `https://www.youtube.com/watch?v=${v.id}` })) },
  ].filter((s) => s.lines.length);

  const subject = models.length ? `${count(models.length, "new model")}${models[0] ? `, including ${models[0].title}` : ""}` : `AI Arena, ${date(new Date(now).toISOString())}`;
  const text = sections.map((s) => `${s.title}\n${s.lines.map((l) => `- ${l.text} (${l.sub})\n  ${l.url}`).join("\n")}`).join("\n\n") + `\n\n${SITE}\n`;
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0;background:#edf1f3;color:#141a33;font:16px/1.45 -apple-system,Segoe UI,sans-serif"><div style="max-width:560px;margin:0 auto;padding:24px 18px"><h1 style="font-size:24px;margin:0 0 6px">AI Arena</h1><p style="margin:0;color:#566080">${esc(subject)}</p>${sections
    .map((s) => `<h2 style="font-size:18px;margin:28px 0 4px">${s.title}</h2>${s.lines.map((l) => `<p style="margin:0;padding:9px 0;border-bottom:1px solid #d3dae2"><a href="${esc(l.url)}" style="color:#2f43b2;font-weight:600;text-decoration:none">${esc(l.text)}</a><br><span style="color:#566080;font-size:14px">${esc(l.sub)}</span></p>`).join("")}`)
    .join("")}<p style="margin:24px 0 0"><a href="${SITE}" style="color:#2f43b2">Open AI Arena</a></p></div></body>`;
  return { subject, text, html, empty: !models.length && !stories.length };
}
