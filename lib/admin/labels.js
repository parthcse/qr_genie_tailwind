// Words the admin area shows, shared by its pages and APIs (safe in the browser).
import { getUserSubscriptionStatus } from "@/lib/billing/subscription";
import { planNameFor } from "@/lib/billing/terms";

/** What each AdminAction.action is called in the activity log */
export const ACTION_LABELS = {
  "admin.unlock": "Unlocked the admin area",
  "user.profile": "Edited profile",
  "user.plan": "Changed plan",
  "user.verify_email": "Marked email confirmed",
  "user.sign_out": "Signed out everywhere",
  "user.reset_password": "Sent a password reset link",
  "user.suspend": "Suspended account",
  "user.unsuspend": "Lifted suspension",
  "user.reactivate_trial": "Reactivated free trial",
  "user.cancel_subscription": "Cancelled subscription",
  "user.delete": "Deleted account",
  "qr.pause": "Paused QR code",
  "qr.resume": "Resumed QR code",
  "qr.delete": "Deleted QR code",
  "payment.refund": "Refunded payment",
  "message.handle": "Marked message handled",
  "message.reply": "Replied to message",
  "message.reopen": "Reopened message",
  "message.delete": "Deleted message",
};

/** The filters on the users list */
export const USER_FILTERS = [
  { value: "", label: "All users" },
  { value: "trial", label: "On free trial" },
  { value: "paid", label: "Paying" },
  { value: "cancelled", label: "Cancelled, still running" },
  { value: "ended", label: "Plan ended" },
  { value: "withcodes", label: "Has QR codes" },
  { value: "nocodes", label: "No QR codes yet" },
  { value: "unverified", label: "Email not confirmed" },
  { value: "suspended", label: "Suspended" },
  { value: "admin", label: "Admins" },
];

const shortDate = (value) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * A user's plan in a few words, with a tone for its badge: green (paying), indigo (trial or admin), amber (cancelled
 * but running), grey (ended), red (suspended)
 */
export function planBadge(user) {
  if (user.suspendedAt) return { label: "Suspended", tone: "red" };
  if (user.role === "admin") return { label: "Admin", tone: "indigo" };
  const { status, daysLeft } = getUserSubscriptionStatus(user);
  if (status === "TRIAL_ACTIVE") return { label: `Trial, ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`, tone: "indigo" };
  if (status === "SUBSCRIPTION_ACTIVE") {
    const name = planNameFor(user.subscriptionMonths);
    return user.subscriptionCancelledAt
      ? { label: `${name}, ends ${shortDate(user.subscriptionEndsAt)}`, tone: "amber" }
      : { label: name, tone: "green" };
  }
  if (status === "TRIAL_EXPIRED") return { label: "Trial ended", tone: "grey" };
  if (status === "SUBSCRIPTION_EXPIRED") return { label: "Plan ended", tone: "grey" };
  return { label: "No plan", tone: "grey" };
}

/** Why a QR code is paused, in words */
export function pauseReasonLabel(reason) {
  return (
    {
      MANUAL: "Paused by hand",
      TRIAL_EXPIRED: "Trial ended",
      SUBSCRIPTION_EXPIRED: "Plan ended",
      SUSPENDED: "Owner suspended",
    }[reason] || null
  );
}

/** Amount in paise or cents as money: ₹4,000.00 or $119.97 */
export function money(amountMinor, currency) {
  const value = (Number(amountMinor) || 0) / 100;
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency: currency || "INR" }).format(value);
}
