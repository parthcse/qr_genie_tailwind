// Users in the admin area: the list, one user's details, and everything an admin can change on an account.
// Server only. Each change reuses the code customers' own actions go through, and is logged (lib/admin/log.js).
import prisma from "@/lib/prisma";
import { getQrPauseReason, getUserSubscriptionStatus, TRIAL_DAYS } from "@/lib/billing/subscription";
import { pauseActiveQrCodes, restorePlanPausedQrCodes } from "@/lib/billing/subscriptionSync";
import { cancelSubscriptionForUser, CancelError } from "@/lib/billing/cancelSubscription";
import { closeAccount } from "@/lib/accountDeletion";
import { createResetToken } from "@/lib/resetToken";
import { sendPasswordResetEmail, sendTrialReactivatedEmail } from "@/lib/email";
import { checkAccountEmail } from "@/lib/emailCheck";
import { storageUsed } from "@/lib/qr/fileStore";
import { SITE_URL } from "@/lib/site";
import { AdminError } from "./access";
import { logAdminAction } from "./log";
import { planBadge } from "./labels";
import { daysAsDates, daysWhere, resolvePeriod, splitPeriod } from "./period";

export const PAGE_SIZE = 25;
const HOUR = 60 * 60 * 1000;
// "9 December 2026", in India time
const endsOnText = (date) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

const PLAN_FIELDS = {
  role: true, subscriptionPlan: true, subscriptionMonths: true, trialStartedAt: true, trialEndsAt: true,
  subscriptionStartedAt: true, subscriptionEndsAt: true, subscriptionCancelledAt: true, suspendedAt: true,
};

const LIST_FIELDS = {
  id: true, email: true, name: true, company: true, createdAt: true, emailVerifiedAt: true, ...PLAN_FIELDS,
  _count: { select: { qrCodes: { where: { status: { not: "DELETED" } } } } },
};

// Prisma conditions for each filter on the users list (USER_FILTERS in lib/admin/labels.js)
function filterWhere(filter) {
  const now = new Date();
  const notAdmin = { role: { not: "admin" } };
  switch (filter) {
    case "trial":
      return { ...notAdmin, subscriptionPlan: "TRIAL", trialEndsAt: { gte: now } };
    case "paid":
      return { ...notAdmin, subscriptionPlan: "BASIC", subscriptionEndsAt: { gte: now }, subscriptionCancelledAt: null };
    case "cancelled":
      return { ...notAdmin, subscriptionPlan: "BASIC", subscriptionEndsAt: { gte: now }, subscriptionCancelledAt: { not: null } };
    case "ended":
      return {
        ...notAdmin,
        OR: [
          { subscriptionPlan: "TRIAL", trialEndsAt: { lt: now } },
          { subscriptionPlan: "BASIC", subscriptionEndsAt: { lt: now } },
          { subscriptionPlan: "EXPIRED" },
        ],
      };
    case "withcodes":
      return { qrCodes: { some: { status: { not: "DELETED" } } } };
    case "nocodes":
      return { qrCodes: { none: { status: { not: "DELETED" } } } };
    case "unverified":
      return { emailVerifiedAt: null };
    case "suspended":
      return { suspendedAt: { not: null } };
    case "admin":
      return { role: "admin" };
    default:
      return {};
  }
}

const pageNumber = (value) => Math.max(1, Math.min(10_000, Number.parseInt(value, 10) || 1));
export const searchText = (value) => String(value ?? "").trim().slice(0, 100);

// Email, name or company contains the text
function searchWhere(q) {
  const text = searchText(q);
  return text ? { OR: ["email", "name", "company"].map((field) => ({ [field]: { contains: text, mode: "insensitive" } })) } : {};
}

