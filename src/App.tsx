import { TabBar } from "./components/bits";
import { ago } from "./lib/format";
import { useData, useRoute } from "./lib/store";
import { About } from "./views/About";
import { LabPage, Labs } from "./views/Labs";
import { Leaderboard } from "./views/Leaderboard";
import { Model } from "./views/Model";
import { Models } from "./views/Models";
import { News } from "./views/News";
import { Videos } from "./views/Videos";

const HOME: Record<string, string> = { model: "models", lab: "labs", about: "" };

export default function App() {
  const { data, failed, refresh } = useData();
  const [page = "", arg = ""] = useRoute();
  const at = page || "news";
  const stale = data ? Date.now() - Date.parse(data.status.updated) > 5 * 3_600_000 : false;

  return (
    <>
      <div className="app">
        <header className="top">
          <a className="brand" href="#/news">AI Arena</a>
          {data ? <a className={`fresh ${stale ? "stale" : ""}`} href="#/about" aria-label={`Updated ${ago(data.status.updated)}. See sources and scoring`}>Updated {ago(data.status.updated)}</a> : null}
        </header>
        <main>
          {!data ? (
            failed ? (
              <div className="empty"><h2>Couldn't load the latest data</h2><p>Check your connection, then try again.</p><p style={{ marginTop: 16 }}><button className="btn" onClick={() => void refresh()}>Try again</button></p></div>
            ) : <p className="empty">Loading…</p>
          ) : at === "leaderboard" ? <Leaderboard data={data} tab={arg} />
            : at === "models" ? <Models data={data} />
            : at === "model" ? <Model key={arg} data={data} id={arg} />
            : at === "labs" ? <Labs data={data} />
            : at === "lab" ? <LabPage key={arg} data={data} id={arg} />
            : at === "videos" ? <Videos data={data} />
            : at === "about" ? <About data={data} refresh={() => void refresh()} />
            : <News data={data} />}
        </main>
      </div>
      <TabBar at={HOME[at] ?? at} />
    </>
  );
}
