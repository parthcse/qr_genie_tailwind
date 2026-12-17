import { useEffect, useRef, useState } from "react";
import { FaCalendarAlt } from "react-icons/fa";
import { PERIODS, datesText, daysAsDates, parseDay, resolvePeriod } from "@/lib/admin/period";
import { Card, ErrorNote, fmtNumber, inputClass, useAdminData } from "./ui";

/* ---- Choosing the period ---- */

// Keeps what's being typed to itself until it's a whole date: typing a year passes through "0002" and "0202"
function DateInput({ label, value, onChange, max }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="block min-w-0 flex-1 sm:flex-none">
      <span className="mb-1 block text-xs font-medium text-gray-700">{label}</span>
      <input
        type="date"
        value={text}
        max={max}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (next === "" || parseDay(next) !== null) onChange(next);
        }}
        className={`${inputClass} h-10 sm:w-44`}
      />
    </label>
  );
}

/** When people joined: one click for the usual periods, or any dates. query has period, from and to. */
export function PeriodPicker({ query, setQuery }) {
  const custom = Boolean(query.from || query.to);
  // Stays open while a date is being retyped, when both can be empty for a moment
  const [open, setOpen] = useState(custom);
  const chosen = open || custom ? "custom" : PERIODS.some((p) => p.value === query.period) ? query.period : "";
  const today = daysAsDates(resolvePeriod({ period: "today" })).to;

  const choose = (period) => {
    setOpen(false);
    setQuery({ period, from: "", to: "" });
  };
  // Starts from the period on screen, so it only needs adjusting
  const startCustom = () => {
    if (chosen === "custom") return;
    const dates = daysAsDates(resolvePeriod({ period: query.period || "30d" }));
    setOpen(true);
    setQuery({ period: "", from: dates.from, to: dates.to });
  };
  const chip = (active) =>
    `inline-flex h-8 flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
      active ? "bg-indigo-600 !text-white shadow-sm shadow-indigo-500/25" : "bg-white/80 !text-gray-700 ring-1 ring-inset ring-gray-200 hover:bg-indigo-50 hover:!text-indigo-700"
    }`;

  return (
    <div className="rise space-y-3">
      <div role="group" aria-label="Joined" className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-medium text-gray-600" aria-hidden="true">
          Joined
        </span>
        {PERIODS.map((p) => (
          <button key={p.value} type="button" aria-pressed={chosen === p.value} onClick={() => choose(p.value)} className={chip(chosen === p.value)}>
            {p.label}
          </button>
        ))}
        <button type="button" aria-pressed={chosen === "custom"} onClick={startCustom} className={chip(chosen === "custom")}>
          <FaCalendarAlt className="h-3 w-3" aria-hidden="true" /> Custom dates
        </button>
      </div>
      {chosen === "custom" && (
        <div className="flex gap-2">
          <DateInput label="From" value={query.from} max={today} onChange={(from) => setQuery({ from, period: "" })} />
          <DateInput label="To" value={query.to} max={today} onChange={(to) => setQuery({ to, period: "" })} />
        </div>
      )}
    </div>
  );
}

/* ---- Who joined in it ---- */

const people = (n) => `${fmtNumber(n)} ${n === 1 ? "person" : "people"}`;

