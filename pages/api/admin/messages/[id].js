import { adminApi } from "@/lib/admin/access";
import { runMessageAction } from "@/lib/admin/messages";

/** POST /api/admin/messages/[id] { action: "handle" | "reopen" | "delete" } */
export default adminApi(["POST"], async (req, res, admin) => res.status(200).json(await runMessageAction(admin, req.query.id, req.body || {})));
