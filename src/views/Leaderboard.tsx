import { useMemo, useState } from "react";
import { labName, ModelRow, Move, Strip } from "../components/bits";
import { Scatter } from "../components/Scatter";
import { BOARD_NAMES, compact, date, money, score } from "../lib/format";
import { go, type Data } from "../lib/store";
import type { BoardKey } from "../types";

type View = "list" | "date" | "price";
const PAGE = 50;

export function Leaderboard({ data, tab }: { data: Data; tab: string }) {
  const { overall, boards } = data.leaderboard;
  const [view, setView] = useState<View>("list");
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const board = boards.find((b) => b.key === tab);
  const tests = tab === "tests";
  const at = board ? board.key : tests ? "tests" : "overall";
  const options: [string, string][] = [["overall", "Overall"], ["tests", "Tests"], ...boards.map((b): [string, string] => [b.key, BOARD_NAMES[b.key].tab])];

  const rows = useMemo(() => overall.filter((r) => !open || r.open), [overall, open]);
  const testRows = useMemo(
    () => data.models.filter((m) => m.tests && (!open || m.open)).sort((a, b) => b.tests!.value - a.tests!.value),
    [data, open],
  );
  const boardRows = useMemo(() => (board ? board.rows.filter((r) => !open || (r.id && data.modelById.get(r.id)?.open)) : []), [board, data, open]);
  const total = board ? boardRows.length : tests ? testRows.length : rows.length;
  const span = (list: number[]) => { const hi = Math.max(...list), lo = list[Math.min(list.length - 1, 99)]; return (v: number) => Math.max(2, ((v - lo) / (hi - lo || 1)) * 100); };
  const width = board ? span(board.rows.map((r) => r.rating)) : tests && testRows.length ? span(testRows.map((m) => m.tests!.value)) : null;

  return (
    <>
      <h1 className="title">Leaderboard</h1>
      <p className="lede">
        {board ? <>{BOARD_NAMES[board.key].what} From Arena{board.published ? `, ${date(board.published, false)}` : ""}.</>
          : tests ? <>Epoch AI's index, which combines about 50 hard benchmarks into one number.</>
          : <>Half from benchmark tests, half from people's votes. 100 is the best model right now. <a href="#/about">How it's scored</a></>}
      </p>
      <Strip label="Board" value={at} options={options} onPick={(k) => { setShown(PAGE); go(k === "overall" ? "#/leaderboard" : `#/leaderboard/${k}`); }} />
      <div className="row-tools">
        <label className="check"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />Open weights only</label>
        {at === "overall" ? (
          <select className="pick" value={view} onChange={(e) => setView(e.target.value as View)} aria-label="View">
            <option value="list">Ranking</option><option value="date">Progress over time</option><option value="price">Value for money</option>
          </select>
        ) : null}
      </div>

      {at === "overall" && view !== "list" ? <Scatter key={view} rows={rows} by={view} labels={(l) => labName(data, l)} /> : null}

      <ol className="ranked">
        {at === "overall" ? rows.slice(0, shown).map((r) => (
          <ModelRow key={r.id} id={r.id} name={r.name} lab={r.lab} labLabel={labName(data, r.lab)}
            meta={view === "price" ? (r.price ? `${money(r.price)} per million tokens` : null) : r.released ? date(r.released, false) : null}
            left={r.rank ? <>{r.rank}<Move n={r.move} /></> : <span className="muted" aria-label="not ranked yet">–</span>}
            right={score(r.score)} sub={r.standing === "provisional" ? "provisional" : null} bar={r.score} half={r.standing === "provisional"} />
        )) : null}
        {tests ? testRows.slice(0, shown).map((m, i) => (
          <ModelRow key={m.id} id={m.id} name={m.name} lab={m.lab} labLabel={labName(data, m.lab)} left={i + 1} right={m.tests!.value.toFixed(0)}
            sub={m.tests!.estimated ? "early estimate" : `${m.tests!.tests} tests`} bar={width!(m.tests!.value)} half={m.tests!.estimated} />
        )) : null}
        {board ? boardRows.slice(0, shown).map((r) => (
          <ModelRow key={r.as + r.rank} id={r.id} name={r.as} lab={r.lab} labLabel={labName(data, r.lab)} left={r.rank} right={Math.round(r.rating)}
            sub={r.votes ? `${compact(r.votes)} ${board.key === "agent" ? "sessions" : "votes"}` : null} bar={width!(r.rating)} />
        )) : null}
      </ol>
      {!total ? (
        <div className="empty"><h2>{open ? "No open-weight models here" : "This board hasn't loaded yet"}</h2><p>{open ? "Turn the filter off to see everyone." : "It fills in the next time the hourly update reaches Arena."}</p></div>
      ) : null}
      {total > shown ? <button className="wide" onClick={() => setShown(shown + PAGE)}>Show more ({total - shown} left)</button> : null}
    </>
  );
}
export type { BoardKey };