/** One page of users, newest first, matching a search, a filter and when they joined (period, or from and to: ./period.js) */
export async function listUsers({ q, filter, page, period, from, to }) {
  const where = { AND: [filterWhere(filter), searchWhere(q), { createdAt: daysWhere(resolvePeriod({ period, from, to })) }] };
  const current = pageNumber(page);
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select: LIST_FIELDS, orderBy: { createdAt: "desc" }, skip: (current - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  const ids = rows.map((row) => row.id);
  const scans = ids.length
    ? await prisma.qRCode.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _sum: { scanCount: true } })
    : [];
  const scansBy = Object.fromEntries(scans.map((row) => [row.userId, row._sum.scanCount || 0]));
  return {
    total,
    page: current,
    pageSize: PAGE_SIZE,
    users: rows.map(({ _count, ...user }) => ({ ...user, codes: _count.qrCodes, scans: scansBy[user.id] || 0, plan: planBadge(user) })),
  };
}

/**
 * The people who joined in a period (and match the search): how many, how many joined in the period before, what became
 * of them, and the sign-ups per day, week or month. Each count uses the list's own filter, so opening it shows as many.
 * Deleted accounts are gone from the database, so they aren't counted.
 */
export async function usersSummary({ q, period, from, to }, now = new Date()) {
  const days = resolvePeriod({ period, from, to }, now);
  const joined = { createdAt: daysWhere(days) };
  const search = searchWhere(q);
  const count = (filter) => prisma.user.count({ where: { AND: [filterWhere(filter), search, joined] } });
  const [signUps, withCodes, trial, paid, before] = await Promise.all([
    prisma.user.findMany({ where: { AND: [search, joined] }, select: { createdAt: true } }),
    count("withcodes"),
    count("trial"),
    count("paid"),
    days.previous ? prisma.user.count({ where: { AND: [search, { createdAt: daysWhere(days.previous) }] } }) : null,
  ]);
  return {
    ...daysAsDates(days),
    joined: signUps.length,
    withCodes,
    trial,
    paid,
    previous: days.previous ? { ...daysAsDates(days.previous), joined: before } : null,
    chart: splitPeriod(days, signUps.map((user) => user.createdAt), now),
  };
}

async function findUser(id) {
  const user = await prisma.user.findUnique({ where: { id: String(id || "") } });
  if (!user) throw new AdminError("This user doesn't exist any more.", 404);
  return user;
}