/** Sign-ups per day, week or month. Pointing at a bar (or the arrow keys) says what it is; opening it shows those days. */
function SignupsChart({ unit, bars, onOpen }) {
  const [active, setActive] = useState(null);
  const row = useRef(null);
  useEffect(() => setActive(null), [bars]);
  const most = bars.reduce((max, bar) => Math.max(max, bar.count), 0);
  const shown = active === null ? null : bars[active];
  // The year only when the chart crosses into another one
  const edge = (day) => datesText({ from: day, to: day }, { short: bars[0].from.slice(0, 4) === bars.at(-1).to.slice(0, 4) });
  // One stop for the Tab key, then the arrows; it starts on the latest bar
  const stop = active ?? bars.length - 1;
  const onKeyDown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    row.current?.children[Math.max(0, Math.min(bars.length - 1, stop + step))]?.focus();
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <h3 className="font-medium text-gray-600">Sign-ups per {unit}</h3>
        <p className="truncate text-right text-gray-600">
          {shown ? (
            <>
              <span className="font-semibold text-gray-900">{people(shown.count)}</span>, {datesText(shown)}
            </>
          ) : (
            most > 0 && `Most in a ${unit}: ${fmtNumber(most)}`
          )}
        </p>
      </div>
      <div ref={row} role="group" aria-label={`Sign-ups per ${unit}`} onMouseLeave={() => setActive(null)} onKeyDown={onKeyDown} className="mt-3 flex h-28 flex-none items-stretch lg:h-auto lg:min-h-[7rem] lg:flex-1 justify-center border-b border-gray-200">
        {bars.map((bar, i) => (
          <button
            key={bar.from}
            type="button"
            tabIndex={i === stop ? 0 : -1}
            aria-label={`${datesText(bar)}: ${people(bar.count)}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={() => onOpen(bar)}
            className="group flex min-w-0 max-w-[2.5rem] flex-1 cursor-pointer items-end justify-center rounded-t-md px-px transition-colors hover:bg-indigo-50 focus:outline-none focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <span
              className="block w-full max-w-[1.5rem] rounded-t bg-indigo-500 transition-colors group-hover:bg-indigo-600"
              style={{ height: bar.count ? `max(4px, ${(bar.count / most) * 100}%)` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-gray-600" aria-hidden="true">
        <span>{edge(bars[0].from)}</span>
        <span>{edge(bars.at(-1).to)}</span>
      </div>
    </div>
  );
}

function Tile({ label, value, hint, active, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-w-0 rounded-xl p-3 text-left ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
        active ? "bg-indigo-50 ring-indigo-200" : "bg-white/60 ring-indigo-950/[0.06] hover:bg-white hover:ring-indigo-200"
      }`}
    >
      <span className="block text-xs font-medium text-gray-600">{label}</span>
      <span className="mt-1 block text-2xl font-bold tracking-tight text-gray-900 tabular-nums">{fmtNumber(value)}</span>
      <span className="mt-0.5 block text-xs text-gray-600">{hint}</span>
    </button>
  );
}

/**
 * Who joined in the chosen period and what became of them. A figure filters the list below to those people; a bar
 * narrows the period to its days. Follows the search, not the list's filter (the figures are the filters).
 */
export function PeriodSummary({ query, setQuery }) {
  const params = new URLSearchParams(["q", "period", "from", "to"].filter((key) => query[key]).map((key) => [key, query[key]])).toString();
  const { data, error, loading, reload } = useAdminData(`users/summary${params ? `?${params}` : ""}`);
  if (!data) return error ? <ErrorNote message={error} onRetry={reload} /> : <div className="dash-skeleton h-56 !rounded-2xl" />;

  const { joined, previous, chart } = data;
  const share = (n) => (joined ? `${Math.round((n / joined) * 100)}% of them` : "Nobody yet");
  const tile = (filter) => ({ active: query.filter === filter, onClick: () => setQuery({ filter: query.filter === filter ? "" : filter }) });
  const withChart = joined > 0 && chart.bars.length > 1;

  return (
    <>
      <ErrorNote message={error} onRetry={reload} />
      <Card title={`Who joined: ${datesText(data)}`} className={`transition-opacity ${loading ? "opacity-60" : ""}`}>
        <div className={withChart ? "grid gap-5 lg:grid-cols-2" : ""}>
          <div className={`grid grid-cols-2 gap-2 ${withChart ? "" : "lg:grid-cols-4"}`}>
            <Tile
              label="Joined"
              value={joined}
              hint={previous ? `${datesText(previous, { short: true })}: ${fmtNumber(previous.joined)}` : "Everyone"}
              active={!query.filter}
              onClick={() => setQuery({ filter: "" })}
            />
            <Tile label="Have QR codes" value={data.withCodes} hint={share(data.withCodes)} {...tile("withcodes")} />
            <Tile label="On free trial" value={data.trial} hint={share(data.trial)} {...tile("trial")} />
            <Tile label="Paying" value={data.paid} hint={share(data.paid)} {...tile("paid")} />
          </div>
          {withChart && <SignupsChart unit={chart.unit} bars={chart.bars} onOpen={(bar) => setQuery({ period: "", from: bar.from, to: bar.to })} />}
        </div>
      </Card>
    </>
  );
}
