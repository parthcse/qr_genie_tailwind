import { adminApi, AdminError } from "@/lib/admin/access";
import { runMessageAction } from "@/lib/admin/messages";
import { isRateLimited } from "@/lib/rateLimit";

/**
 * POST /api/admin/messages/[id]:
 * { action: "reply", subject, body, quote?, markHandled? } emails our reply and adds it to the conversation;
 * { action: "handle" | "reopen" | "delete" }.
 */
export default adminApi(["POST"], async (req, res, admin) => {
  const body = req.body || {};
  if (body.action === "reply" && isRateLimited(`admin-reply:${admin.id}`, 10 * 60 * 1000, 30)) {
    throw new AdminError("Too many replies at once. Please wait a few minutes.", 429);
  }
  return res.status(200).json(await runMessageAction(admin, req.query.id, body));
});