/** Everything about one user for their admin page: the account, plan, codes, payments, messages and admin history */
export async function userDetail(id) {
  const user = await findUser(id);
  const [codes, deletedCodes, invoices, messages, actions, bytes, folders] = await Promise.all([
    prisma.qRCode.findMany({
      where: { userId: user.id, status: { not: "DELETED" } },
      select: { id: true, name: true, slug: true, type: true, linkType: true, status: true, deactivatedReason: true, scanCount: true, createdAt: true, targetUrl: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.qRCode.count({ where: { userId: user.id, status: "DELETED" } }),
    prisma.invoice.findMany({
      where: { userId: user.id },
      select: { id: true, number: true, issuedAt: true, paidAt: true, total: true, currency: true, razorpayPaymentId: true, paymentMethod: true, description: true },
      orderBy: { issuedAt: "desc" },
    }),
    prisma.contactMessage.findMany({
      where: { OR: [{ userId: user.id }, { email: { equals: user.email, mode: "insensitive" } }] },
      select: { id: true, topic: true, message: true, createdAt: true, handledAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.adminAction.findMany({ where: { targetType: "user", targetId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    storageUsed(user.id),
    prisma.folder.count({ where: { userId: user.id } }),
  ]);
  const { sessionVersion, emailCodeExpiresAt, emailCodeAttempts, emailCodeSentAt, resetTokenExpires, adminCodeExpiresAt, adminCodeAttempts, adminCodeSentAt, ...account } = user;
  // Codes are paused in the database only when their owner next signs in; scans stop as soon as the plan ends.
  // offReason says why scans show a paused page either way (null: the code works).
  const planReason = getQrPauseReason(user);
  return {
    user: { ...account, plan: planBadge(user), status: getUserSubscriptionStatus(user).status },
    codes: codes.map((code) => ({ ...code, offReason: code.status === "PAUSED" ? code.deactivatedReason || "MANUAL" : planReason })),
    deletedCodes,
    invoices,
    messages,
    actions,
    storageBytes: bytes,
    folders,
    scans: codes.reduce((sum, code) => sum + code.scanCount, 0),
  };
}

// Profile fields an admin may edit, with the longest each may be
const PROFILE_FIELDS = {
  name: 120, telephone: 30, company: 120, address: 300, city: 100, state: 100, zipCode: 20, country: 100,
  billingName: 120, billingCompany: 120, billingAddress: 300, billingCity: 100, billingState: 100, billingZipCode: 20,
  billingCountry: 100, taxId: 30,
};
const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) || null : null);

/** Edits profile and billing details; a new email address has to be real and free, and must be confirmed again */
async function updateProfile(admin, user, body) {
  const data = {};
  const changed = [];
  for (const [field, max] of Object.entries(PROFILE_FIELDS)) {
    if (body[field] === undefined) continue;
    const value = clean(body[field], max);
    if (value !== (user[field] ?? null)) {
      data[field] = value;
      changed.push(field);
    }
  }
  if (typeof body.email === "string" && body.email.trim().toLowerCase() !== user.email) {
    const check = await checkAccountEmail(body.email);
    if (!check.ok) throw new AdminError(check.error);
    const taken = await prisma.user.findUnique({ where: { email: check.email }, select: { id: true } });
    if (taken && taken.id !== user.id) throw new AdminError("That email address already belongs to another account.");
    // The new address hasn't been proved to be theirs: they confirm it with a code the next time they sign in
    Object.assign(data, { email: check.email, emailVerifiedAt: null, pendingEmail: null, emailCodeHash: null, emailCodeExpiresAt: null });
    changed.push("email");
  }
  if (!changed.length) throw new AdminError("Nothing was changed.");
  await prisma.user.update({ where: { id: user.id }, data });
  await logAdminAction(admin, {
    action: "user.profile",
    targetType: "user",
    targetId: user.id,
    targetLabel: data.email || user.email,
    details: { fields: changed, ...(data.email ? { oldEmail: user.email, newEmail: data.email } : {}) },
  });
  return { message: data.email ? "Saved. They'll confirm the new email address with a code when they next sign in." : "Saved." };
}

// "2027-03-31" means the end of that day in India, where the business is
function endOfDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) throw new AdminError("Choose a date.");
  const date = new Date(`${value}T23:59:59.999+05:30`);
  if (Number.isNaN(date.getTime())) throw new AdminError("Choose a valid date.");
  if (date <= new Date()) throw new AdminError("Choose a date in the future.");
  if (date > new Date(Date.now() + 5 * 366 * 24 * HOUR)) throw new AdminError("Choose a date within the next 5 years.");
  return date;
}

const hasRunningSubscription = (user) =>
  !!user.razorpaySubscriptionId && !user.subscriptionCancelledAt && getUserSubscriptionStatus(user).status === "SUBSCRIPTION_ACTIVE";

/** Brings the account's QR codes in line with its new plan: back on if it's active, paused if not */
async function alignCodes(userId) {
  const updated = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, ...PLAN_FIELDS } });
  const reason = getQrPauseReason(updated);
  if (reason) await pauseActiveQrCodes(userId, reason);
  else await restorePlanPausedQrCodes(userId);
  return updated;
}

/**
 * Changes a plan by hand:
 * - "trial": a free trial until a date (a new one, or a longer one);
 * - "paid": a paid plan until a date, without payment (free months, or a payment made another way);
 * - "end": ends access now; their codes pause.
 * An account with a running Razorpay subscription can only be given a later end date: Razorpay would still charge it.
 */
async function changePlan(admin, user, body) {
  refuseAdmin(user, "given a plan");
  const before = planBadge(user).label;
  const running = hasRunningSubscription(user);
  let data;
  if (body.plan === "trial") {
    if (running) throw new AdminError("They have a running paid subscription. Cancel it first, or extend the paid plan instead.");
    data = {
      subscriptionPlan: "TRIAL",
      trialEndsAt: endOfDay(body.until),
      trialStartedAt: user.trialStartedAt || new Date(),
      // A new trial gets its own reminders (lib/billing/trialReminders.js)
      trialEndingEmailAt: null,
      trialTomorrowEmailAt: null,
      trialEndedEmailAt: null,
      trialLastEmailAt: null,
    };
  } else if (body.plan === "paid") {
    const months = [3, 6, 12].includes(Number(body.months)) ? Number(body.months) : user.subscriptionMonths ?? null;
    data = {
      subscriptionPlan: "BASIC",
      subscriptionEndsAt: endOfDay(body.until),
      subscriptionStartedAt: user.subscriptionStartedAt && user.subscriptionStartedAt <= new Date() ? user.subscriptionStartedAt : new Date(),
      subscriptionMonths: months,
    };
  } else if (body.plan === "end") {
    if (running) throw new AdminError("They have a running paid subscription. Cancel it first, so Razorpay stops charging them.");
    // A minute ago: the plan checks compare whole seconds, so "now" could still count as active for a moment
    const ended = new Date(Date.now() - 60 * 1000);
    data =
      user.subscriptionPlan === "BASIC"
        ? { subscriptionEndsAt: ended, subscriptionCancelledAt: user.subscriptionCancelledAt || new Date() }
        : { subscriptionPlan: "TRIAL", trialEndsAt: ended, trialStartedAt: user.trialStartedAt || ended };
  } else {
    throw new AdminError("Choose what to change the plan to.");
  }
  await prisma.user.update({ where: { id: user.id }, data });
  const updated = await alignCodes(user.id);
  const after = planBadge({ ...user, ...updated }).label;
  await logAdminAction(admin, {
    action: "user.plan",
    targetType: "user",
    targetId: user.id,
    targetLabel: user.email,
    details: { from: before, to: after, ...(body.note ? { note: String(body.note).slice(0, 300) } : {}) },
  });
  const until = (date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  // A suspended account's codes stay off whatever its plan
  const codes = getQrPauseReason(updated) ? "" : " Their codes are on.";
  if (body.plan === "end") return { message: "Access ended: their QR codes are paused." };
  if (body.plan === "trial") return { message: `Free trial until ${until(data.trialEndsAt)}.${codes}` };
  return {
    message: `Paid plan until ${until(data.subscriptionEndsAt)}.${codes}${running ? " Their next Razorpay renewal sets the end date again." : ""}`,
  };
}

const refuseAdmin = (user, what) => {
  if (user.role === "admin") throw new AdminError(`Admin accounts can't be ${what} here.`, 403);
};

async function suspend(admin, user, body) {
  refuseAdmin(user, "suspended");
  if (user.suspendedAt) throw new AdminError("This account is already suspended.");
  const reason = clean(body.reason, 300);
  await prisma.user.update({
    where: { id: user.id },
    // Bumping the session version signs them out everywhere at once
    data: { suspendedAt: new Date(), suspendedReason: reason, sessionVersion: { increment: 1 } },
  });
  await pauseActiveQrCodes(user.id, "SUSPENDED");
  await logAdminAction(admin, { action: "user.suspend", targetType: "user", targetId: user.id, targetLabel: user.email, details: reason ? { reason } : null });
  return {
    message: hasRunningSubscription(user)
      ? "Suspended: they're signed out and their codes are paused. Their subscription still renews; cancel it too if they shouldn't be charged."
      : "Suspended: they're signed out and their codes are paused.",
  };
}

async function unsuspend(admin, user) {
  if (!user.suspendedAt) throw new AdminError("This account isn't suspended.");
  await prisma.user.update({ where: { id: user.id }, data: { suspendedAt: null, suspendedReason: null } });
  // Codes the suspension paused come back, unless their plan has ended meanwhile: then they wait for a payment like
  // any plan-paused code. Codes they had paused themselves stay paused.
  const reason = getQrPauseReason({ ...user, suspendedAt: null });
  await prisma.qRCode.updateMany({
    where: { userId: user.id, status: { not: "DELETED" }, deactivatedReason: "SUSPENDED" },
    data: reason ? { status: "PAUSED", deactivatedReason: reason } : { status: "ACTIVE", deactivatedReason: null },
  });
  await logAdminAction(admin, { action: "user.unsuspend", targetType: "user", targetId: user.id, targetLabel: user.email });
  return { message: reason ? "Suspension lifted. Their plan has ended, so their codes stay paused until they subscribe." : "Suspension lifted. They can sign in again and their codes are back on." };
}

/**
 * Gives someone whose trial or plan has ended a new free trial, starting now: TRIAL_DAYS by default, 1 to 30 days.
 * Their codes paused by the plan ending come back on at once (codes they paused or deleted stay as they are), the trial
 * reminder emails start again for the new trial, and unless body.email is false they're emailed that it's active again.
 */
async function reactivateTrial(admin, user, body) {
  refuseAdmin(user, "given a trial");
  if (user.suspendedAt) throw new AdminError("Lift the suspension first: a suspended account's codes stay off whatever its plan.");
  if (hasRunningSubscription(user)) throw new AdminError("They have a running paid subscription, so they don't need a trial.");
  const days = Math.round(Number(body.days ?? TRIAL_DAYS));
  if (!Number.isFinite(days) || days < 1 || days > 30) throw new AdminError("Choose between 1 and 30 days.");
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + days * 24 * HOUR);
  const { status } = getUserSubscriptionStatus(user);
  if (status === "SUBSCRIPTION_ACTIVE") throw new AdminError("Their paid plan is still running, so they don't need a trial.");
  if (status === "TRIAL_ACTIVE" && user.trialEndsAt >= trialEndsAt) {
    throw new AdminError(`Their trial already runs until ${endsOnText(user.trialEndsAt)}. Use Change plan to give them longer.`);
  }

  const before = planBadge(user).label;
  await prisma.user.update({
    where: { id: user.id },
    data: { subscriptionPlan: "TRIAL", trialStartedAt: now, trialEndsAt, trialEndingEmailAt: null, trialTomorrowEmailAt: null, trialEndedEmailAt: null, trialLastEmailAt: null },
  });
  await alignCodes(user.id);
  const codesOn = await prisma.qRCode.count({ where: { userId: user.id, status: "ACTIVE" } });

  let emailed = null;
  if (body.email !== false) {
    emailed = await sendTrialReactivatedEmail({ to: user.email, name: user.name, days, endsOn: endsOnText(trialEndsAt), codes: codesOn });
  }
  await logAdminAction(admin, {
    action: "user.reactivate_trial",
    targetType: "user",
    targetId: user.id,
    targetLabel: user.email,
    details: { days, from: before, until: trialEndsAt, codesOn, emailed },
  });
  const codesText = codesOn ? ` ${codesOn} ${codesOn === 1 ? "code is" : "codes are"} working again.` : "";
  const emailText = emailed === null ? "" : emailed ? " We emailed them." : " The email to them couldn't be sent.";
  return { message: `Free trial reactivated for ${days} ${days === 1 ? "day" : "days"}, until ${endsOnText(trialEndsAt)}.${codesText}${emailText}` };
}

async function verifyEmail(admin, user) {
  if (user.emailVerifiedAt) throw new AdminError("Their email is already confirmed.");
  await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date(), emailCodeHash: null, emailCodeExpiresAt: null, emailCodeAttempts: 0 } });
  await logAdminAction(admin, { action: "user.verify_email", targetType: "user", targetId: user.id, targetLabel: user.email });
  return { message: "Email marked as confirmed." };
}

