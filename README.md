# AI Arena

New AI models, news, benchmarks and rankings in one place, updated every hour.
Live at **https://textilelabs.github.io/ai-arena/**

No API keys, no AI calls, nothing to pay for. GitHub runs everything.

## What's in it

- **News**: lab announcements, press, research and Hacker News, with the same event grouped into one story and markers for what's new since you last looked.
- **Leaderboard**: one overall score, plus Epoch's index and every Arena board. Also shows progress over time and value for money.
- **Models**: a searchable library with test results, prices and context sizes.
- **Labs**: who makes what, their best model and their latest posts.
- **Videos**: new WorldofAI uploads with tap-to-jump topics.

## How the score works

Half comes from tests ([Epoch AI](https://epoch.ai/benchmarks)) and half from people's votes ([Arena](https://arena.ai/leaderboard)). The two are lined up using models that appear on both. 100 is the best model right now; 50 is the middle of the recent pack. A model with only one half is *provisional* and gets no rank. The code never looks at a model's name or maker: there's a test that swaps every lab's name and checks the scores don't move. See `scripts/lib/score.ts`.

## How it updates

`.github/workflows/update-data.yml` runs every hour:

1. `npm run collect` reads every source. If one is down, its last good data stays and the app says so.
2. `npm run check` looks for anything broken. If it finds something, nothing is published and the site keeps its last version.
3. The app is built and published to the `gh-pages` branch.

To run it by hand: **Actions → Update AI Arena → Run workflow**.

GitHub's Pages setting should be **Deploy from a branch → `gh-pages` / root**.

## Email digest (optional)

Add these under **Settings → Secrets and variables → Actions**:

| Secret | What it is |
| --- | --- |
| `SMTP_HOST`, `SMTP_PORT` | Your email provider, e.g. `smtp.gmail.com` and `587` |
| `SMTP_USER`, `SMTP_PASS` | Login. For Gmail this is an app password, not your real one |
| `SMTP_FROM` | The "from" address |
| `DIGEST_SUBSCRIBERS` | Copy this from the app: tap *Updated…*, then *Copy recipient list* |

## Changing things

| To change | Edit |
| --- | --- |
| News sources | `FEEDS` in `scripts/lib/news.ts` |
| YouTube channel | `CHANNEL` in `scripts/lib/videos.ts` |
| Score weights | `VOTE_WEIGHTS` in `scripts/lib/score.ts` |
| Lab names and descriptions | `scripts/lib/names.ts`, `scripts/labs.json` |

On a computer: `npm install`, `npm run collect`, `npm run dev`. Tests: `npm test`.

## Credits

Epoch AI, *Capabilities & benchmarking* and the Arena leaderboard dataset are both CC BY 4.0; scores are rescaled and combined here. Model listings from OpenRouter and Hugging Face. Several lab feeds come from [Olshansk/rss-feeds](https://github.com/Olshansk/rss-feeds). Headlines belong to their publishers.
