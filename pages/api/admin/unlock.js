import { adminApi, AdminError, clearUnlockCookie, setUnlockCookie } from "@/lib/admin/access";
import { checkAdminCode, sendAdminCode } from "@/lib/admin/unlock";
import { logAdminAction } from "@/lib/admin/log";
import { isRateLimited } from "@/lib/rateLimit";

/**
 * The lock on the admin area (lib/admin/access.js), for signed-in admins only:
 * POST { send: true } emails a 6-digit code; POST { code } checks it and unlocks this browser; DELETE locks it again.
 */
export default adminApi(
  ["POST", "DELETE"],
  async (req, res, admin) => {
    if (req.method === "DELETE") {
      clearUnlockCookie(res);
      return res.status(200).json({ locked: true });
    }
    if (isRateLimited(`admin-unlock:${admin.id}`, 15 * 60 * 1000, 20)) {
      throw new AdminError("Too many attempts. Please wait 15 minutes.", 429);
    }
    const { send, code } = req.body || {};
    if (send) {
      const result = await sendAdminCode(admin);
      if (result.wait) throw new AdminError(`Please wait ${result.wait} seconds before asking for another code.`, 429);
      if (!result.sent) throw new AdminError("The code couldn't be emailed. Check the email settings, then try again.", 502);
      return res.status(200).json({ sent: true });
    }
    const check = await checkAdminCode(admin.id, code);
    if (!check.ok) throw new AdminError(check.message);
    setUnlockCookie(res, admin);
    await logAdminAction(admin, { action: "admin.unlock", targetType: "admin", targetId: admin.id, targetLabel: admin.email });
    return res.status(200).json({ unlocked: true });
  },
  { allowLocked: true }
);