async function signOut(admin, user) {
  await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
  await logAdminAction(admin, { action: "user.sign_out", targetType: "user", targetId: user.id, targetLabel: user.email });
  return { message: "Signed out of every browser and device." };
}

async function resetPassword(admin, user) {
  if (user.suspendedAt) throw new AdminError("Lift the suspension first: a suspended account can't sign in.");
  const { token, tokenHash } = createResetToken();
  await prisma.user.update({ where: { id: user.id }, data: { resetToken: tokenHash, resetTokenExpires: new Date(Date.now() + HOUR) } });
  const sent = await sendPasswordResetEmail(user.email, `${SITE_URL}/auth/reset-password?token=${token}`, user.name);
  if (!sent) throw new AdminError("The email couldn't be sent. Check the email settings, then try again.", 502);
  await logAdminAction(admin, { action: "user.reset_password", targetType: "user", targetId: user.id, targetLabel: user.email });
  return { message: `A password reset link was sent to ${user.email}. It works for 1 hour.` };
}

async function cancelSubscription(admin, user, body) {
  const note = clean(body.note, 300);
  try {
    const result = await cancelSubscriptionForUser({ userId: user.id, reason: "other", comment: `Cancelled by QR-Genie${note ? `: ${note}` : ""}` });
    if (result.alreadyCancelled) throw new AdminError("Their subscription is already cancelled.");
    await logAdminAction(admin, {
      action: "user.cancel_subscription",
      targetType: "user",
      targetId: user.id,
      targetLabel: user.email,
      details: { endsAt: result.endsAt, refund: result.refund || null, ...(note ? { note } : {}) },
    });
    if (result.refund) return { message: `Cancelled during their free days${result.refund.ok ? `, and ${result.refund.amount} was refunded` : "; the refund failed, so refund it in Razorpay"}.` };
    return { message: "Cancelled. Razorpay won't charge them again; their plan runs until its end date." };
  } catch (error) {
    if (error instanceof CancelError) throw new AdminError(error.message.replace("You don't have", "They don't have"), error.status);
    throw error;
  }
}

