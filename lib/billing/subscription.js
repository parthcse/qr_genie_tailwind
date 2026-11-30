/**
 * Central subscription status utility.
 * All date checks use UTC.
 * Use this helper in API routes, dashboard UI, and QR guards.
 */
import { planNameFor } from "./terms";

// Plan constants
const TRIAL_DAYS = 7; // Length of the free trial for new accounts (accounts keep the trial length they signed up with)
const TRIAL_QR_LIMIT = 2; // Maximum QR codes during free trial
const PAID_PLANS = ["BASIC"]; // "BASIC" = any paid plan (3, 6 or 12 months; User.subscriptionMonths says which)
// Paid QR codes keep redirecting this long after subscriptionEndsAt, so a renewal charge that
// lands a little late doesn't take a customer's printed codes offline.
const RENEWAL_GRACE_MS = 3 * 24 * 60 * 60 * 1000;
// Admin accounts (the site's owner) are free: every feature, no limits, nothing to renew, whatever their plan dates say
const ADMIN_PLAN_NAME = "Admin plan";

// The user fields the plan checks below need: select just these when loading a QR code's owner (scan pages)
const PLAN_STATUS_FIELDS = {
  id: true,
  role: true,
  subscriptionPlan: true,
  trialEndsAt: true,
  subscriptionStartedAt: true,
  subscriptionEndsAt: true,
  subscriptionCancelledAt: true,
  suspendedAt: true,
};

/**
 * @param {Object} user - User from DB (or auth) with role, subscriptionPlan, trialStartedAt, trialEndsAt, subscriptionStartedAt, subscriptionEndsAt
 * @returns {{ status: string, daysLeft: number | null, planName: string | null, adminPlan?: boolean }}
 */
function getUserSubscriptionStatus(user) {
  if (!user) {
    return { status: "NONE", daysLeft: null, planName: null };
  }

  if (user.role === "admin") {
    return { status: "SUBSCRIPTION_ACTIVE", daysLeft: null, planName: ADMIN_PLAN_NAME, adminPlan: true };
  }

  const now = new Date();
  const nowUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()));

  const trialEndsAt = user.trialEndsAt ? new Date(user.trialEndsAt) : null;
  const subscriptionEndsAt = user.subscriptionEndsAt ? new Date(user.subscriptionEndsAt) : null;

  // Trial is active if current UTC date <= trialEndsAt
  if (user.subscriptionPlan === "TRIAL" && trialEndsAt && nowUtc <= trialEndsAt) {
    const diffMs = trialEndsAt - nowUtc;
    const daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    return { status: "TRIAL_ACTIVE", daysLeft, planName: "Free Trial" };
  }

  // Trial expired
  if (user.subscriptionPlan === "TRIAL" && trialEndsAt && nowUtc > trialEndsAt) {
    return { status: "TRIAL_EXPIRED", daysLeft: null, planName: null };
  }

  // Subscription is active if current UTC date <= subscriptionEndsAt (paid plans)
  if (user.subscriptionPlan === "BASIC" && subscriptionEndsAt && nowUtc <= subscriptionEndsAt) {
    const diffMs = subscriptionEndsAt - nowUtc;
    const daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    return { status: "SUBSCRIPTION_ACTIVE", daysLeft, planName: planNameFor(user.subscriptionMonths) };
  }

  // Subscription expired (paid plans)
  if (user.subscriptionPlan === "BASIC" && subscriptionEndsAt && nowUtc > subscriptionEndsAt) {
    return { status: "SUBSCRIPTION_EXPIRED", daysLeft: null, planName: null };
  }

  return { status: "NONE", daysLeft: null, planName: null };
}

/**
 * Returns true if user can create QR codes (trial active or subscription active).
 */
function canCreateQR(user) {
  const { status } = getUserSubscriptionStatus(user);
  return status === "TRIAL_ACTIVE" || status === "SUBSCRIPTION_ACTIVE";
}

/**
 * Returns the deactivatedReason a user's QR codes should be paused with, or null while they may keep serving scans.
 * @param {Object|null} user - QR owner; codes without an owner are not plan-gated
 * @returns {"SUSPENDED" | "TRIAL_EXPIRED" | "SUBSCRIPTION_EXPIRED" | null}
 */
function getQrPauseReason(user) {
  if (!user) return null;
  // Suspended in the admin area: everything they made stays off until it's lifted, whatever their plan
  if (user.suspendedAt) return "SUSPENDED";
  const { status } = getUserSubscriptionStatus(user);
  if (status === "TRIAL_ACTIVE" || status === "SUBSCRIPTION_ACTIVE") return null;
  // A cancelled subscription has no renewal on the way, so its codes pause on the end date itself
  if (
    user.subscriptionPlan === "BASIC" &&
    user.subscriptionEndsAt &&
    !user.subscriptionCancelledAt &&
    Date.now() - new Date(user.subscriptionEndsAt).getTime() < RENEWAL_GRACE_MS
  ) {
    return null;
  }
  return user.subscriptionStartedAt ? "SUBSCRIPTION_EXPIRED" : "TRIAL_EXPIRED";
}

/**
 * Returns the maximum number of QR codes a user can create based on their subscription status.
 * @param {Object} user - User object
 * @returns {number} Maximum QR codes allowed (Infinity for paid plans, TRIAL_QR_LIMIT for trial)
 */
function getQRCodeLimit(user) {
  const { status } = getUserSubscriptionStatus(user);
  if (status === "TRIAL_ACTIVE") {
    return TRIAL_QR_LIMIT;
  }
  if (status === "SUBSCRIPTION_ACTIVE") {
    // Paid plans have unlimited (or very high limit)
    return Infinity;
  }
  return 0; // No access
}

/**
 * Checks if user has reached their QR code limit.
 * @param {Object} user - User object
 * @param {number} currentQRCount - Current number of QR codes user has
 * @returns {{ canCreate: boolean, limit: number, current: number, reason: string | null }}
 */
async function checkQRCodeLimit(user, currentQRCount) {
  const limit = getQRCodeLimit(user);
  const { status } = getUserSubscriptionStatus(user);
  
  if (status === "TRIAL_EXPIRED" || status === "SUBSCRIPTION_EXPIRED" || status === "NONE") {
    return {
      canCreate: false,
      limit: 0,
      current: currentQRCount,
      reason: status === "TRIAL_EXPIRED" 
        ? "Your free trial has ended. Choose a plan to continue creating QR codes."
        : "Your subscription has expired. Please renew to continue creating QR codes."
    };
  }

  if (currentQRCount >= limit) {
    return {
      canCreate: false,
      limit,
      current: currentQRCount,
      reason: status === "TRIAL_ACTIVE"
        ? `You've reached the ${TRIAL_QR_LIMIT} QR code limit for the free trial. Choose a plan to create unlimited QR codes.`
        : "QR code limit reached."
    };
  }

  return {
    canCreate: true,
    limit,
    current: currentQRCount,
    reason: null
  };
}

export { getUserSubscriptionStatus, canCreateQR, getQrPauseReason, getQRCodeLimit, checkQRCodeLimit, TRIAL_DAYS, TRIAL_QR_LIMIT, PAID_PLANS, PLAN_STATUS_FIELDS };
