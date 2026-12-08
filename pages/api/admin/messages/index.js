import { adminApi, AdminError } from "@/lib/admin/access";
import { checkInbox, listMessages } from "@/lib/admin/messages";
import { isRateLimited } from "@/lib/rateLimit";

/**
 * GET /api/admin/messages?q=&view=open|handled|all&page=: one page of conversations, with the mailbox's status.
 * POST /api/admin/messages { action: "check-inbox" }: reads customers' new emailed answers now (lib/inboxSync.js).
 */
export default adminApi(["GET", "POST"], async (req, res, admin) => {
  if (req.method === "GET") return res.status(200).json(await listMessages(req.query));
  if (req.body?.action !== "check-inbox") throw new AdminError("Unknown action.");
  if (isRateLimited(`admin-check-inbox:${admin.id}`, 60 * 1000, 6)) throw new AdminError("Please wait a minute before checking again.", 429);
  return res.status(200).json(await checkInbox());
});
