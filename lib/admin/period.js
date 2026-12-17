// The time period on the admin users list: which days it covers, what to compare it with, and how to split it for the
// sign-ups chart. Shared by the page and the API (safe in the browser).
//
// Days are India days (the business's), whatever the server's or the browser's time zone. A day is kept as its number
// since 1 January 1970, so ranges are plain arithmetic; India has no clock changes.
const DAY = 24 * 60 * 60 * 1000;
const INDIA = 5.5 * 60 * 60 * 1000;

export const PERIODS = [
  { value: "", label: "All time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "last-month", label: "Last month" },
];

/** The day number a moment falls on, in India */
export const dayOf = (date) => Math.floor((new Date(date).getTime() + INDIA) / DAY);
const startOf = (day) => new Date(day * DAY - INDIA);
const isoOf = (day) => new Date(day * DAY).toISOString().slice(0, 10);

/** "2026-12-17" as a day number; null for anything that isn't a real date from 2000 on */
export function parseDay(value) {
  if (typeof value !== "string" || !/^2\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value ? null : time / DAY;
}

/** The first day of the month `offset` months from the one `day` is in */
export function monthStart(day, offset = 0) {
  const date = new Date(day * DAY);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1) / DAY;
}

/**
 * The days a choice covers: { first, last, previous }, first and last included; null means open on that side.
 * from and to ("2026-12-17") win over period; the wrong way round, they're swapped. previous is what to compare with:
 * the same number of days just before, or for a month the same days of the month before. null without a start.
 */
export function resolvePeriod({ period, from, to } = {}, now = new Date()) {
  const today = dayOf(now);
  let first = parseDay(from);
  let last = parseDay(to);
  if (first !== null || last !== null) {
    if (first !== null && last !== null && first > last) [first, last] = [last, first];
    // Nobody has joined after today yet
    last = Math.max(first ?? 0, Math.min(last ?? today, today));
  } else {
    switch (period) {
      case "today":
        first = last = today;
        break;
      case "yesterday":
        first = last = today - 1;
        break;
      case "7d":
        [first, last] = [today - 6, today];
        break;
      case "30d":
        [first, last] = [today - 29, today];
        break;
      case "month": {
        first = monthStart(today);
        const before = monthStart(today, -1);
        return { first, last: today, previous: { first: before, last: Math.min(before + today - first, first - 1) } };
      }
      case "last-month":
        first = monthStart(today, -1);
        last = monthStart(today) - 1;
        return { first, last, previous: { first: monthStart(today, -2), last: first - 1 } };
      default:
        return { first: null, last: null, previous: null };
    }
  }
  return { first, last, previous: first === null ? null : { first: first - (last - first + 1), last: first - 1 } };
}

/** A Prisma condition on a date field for those days; undefined when there's no limit */
export function daysWhere({ first, last }) {
  if (first === null && last === null) return undefined;
  return { ...(first !== null && { gte: startOf(first) }), ...(last !== null && { lt: startOf(last + 1) }) };
}

/** The days as dates for the page: { from: "2026-12-11", to: "2026-12-17" } */
export const daysAsDates = ({ first, last }) => ({ from: first === null ? null : isoOf(first), to: last === null ? null : isoOf(last) });

/**
 * How many of `dates` fall in each day, week (from Monday) or month of the period, empty ones included: at most about 31
 * bars up to a month, 27 up to half a year, then months. Without a start it begins at the earliest date.
 */
export function splitPeriod({ first, last }, dates, now = new Date()) {
  const days = dates.map(dayOf);
  const earliest = days.length ? days.reduce((a, b) => Math.min(a, b)) : null;
  let start = first ?? earliest;
  if (start === null) return { unit: "day", bars: [] };
  const end = Math.max(start, last ?? dayOf(now));
  // A start years before the first sign-up would only add empty bars
  if (end - start > 2 * 366 && earliest !== null) start = earliest;
  const length = end - start + 1;
  const unit = length <= 31 ? "day" : length <= 183 ? "week" : "month";
  // Where the bar containing `day` ends
  const endOf = (day) => (unit === "day" ? day : unit === "week" ? day + 6 - ((day + 3) % 7) : monthStart(day, 1) - 1);
  const bars = [];
  const barOf = new Map();
  for (let day = start; day <= end; ) {
    const until = Math.min(endOf(day), end);
    const bar = { from: isoOf(day), to: isoOf(until), count: 0 };
    for (let d = day; d <= until; d++) barOf.set(d, bar);
    bars.push(bar);
    day = until + 1;
  }
  days.forEach((day) => {
    const bar = barOf.get(day);
    if (bar) bar.count += 1;
  });
  return { unit, bars };
}

const format = (iso, options) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });

/** "17 Dec 2026", "11 to 17 Dec 2026", "28 Nov to 4 Dec 2026", "Up to 17 Dec 2026"; short leaves the year out */
export function datesText({ from, to }, { short = false } = {}) {
  const full = { day: "numeric", month: "short", ...(!short && { year: "numeric" }) };
  if (!from && !to) return "All time";
  if (!from) return `Up to ${format(to, full)}`;
  if (!to) return `From ${format(from, full)}`;
  if (from === to) return format(to, full);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const start = from.slice(0, 7) === to.slice(0, 7) ? { day: "numeric" } : sameYear ? { day: "numeric", month: "short" } : full;
  return `${format(from, start)} to ${format(to, full)}`;
}
