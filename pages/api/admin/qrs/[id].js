import { adminApi, AdminError } from "@/lib/admin/access";
import { runCodeAction } from "@/lib/admin/codes";
import { isRateLimited } from "@/lib/rateLimit";

/** POST /api/admin/qrs/[id] { action: "pause" | "resume" | "delete" } */
export default adminApi(["POST"], async (req, res, admin) => {
  if (isRateLimited(`admin-qr-action:${admin.id}`, 60 * 1000, 60)) throw new AdminError("Too many changes at once. Please wait a minute.", 429);
  return res.status(200).json(await runCodeAction(admin, req.query.id, req.body || {}));
});
