// The monthly summary emailed to the admin (ADMIN_NOTIFY_EMAIL) on the 1st: who joined the month before, what became of
// them, and the month in numbers next to the one before it. Server only. Started from instrumentation.js on the live
// server.
import prisma from "@/lib/prisma";
import { adminRecipients } from "@/lib/billing/subscriptionEmails";
import { emailConfigured, sendMonthlySummaryEmail } from "@/lib/email";
import { money, planBadge } from "./labels";
import { dayOf, daysWhere, monthStart, resolvePeriod } from "./period";
import { usersSummary } from "./users";

const HOUR = 60 * 60 * 1000;
const SEND_HOUR = 9; // India time
const LAST_DAY = 7; // a server that was down on the 1st still sends it, up to this day
const NAMES = 15; // people listed by name in the email

const notAdmin = { role: { not: "admin" } };
const monthName = (day, options) => new Date(day * 24 * HOUR).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC", ...options });

// What happened on the site in those days
async function activity(days) {
  const when = daysWhere(days);
  const [payments, cancelled, trialsEnded, codes, scans, messages] = await Promise.all([
    prisma.invoice.groupBy({ by: ["currency"], where: { paidAt: when }, _sum: { total: true }, _count: true }),
    prisma.user.count({ where: { ...notAdmin, subscriptionCancelledAt: when } }),
    prisma.user.count({ where: { ...notAdmin, subscriptionPlan: "TRIAL", trialEndsAt: when } }),
    prisma.qRCode.count({ where: { createdAt: when } }),
    prisma.scanEvent.count({ where: { createdAt: when, blockedByStatus: false } }),
    prisma.contactMessage.count({ where: { createdAt: when } }),
  ]);
  const paid = ["INR", "USD"].map((c) => payments.find((row) => row.currency === c)).filter(Boolean);
  return {
    payments: payments.reduce((sum, row) => sum + row._count, 0),
    revenue: paid.map((row) => money(row._sum.total, row.currency)).join(" + ") || money(0, "INR"),
    cancelled,
    trialsEnded,
    codes,
    scans,
    messages,
  };
}

/** Everything the email says about the month before `now`. The figures on who joined are the users page's "Last month". */
export async function monthlySummary(now = new Date()) {
  const days = resolvePeriod({ period: "last-month" }, now);
  const running = { gte: now };
  const [joined, month, before, people, total, trials, paying] = await Promise.all([
    usersSummary({ period: "last-month" }, now),
    activity(days),
    activity(days.previous),
    prisma.user.findMany({
      where: { createdAt: daysWhere(days) },
      orderBy: { createdAt: "desc" },
      take: NAMES,
      select: {
        name: true, email: true, createdAt: true, role: true, subscriptionPlan: true, subscriptionMonths: true, trialEndsAt: true,
        subscriptionStartedAt: true, subscriptionEndsAt: true, subscriptionCancelledAt: true, suspendedAt: true,
      },
    }),
    prisma.user.count(),
    prisma.user.count({ where: { ...notAdmin, subscriptionPlan: "TRIAL", trialEndsAt: running } }),
    prisma.user.count({ where: { ...notAdmin, subscriptionPlan: "BASIC", subscriptionEndsAt: running, subscriptionCancelledAt: null } }),
  ]);
  return {
    month: monthName(days.first),
    title: monthName(days.first, { year: "numeric" }),
    previousMonth: monthName(days.previous.first),
    joined,
    people: people.map((user) => ({ name: user.name, email: user.email, joinedAt: user.createdAt, plan: planBadge(user).label })),
    numbers: { month, before },
    now: { total, trials, paying },
  };
}

/** Sends last month's summary if it's due and hasn't gone yet. Returns the month it sent ("2026-12"), else null. */
export async function sendMonthlySummary(now = new Date()) {
  const today = dayOf(now);
  const first = monthStart(today);
  const hour = new Date(now.getTime() + 5.5 * HOUR).getUTCHours();
  if (today - first >= LAST_DAY || (today === first && hour < SEND_HOUR)) return null;

  const month = new Date(monthStart(today, -1) * 24 * HOUR).toISOString().slice(0, 7);
  const id = `monthly-summary:${month}`;
  // Claimed before sending: the id is unique, so it goes once even if two servers run this at the same time
  const { count } = await prisma.sentReport.createMany({ data: [{ id }], skipDuplicates: true });
  if (!count) return null;
  let sent = false;
  try {
    sent = await sendMonthlySummaryEmail({ to: adminRecipients(), summary: await monthlySummary(now) });
  } finally {
    // Not sent: released for the next hourly run (without email settings it was only logged, so leave it)
    if (!sent && emailConfigured()) await prisma.sentReport.deleteMany({ where: { id } });
  }
  return sent ? month : null;
}

let started = false;

/** Checks a minute after the server starts, then every hour */
export function startMonthlySummary() {
  if (started) return;
  started = true;
  const run = () =>
    sendMonthlySummary()
      .then((month) => month && console.log(`Monthly summary sent: ${month}`))
      .catch((error) => console.error("Monthly summary:", error.message));
  setTimeout(run, 60 * 1000).unref?.();
  setInterval(run, HOUR).unref?.();
}
