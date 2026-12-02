// Runs once when the server starts (Next.js instrumentation). Starts the hourly free-trial reminder emails
// (lib/billing/trialReminders.js) on a production server only, never in `next dev`, so a local copy doesn't email
// anyone. TRIAL_REMINDERS=off switches them off.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production" || process.env.TRIAL_REMINDERS === "off") return;
  const { startTrialReminders } = await import("./lib/billing/trialReminders");
  startTrialReminders();
}
