import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { clearLoginSession, getUserFromRequest } from "@/lib/auth";
import { isRateLimited } from "@/lib/rateLimit";
import { accountDataSummary, closeAccount, planState } from "@/lib/accountDeletion";
import { CancelError } from "@/lib/billing/cancelSubscription";
import { DELETE_ACCOUNT_WORD } from "@/lib/site";

const ADMIN_REFUSED = "Admin accounts can't be deleted here. Ask another admin, or remove the admin role first.";

/**
 * GET /api/account/delete: what deleting the signed-in account would remove, and what happens to its plan.
 * POST /api/account/delete { confirmation, password }: permanently deletes it. confirmation must be the word CONFIRM
 * and the password correct, so an unattended or stolen session can't do it. The subscription is stopped first: if
 * that fails nothing is deleted, because an account must never go while it can still be charged (lib/accountDeletion.js).
 */
export default async function handler(req, res) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  if (req.method === "GET") {
    try {
      return res.status(200).json({ ...(await accountDataSummary(user.id)), plan: planState(user), canDelete: user.role !== "admin" });
    } catch (error) {
      console.error("Account deletion summary failed:", error);
      return res.status(500).json({ error: "Something went wrong. Please try again." });
    }
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // The site's owner mustn't be able to lock themselves out of the admin pages
  if (user.role === "admin") {
    return res.status(403).json({ error: ADMIN_REFUSED });
  }
  if (isRateLimited(`delete-account:${user.id}`, 15 * 60 * 1000, 5)) {
    return res.status(429).json({ error: "Too many attempts. Please wait 15 minutes and try again." });
  }

  try {
    const { confirmation, password } = req.body || {};
    if (String(confirmation ?? "").trim().toUpperCase() !== DELETE_ACCOUNT_WORD) {
      return res.status(400).json({ error: `Type ${DELETE_ACCOUNT_WORD} to confirm.` });
    }

    const account = await prisma.user.findUnique({ where: { id: user.id }, select: { password: true } });
    if (!password || !(await bcrypt.compare(String(password).slice(0, 128), account.password))) {
      return res.status(400).json({ error: "Your password is incorrect." });
    }

    const { refund } = await closeAccount(user);
    clearLoginSession(res);
    return res.status(200).json({ deleted: true, refund: refund ? { amount: refund.amount, ok: !refund.error } : null });
  } catch (error) {
    if (error instanceof CancelError) {
      return res.status(error.status).json({ error: `${error.message} Nothing has been deleted.` });
    }
    console.error("Account deletion failed:", error);
    return res.status(500).json({ error: "Your account couldn't be deleted just now. Nothing has been lost; please try again, or contact us." });
  }
}
