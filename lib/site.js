// Site-wide facts shown to users. Safe to import from pages and components.
export const SUPPORT_EMAIL = "info@qr-genie.co";

// Public site address without a trailing slash, for absolute links (sign-up QR codes, share links)
export const SITE_URL = (process.env.NEXT_PUBLIC_BASE_URL || "https://qr-genie.co").replace(/\/$/, "");

// Topics offered on the contact form; the value is stored with each message
export const CONTACT_TOPICS = [
  { value: "general", label: "General question" },
  { value: "billing", label: "Billing or subscription" },
  { value: "cancel", label: "Cancel my subscription" },
  { value: "refund", label: "Refund request" },
  { value: "technical", label: "Something isn't working" },
  { value: "privacy", label: "My data and privacy" },
];

// The contact form keeps the sender's name and email here (sessionStorage) for the thank-you page, so they never go in the
// address bar, where analytics would record them
export const CONTACT_SENT_KEY = "qrgenie.contactSent";

// What the free trial includes (billing page)
export const TRIAL_PLAN_FEATURES = [
  "7 days of full access",
  "Create up to 2 QR codes",
  "All QR code types",
  "Dynamic link updates",
  "Scan analytics",
  "No card needed",
];

// What every paid plan (3, 6 or 12 months) includes: billing page and the plan-activated email. The pricing pages show
// the longer "All plans include" list (components/landing/PricingCards.js).
export const PAID_PLAN_FEATURES = [
  "Unlimited QR codes and scans",
  "All QR code types",
  "Change links anytime",
  "Scan analytics",
  "Email support",
  "Cancel anytime",
];

// Optional answers when a customer cancels their plan (billing page); the label is stored with the cancellation
export const CANCEL_REASONS = [
  { value: "too_expensive", label: "It's too expensive" },
  { value: "not_using", label: "I'm not using it enough" },
  { value: "missing_feature", label: "It's missing something I need" },
  { value: "switching", label: "I'm moving to another service" },
  { value: "short_term", label: "I only needed it for a short time" },
  { value: "other", label: "Something else" },
];

// What people type to confirm deleting their account (components/dashboard/DeleteAccountModal.js)
export const DELETE_ACCOUNT_WORD = "CONFIRM";

// The page people land on when they open the dashboard
export const DASHBOARD_HOME = "/dashboard/analytics";

/**
 * A dashboard address to go back to after logging in (?next= on the login page, set by accountRedirect in lib/auth.js),
 * or null. Only /dashboard pages of this site, so the link can't send anyone elsewhere.
 */
export function safeReturnPath(value) {
  const path = typeof value === "string" ? value : "";
  return /^\/dashboard(\/[A-Za-z0-9_\-/]*)?(\?[A-Za-z0-9_\-=&%.]*)?$/.test(path) && !path.includes("//") ? path : null;
}

export const LEGAL_LAST_UPDATED = "5 November 2026";
