// Sends the email digest from GitHub Actions, if it has been set up.
import { existsSync, readFileSync } from "node:fs";
import nodemailer from "nodemailer";
import { buildDigest } from "../src/lib/digest";
import type { Lab, LeaderboardFile, Story, Video } from "../src/types";

interface Subscriber { email: string; frequency?: string }

const env = process.env;
const file = "dispatch/subscribers.json";
const raw = existsSync(file) ? readFileSync(file, "utf-8") : env.DIGEST_SUBSCRIBERS;

if (!raw) console.log("No subscribers set up, nothing to send.");
else if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
  console.error("There are subscribers, but SMTP_HOST, SMTP_USER and SMTP_PASS aren't all set.");
  process.exit(1);
} else {
  const read = <T>(f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, "utf-8")) as T;
  const data = { news: read<Story[]>("news"), leaderboard: read<LeaderboardFile>("leaderboard"), videos: read<Video[]>("videos"), labs: read<Lab[]>("labs") };
  const monday = new Date().getUTCDay() === 1;
  const mail = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    secure: env.SMTP_SECURE === "true" || env.SMTP_PORT === "465",
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  let failed = 0;
  let sent = 0;
  for (const s of JSON.parse(raw) as Subscriber[]) {
    const frequency = s.frequency === "daily" ? "daily" : "weekly";
    if (frequency === "weekly" && !monday) continue;
    const d = buildDigest(data, frequency);
    if (d.empty) continue;
    try {
      await mail.sendMail({ from: env.SMTP_FROM || env.SMTP_USER, to: s.email, subject: d.subject, text: d.text, html: d.html });
      sent++;
    } catch (e) {
      failed++;
      console.error(`Couldn't send one digest: ${(e as Error).message}`);
    }
  }
  // Addresses stay out of the log: this repo is public.
  console.log(`${sent} sent, ${failed} failed.`);
  if (failed) process.exit(1);
}
