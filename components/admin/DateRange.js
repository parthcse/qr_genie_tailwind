import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { FaAngleDoubleLeft, FaAngleDoubleRight, FaCalendarAlt, FaChevronLeft, FaChevronRight } from "react-icons/fa";
import { datesText, dayOf, daysAsDates, monthStart, resolvePeriod } from "@/lib/admin/period";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const monthTitle = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const titleOf = (day) => monthTitle.format(new Date(day * 864e5));
const isWide = () => window.matchMedia("(min-width: 640px)").matches;
const text = (first, last) => datesText(daysAsDates({ first, last }));

/** One month of days (day numbers, as in lib/admin/period.js), Monday first. from and to are the days to highlight. */
function Month({ month, from, to, today, stop, onPick, onHover, className = "" }) {
  const days = Array.from({ length: monthStart(month, 1) - month }, (_, i) => month + i);
  return (
    <div className={className}>
      <p className="mb-3 text-center font-display text-sm font-bold text-gray-900">{titleOf(month)}</p>
      <div className="grid grid-cols-7 gap-y-1" role="group" aria-label={titleOf(month)}>
        {WEEKDAYS.map((name) => (
          <span key={name} className="pb-1 text-center text-[11px] font-semibold text-gray-500" aria-hidden="true">
            {name}
          </span>
        ))}
        {days.map((day, i) => {
          const inside = from !== null && day >= from && day <= to;
          const edge = inside && (day === from || day === to);
          // The band between the two ends, rounded where it starts, stops or wraps to the next week
          const weekday = (day + 3) % 7; // 0 = Monday
          const roundLeft = day === from || weekday === 0 || i === 0;
          const roundRight = day === to || weekday === 6 || i === days.length - 1;
          const band = inside && from !== to ? `bg-indigo-100/80 ${roundLeft ? "rounded-l-full" : ""} ${roundRight ? "rounded-r-full" : ""}` : "";
          return (
            <span key={day} className={`flex justify-center ${band}`} style={i === 0 ? { gridColumnStart: ((month + 3) % 7) + 1 } : undefined}>
              <button
                type="button"
                data-day={day}
                disabled={day > today}
                tabIndex={day === stop ? 0 : -1}
                aria-label={text(day, day)}
                aria-pressed={inside}
                aria-current={day === today ? "date" : undefined}
                onClick={() => onPick(day)}
                onMouseEnter={() => onHover(day)}
                onFocus={() => onHover(day)}
                className={`relative h-9 w-9 rounded-full text-sm tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:!text-gray-300 ${
                  edge
                    ? "bg-gradient-to-br from-indigo-600 to-purple-600 font-bold !text-white shadow-md shadow-indigo-500/30"
                    : inside
                      ? "font-medium !text-indigo-900 hover:bg-white"
                      : "!text-gray-800 enabled:hover:bg-indigo-50 enabled:hover:!text-indigo-700"
                }`}
              >
                {day - month + 1}
                {day === today && <span className={`absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${edge ? "bg-white" : "bg-indigo-500"}`} aria-hidden="true" />}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The "Custom dates" button and its calendar: the first click chooses the first day, the second the last, and the dates
 * apply. Two months side by side, one on phones. Arrow keys move by day and week, Page Up and Down by month.
 * shown: the period on screen ({ period, from, to }), highlighted when it opens; onPick({ from, to }) gets the dates.
 */
export default function DateRange({ shown, active, className, onPick }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(null); // the first day, once clicked
  const [pointed, setPointed] = useState(null); // the day under the pointer or with the focus
  const [month, setMonth] = useState(0); // the later of the two months
  const [left, setLeft] = useState(0);
  const [keyMove, setKeyMove] = useState({ day: null }); // a new object each time the focus should move to a day
  const root = useRef(null);
  const button = useRef(null);
  const panel = useRef(null);

  const today = dayOf(new Date());
  const current = resolvePeriod(shown);
  const thisMonth = monthStart(today);

  const close = useCallback((refocus) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);

  const toggle = () => {
    if (open) return close();
    const at = current.last ?? today;
    setStart(null);
    setPointed(at);
    setMonth(monthStart(at));
    // Under the button, but never past the right edge of the page's column
    const column = root.current.offsetParent;
    setLeft(isWide() ? Math.max(0, Math.min(button.current.offsetLeft, column.clientWidth - 592)) : 0);
    setKeyMove({ day: at });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const onDown = (event) => !root.current?.contains(event.target) && close();
    const onKey = (event) => event.key === "Escape" && close(true);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  // After the keyboard moved (or it opened), the day it's on takes the focus
  useEffect(() => {
    if (open) panel.current?.querySelector(`[data-day="${keyMove.day}"]`)?.focus({ preventScroll: true });
  }, [open, keyMove]);

  const pick = (day) => {
    if (start === null) return setStart(day);
    const [first, last] = start <= day ? [start, day] : [day, start];
    onPick(daysAsDates({ first, last }));
    close(true);
  };

  const showMonth = (next) => setMonth(Math.min(next, thisMonth));

  const onKeyDown = (event) => {
    const at = Number(event.target.dataset?.day);
    if (!at) return;
    const sameDay = (first) => Math.min(first + at - monthStart(at), monthStart(first, 1) - 1);
    const next = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at - 7,
      ArrowDown: at + 7,
      PageUp: sameDay(monthStart(at, -1)),
      PageDown: sameDay(monthStart(at, 1)),
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const day = Math.min(next, today);
    setKeyMove({ day });
    setPointed(day);
    const target = monthStart(day);
    if (target > month || target < (isWide() ? monthStart(month, -1) : month)) setMonth(target);
  };

  // What's highlighted: the range being chosen, else the one on screen
  const choosing = start !== null;
  const from = choosing ? Math.min(start, pointed ?? start) : current.first;
  const to = choosing ? Math.max(start, pointed ?? start) : current.last;
  const visible = pointed !== null && pointed >= monthStart(month, -1) && pointed < monthStart(month, 1);
  const stop = visible ? pointed : Math.min(month, today);
  const length = from !== null && to !== null ? to - from + 1 : 0;
  const shared = { from, to, today, stop, onPick: pick, onHover: setPointed };
  const arrow = "flex h-8 w-8 items-center justify-center rounded-full !text-gray-600 transition hover:bg-indigo-50 hover:!text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <span ref={root}>
      <button ref={button} type="button" aria-pressed={active} aria-haspopup="dialog" aria-expanded={open} onClick={toggle} className={className}>
        <FaCalendarAlt className="h-3 w-3" aria-hidden="true" /> {active ? datesText(daysAsDates(current)) : "Custom dates"}
      </button>
      <AnimatePresence>
        {open && (
          <m.div
            ref={panel}
            role="dialog"
            aria-label="Choose dates"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onKeyDown={onKeyDown}
            style={{ left }}
            className="absolute top-full z-10 mt-2 w-full origin-top scroll-my-4 rounded-2xl border border-indigo-100 bg-white p-4 shadow-2xl shadow-indigo-900/15 sm:w-[37rem] sm:max-w-full sm:p-5"
          >
            <div className="relative grid gap-8 sm:grid-cols-2">
              <div className="absolute inset-x-0 -top-1.5 flex justify-between">
                <span className="flex">
                  <button type="button" className={arrow} aria-label="A year back" onClick={() => showMonth(monthStart(month, -12))}>
                    <FaAngleDoubleLeft className="h-3 w-3" />
                  </button>
                  <button type="button" className={arrow} aria-label="Earlier month" onClick={() => showMonth(monthStart(month, -1))}>
                    <FaChevronLeft className="h-3 w-3" />
                  </button>
                </span>
                <span className="flex">
                  <button type="button" className={arrow} aria-label="Later month" disabled={month >= thisMonth} onClick={() => showMonth(monthStart(month, 1))}>
                    <FaChevronRight className="h-3 w-3" />
                  </button>
                  <button type="button" className={arrow} aria-label="A year on" disabled={month >= thisMonth} onClick={() => showMonth(monthStart(month, 12))}>
                    <FaAngleDoubleRight className="h-3 w-3" />
                  </button>
                </span>
              </div>
              <Month month={monthStart(month, -1)} className="hidden sm:block" {...shared} />
              <Month month={month} {...shared} />
            </div>
            <div className="mt-4 flex min-h-[2rem] flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-600">
              <p aria-live="polite">
                {length > 0 && (
                  <span className="font-semibold text-gray-900">
                    {text(from, to)} ({length.toLocaleString("en-IN")} {length === 1 ? "day" : "days"}).{" "}
                  </span>
                )}
                {choosing ? "Now choose the last day." : "Choose the first day."}
              </p>
              {choosing && start < today && (
                <button type="button" onClick={() => pick(today)} className="rounded-full bg-indigo-50 px-3 py-1.5 font-semibold !text-indigo-700 transition hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400">
                  Until today
                </button>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </span>
  );
}
