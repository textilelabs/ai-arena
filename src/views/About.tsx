import { useState } from "react";
import { Back } from "../components/bits";
import { BOARD_NAMES, ago } from "../lib/format";
import { buildDigest } from "../lib/digest";
import { recall, remember, type Data } from "../lib/store";

const REPO = "https://github.com/textilelabs/ai-arena";
const valid = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

function Digest({ data }: { data: Data }) {
  const saved = (() => { try { return JSON.parse(recall("ai-arena-settings") ?? "{}"); } catch { return {}; } })();
  const [emails, setEmails] = useState<string>((saved.emails ?? []).join(", "));
  const [frequency, setFrequency] = useState<"daily" | "weekly">(saved.frequency === "daily" ? "daily" : "weekly");
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const list = emails.split(/[,\s]+/).filter(Boolean);
  const good = list.length > 0 && list.every(valid);
  const save = (e = emails, f = frequency) => remember("ai-arena-settings", JSON.stringify({ emails: e.split(/[,\s]+/).filter(Boolean), frequency: f }));
  const json = JSON.stringify(list.map((email) => ({ email, frequency })));

  return (
    <section className="prose">
      <h2 className="h2">Email digest</h2>
      <p>A plain summary of new models, top stories and ranking changes. It only sends once your repo has email settings saved as secrets; the README lists them.</p>
      <input className="field" type="text" inputMode="email" autoCapitalize="off" placeholder="you@example.com" value={emails} onChange={(e) => { setEmails(e.target.value); save(e.target.value); }} aria-label="Email addresses, separated by commas" />
      <div className="row-tools">
        <label className="check"><input type="radio" name="f" checked={frequency === "daily"} onChange={() => { setFrequency("daily"); save(emails, "daily"); }} />Every day</label>
        <label className="check"><input type="radio" name="f" checked={frequency === "weekly"} onChange={() => { setFrequency("weekly"); save(emails, "weekly"); }} />Mondays</label>
        <button className="more" style={{ minHeight: 44 }} onClick={() => setHtml(html ? null : buildDigest(data, frequency).html)}>{html ? "Hide preview" : "Preview"}</button>
      </div>
      {html ? <iframe className="field" style={{ height: 460, padding: 0, background: "#fff" }} srcDoc={html} title="Digest preview" sandbox="" /> : null}
      <p><button className="btn" disabled={!good} onClick={async () => { try { await navigator.clipboard.writeText(json); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { prompt("Copy this:", json); } }}>{copied ? "Copied" : "Copy recipient list"}</button></p>
      <p className="muted small">Paste it into a repo secret called DIGEST_SUBSCRIBERS.</p>
    </section>
  );
}

export function About({ data, refresh }: { data: Data; refresh: () => void }) {
  const { status, leaderboard } = data;
  const down = status.sources.filter((s) => !s.ok).length;
  return (
    <>
      <Back />
      <h1 className="title" style={{ marginTop: 8 }}>Sources and scoring</h1>
      <p className="lede">Updated {ago(status.updated)}. It checks every hour. <button className="more" onClick={refresh} style={{ minHeight: 44 }}>Reload now</button></p>

      <section className="prose">
        <h2 className="h2">How the score works</h2>
        <p><strong>Half is tests.</strong> Epoch AI combines about 50 benchmarks into one index. When a new model isn't on it yet, its first results are placed on the same scale and marked as an early estimate.</p>
        <p><strong>Half is people.</strong> Arena shows two anonymous answers and asks which is better. {leaderboard.used.length ? `This uses its ${leaderboard.used.map((u) => BOARD_NAMES[u.key].tab.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1")} boards.` : "No Arena board is loaded at the moment."}</p>
        <p>The two use different scales, like exams with different marking schemes. They're lined up using models that sat both. Then 100 is set to the best model right now, and 50 to the middle of the recent pack.</p>
        <p><strong>Provisional</strong> means only one half is in. Those models show where they'd land but don't get a rank.</p>
        <p>No lab or model gets a bonus, a cap or a guaranteed place, and nothing is copied from a lab's launch post. Epoch does include some results that labs published themselves, mostly for older models.</p>
        {leaderboard.used.length ? <p className="muted small">How closely votes track tests, where 1 is a perfect match: {leaderboard.used.map((u) => `${BOARD_NAMES[u.key].tab.toLowerCase()} ${u.agreement.toFixed(2)} across ${u.overlap} models`).join(", ")}.</p> : null}
      </section>

      <section>
        <h2 className="h2">Where it all comes from</h2>
        <p className="muted small">{down ? `${down} of ${status.sources.length} didn't answer last time. Their last good data is still shown.` : `All ${status.sources.length} answered last time.`}</p>
        <ul className="src">
          {status.sources.map((s) => (
            <li key={s.name}>
              <a href={s.url} target="_blank" rel="noopener noreferrer"><strong>{s.name}</strong></a>
              <span className={s.ok ? "ok small" : "bad small"}>{s.ok ? s.note : s.at ? `Down, last seen ${ago(s.at)}` : "Not reached yet"}</span>
              <span className="muted small">{s.what}</span>
            </li>
          ))}
        </ul>
      </section>

      <Digest data={data} />

      <section className="prose">
        <h2 className="h2">Credits</h2>
        <p className="small">Benchmark data: <a href="https://epoch.ai/benchmarks">Epoch AI, Capabilities &amp; benchmarking</a>. Rankings by votes: <a href="https://arena.ai/leaderboard">Arena</a>. Both are used under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, with scores rescaled and combined here. Model listings: <a href="https://openrouter.ai">OpenRouter</a> and <a href="https://huggingface.co">Hugging Face</a>. Several lab feeds come from the open <a href="https://github.com/Olshansk/rss-feeds">rss-feeds</a> project. Headlines link to and belong to their publishers. Videos are by <a href="https://www.youtube.com/@intheworldofai">WorldofAI</a>, which isn't connected to this app.</p>
        <p className="small">Made by Textile Labs. <a href={REPO}>See the code</a></p>
      </section>
    </>
  );
}
