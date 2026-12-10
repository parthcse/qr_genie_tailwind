// Free-trial reminder emails, for people on a trial who haven't bought a plan. Server only.
// Four, each sent once per trial (lib/email.js sendTrialReminderEmail):
//   "ending"   - 2 days before the trial ends (48 to 24 hours before; a trial that starts with less than a day left
//                gets only the next one);
//   "tomorrow" - 24 hours before it ends (in its last day);
//   "ended"    - as soon as it has ended (the first hourly run after; up to 2 days after, so a server that was down
//                doesn't send it late);
//   "last"     - from 3 days after it ended (up to 6 days after); the last one.
// Each send is claimed first with a conditional update (the User's trial*EmailAt field), so a reminder never goes twice,
// even if two servers run this at once; a send that fails is released and tried again on the next run.
// Admins, suspended accounts and unconfirmed email addresses get none. Started from instrumentation.js on the live server.
import prisma from "@/lib/prisma";
import { sendTrialReminderEmail, emailConfigured } from "@/lib/email";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const BATCH = 200;
const dateText = (date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(date);

// Which trials each reminder is for, as of `now`
export const STAGES = [
  { stage: "ending", field: "trialEndingEmailAt", window: (now) => ({ gt: new Date(now.getTime() + DAY), lte: new Date(now.getTime() + 2 * DAY) }) },
  { stage: "tomorrow", field: "trialTomorrowEmailAt", window: (now) => ({ gt: now, lte: new Date(now.getTime() + DAY) }) },
  { stage: "ended", field: "trialEndedEmailAt", window: (now) => ({ lte: now, gt: new Date(now.getTime() - 2 * DAY) }) },
  { stage: "last", field: "trialLastEmailAt", window: (now) => ({ lte: new Date(now.getTime() - 3 * DAY), gt: new Date(now.getTime() - 6 * DAY) }) },
];

/** Sends every reminder that's due. Returns how many of each went: { ending, tomorrow, ended, last } */
export async function sendTrialReminders(now = new Date()) {
  const sent = { ending: 0, tomorrow: 0, ended: 0, last: 0 };
  for (const { stage, field, window } of STAGES) {
    const due = await prisma.user.findMany({
      where: {
        subscriptionPlan: "TRIAL", // buying a plan (even during the free days) makes it BASIC
        role: { not: "admin" },
        suspendedAt: null,
        emailVerifiedAt: { not: null },
        trialEndsAt: window(now),
        [field]: null,
      },
      select: { id: true, email: true, name: true, trialEndsAt: true, trialEndingEmailAt: true },
      take: BATCH,
    });
    for (const user of due) {
      const claimed = await prisma.user.updateMany({ where: { id: user.id, [field]: null, subscriptionPlan: "TRIAL" }, data: { [field]: new Date() } });
      if (!claimed.count) continue;
      // Before the 24-hour email existed, the first one went out inside the last day too, already saying "ends
      // tomorrow". Don't send the same news twice: leave it marked as done.
      if (stage === "tomorrow" && user.trialEndingEmailAt && user.trialEndsAt.getTime() - user.trialEndingEmailAt.getTime() <= DAY) continue;
      try {
        const [codes, scans] = await Promise.all([
          prisma.qRCode.count({ where: { userId: user.id, status: { not: "DELETED" } } }),
          prisma.qRCode.aggregate({ where: { userId: user.id, status: { not: "DELETED" } }, _sum: { scanCount: true } }),
        ]);
        const ok = await sendTrialReminderEmail({
          to: user.email,
          name: user.name,
          stage,
          endsOn: dateText(user.trialEndsAt),
          // "in 2 days" or "tomorrow": a trial given for a day or two is already that close when it starts
          daysLeft: Math.max(1, Math.ceil((user.trialEndsAt.getTime() - now.getTime()) / DAY)),
          codes,
          scans: scans._sum.scanCount || 0,
        });
        // Not sent: release it for the next run (without email settings it was only logged, so leave it)
        if (!ok && emailConfigured()) await prisma.user.update({ where: { id: user.id }, data: { [field]: null } });
        else sent[stage] += 1;
      } catch (error) {
        console.error(`Trial reminder (${stage}) for ${user.id}:`, error.message);
        await prisma.user.update({ where: { id: user.id }, data: { [field]: null } }).catch(() => {});
      }
    }
  }
  return sent;
}

let started = false;

/** Runs sendTrialReminders a minute after the server starts, then every hour */
export function startTrialReminders() {
  if (started) return;
  started = true;
  const run = () =>
    sendTrialReminders()
      .then((sent) => {
        const total = sent.ending + sent.tomorrow + sent.ended + sent.last;
        if (total) console.log(`Trial reminders sent: ${sent.ending} ending, ${sent.tomorrow} tomorrow, ${sent.ended} ended, ${sent.last} last`);
      })
      .catch((error) => console.error("Trial reminders:", error.message));
  setTimeout(run, 60 * 1000).unref?.();
  setInterval(run, HOUR).unref?.();
}
