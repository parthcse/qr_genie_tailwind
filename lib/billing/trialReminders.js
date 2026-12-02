// Free-trial reminder emails, for people on a trial who haven't bought a plan. Server only.
// Three, each sent once per trial (lib/email.js sendTrialReminderEmail):
//   "ending" - in the last 24 hours of the trial;
//   "ended"  - from a day after it ended (up to 3 days after, so a server that was down doesn't send it late);
//   "last"   - from 5 days after it ended (up to 8 days after); the last one.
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
  { stage: "ending", field: "trialEndingEmailAt", window: (now) => ({ gt: now, lte: new Date(now.getTime() + DAY) }) },
  { stage: "ended", field: "trialEndedEmailAt", window: (now) => ({ lte: new Date(now.getTime() - DAY), gt: new Date(now.getTime() - 3 * DAY) }) },
  { stage: "last", field: "trialLastEmailAt", window: (now) => ({ lte: new Date(now.getTime() - 5 * DAY), gt: new Date(now.getTime() - 8 * DAY) }) },
];

/** Sends every reminder that's due. Returns how many of each went: { ending, ended, last } */
export async function sendTrialReminders(now = new Date()) {
  const sent = { ending: 0, ended: 0, last: 0 };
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
      select: { id: true, email: true, name: true, trialEndsAt: true },
      take: BATCH,
    });
    for (const user of due) {
      const claimed = await prisma.user.updateMany({ where: { id: user.id, [field]: null, subscriptionPlan: "TRIAL" }, data: { [field]: new Date() } });
      if (!claimed.count) continue;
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
        const total = sent.ending + sent.ended + sent.last;
        if (total) console.log(`Trial reminders sent: ${sent.ending} ending, ${sent.ended} ended, ${sent.last} last`);
      })
      .catch((error) => console.error("Trial reminders:", error.message));
  setTimeout(run, 60 * 1000).unref?.();
  setInterval(run, HOUR).unref?.();
}