async function deleteUser(admin, user, body) {
  refuseAdmin(user, "deleted");
  if (String(body.confirmEmail || "").trim().toLowerCase() !== user.email) {
    throw new AdminError("Type their email address exactly to confirm.");
  }
  try {
    const { refund, removed } = await closeAccount(user);
    await logAdminAction(admin, { action: "user.delete", targetType: "user", targetId: user.id, targetLabel: user.email, details: { removed, refund: refund ? { amount: refund.amount, error: refund.error || null } : null } });
    return { deleted: true, message: `${user.email} was deleted.` };
  } catch (error) {
    if (error instanceof CancelError) throw new AdminError(`${error.message} Nothing has been deleted.`, error.status);
    throw error;
  }
}

const ACTIONS = {
  profile: updateProfile,
  plan: changePlan,
  suspend,
  unsuspend,
  "verify-email": verifyEmail,
  "sign-out": signOut,
  "reset-password": resetPassword,
  "cancel-subscription": cancelSubscription,
  "reactivate-trial": reactivateTrial,
  delete: deleteUser,
};

/** Runs one admin action on a user: POST /api/admin/users/[id] { action, ...fields } */
export async function runUserAction(admin, id, body = {}) {
  const run = ACTIONS[body.action];
  if (!run) throw new AdminError("Unknown action.");
  const user = await findUser(id);
  if (user.id === admin.id && ["suspend", "delete", "sign-out", "plan"].includes(body.action)) {
    throw new AdminError("You can't do that to your own account here.", 403);
  }
  return run(admin, user, body);
}
