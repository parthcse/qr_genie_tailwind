// Runs once when the server starts (Next.js instrumentation), on a production server only, never in `next dev`, so a
// local copy doesn't email anyone or read the real mailbox:
// - the hourly free-trial reminder emails (lib/billing/trialReminders.js); TRIAL_REMINDERS=off switches them off;
// - the monthly summary emailed to the admin on the 1st (lib/admin/monthlySummary.js); MONTHLY_SUMMARY=off switches it off;
// - reading customers' emailed answers into the admin area's conversations every 2 minutes (lib/inboxSync.js), once
//   IMAP_HOST, IMAP_USER and IMAP_PASS are set; INBOX_SYNC=off switches it off.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.TRIAL_REMINDERS !== "off") {
    const { startTrialReminders } = await import("./lib/billing/trialReminders");
    startTrialReminders();
  }
  if (process.env.MONTHLY_SUMMARY !== "off") {
    const { startMonthlySummary } = await import("./lib/admin/monthlySummary");
    startMonthlySummary();
  }
  if (process.env.INBOX_SYNC !== "off") {
    const { startInboxSync } = await import("./lib/inboxSync");
    startInboxSync();
  }
}
