import { adminApi, AdminError } from "@/lib/admin/access";
import { runUserAction, userDetail } from "@/lib/admin/users";
import { isRateLimited } from "@/lib/rateLimit";

/**
 * GET /api/admin/users/[id]: everything about one user.
 * POST /api/admin/users/[id] { action, ... }: profile, plan, suspend, unsuspend, verify-email, sign-out, reset-password,
 * cancel-subscription or delete (lib/admin/users.js).
 */
export default adminApi(["GET", "POST"], async (req, res, admin) => {
  if (req.method === "GET") return res.status(200).json(await userDetail(req.query.id));
  if (isRateLimited(`admin-user-action:${admin.id}`, 60 * 1000, 30)) throw new AdminError("Too many changes at once. Please wait a minute.", 429);
  return res.status(200).json(await runUserAction(admin, req.query.id, req.body || {}));
});
