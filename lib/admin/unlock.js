// The emailed 6-digit code that unlocks the admin area (pages/api/admin/unlock.js). Server only.
// It works like the sign-up code (lib/emailVerification.js) but in its own fields, so asking for one never disturbs an
// email change in progress: only an HMAC of the code is stored, it expires, and wrong guesses are capped.
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { sendAdminCodeEmail } from "@/lib/email";

export const ADMIN_CODE_MINUTES = 10;
const MAX_WRONG_TRIES = 5;
const RESEND_SECONDS = 60;

const hashCode = (userId, code) => crypto.createHmac("sha256", process.env.JWT_SECRET || "").update(`${userId}:admin-unlock:${code}`).digest("hex");

/** Seconds until another code may be sent (0 = now) */
function waitSeconds(sentAt) {
  if (!sentAt) return 0;
  return Math.max(0, Math.ceil(RESEND_SECONDS - (Date.now() - new Date(sentAt).getTime()) / 1000));
}

/** Emails a new code to the admin, replacing any earlier one. Returns { sent } or { wait } (seconds to wait first). */
export async function sendAdminCode(admin) {
  const current = await prisma.user.findUnique({ where: { id: admin.id }, select: { adminCodeSentAt: true } });
  const wait = waitSeconds(current?.adminCodeSentAt);
  if (wait > 0) return { wait };

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.user.update({
    where: { id: admin.id },
    data: {
      adminCodeHash: hashCode(admin.id, code),
      adminCodeExpiresAt: new Date(Date.now() + ADMIN_CODE_MINUTES * 60 * 1000),
      adminCodeAttempts: 0,
      adminCodeSentAt: new Date(),
    },
  });
  const sent = await sendAdminCodeEmail({ to: admin.email, name: admin.name, code, minutes: ADMIN_CODE_MINUTES });
  // A failed send shouldn't make them wait out the cooldown
  if (!sent) await prisma.user.update({ where: { id: admin.id }, data: { adminCodeSentAt: null } });
  return { sent };
}

/**
 * Checks a code. Every guess first takes one try in a single conditional UPDATE, so parallel guesses can't go past
 * MAX_WRONG_TRIES. A right code is used up. Returns { ok: true } or { ok: false, message }.
 */
export async function checkAdminCode(adminId, rawCode) {
  const code = String(rawCode ?? "").replace(/\D/g, "");
  const row = await prisma.user.findUnique({
    where: { id: adminId },
    select: { adminCodeHash: true, adminCodeExpiresAt: true },
  });
  if (!row?.adminCodeHash) return { ok: false, message: "Ask for a code first." };
  if (!row.adminCodeExpiresAt || row.adminCodeExpiresAt < new Date()) return { ok: false, message: "That code has expired. Send a new one." };

  const reserved = await prisma.user.updateMany({
    where: { id: adminId, adminCodeAttempts: { lt: MAX_WRONG_TRIES } },
    data: { adminCodeAttempts: { increment: 1 } },
  });
  if (reserved.count === 0) return { ok: false, message: "Too many wrong codes. Send a new one." };

  const expected = Buffer.from(row.adminCodeHash, "hex");
  const given = Buffer.from(hashCode(adminId, code), "hex");
  if (code.length === 6 && expected.length === given.length && crypto.timingSafeEqual(expected, given)) {
    await prisma.user.update({ where: { id: adminId }, data: { adminCodeHash: null, adminCodeExpiresAt: null, adminCodeAttempts: 0 } });
    return { ok: true };
  }
  const { adminCodeAttempts } = await prisma.user.findUnique({ where: { id: adminId }, select: { adminCodeAttempts: true } });
  const left = Math.max(0, MAX_WRONG_TRIES - adminCodeAttempts);
  return { ok: false, message: left ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Send a new one." };
}
