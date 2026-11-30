import { adminApi } from "@/lib/admin/access";
import { listMessages } from "@/lib/admin/messages";

/** GET /api/admin/messages?q=&view=open|handled|all&page=: one page of contact form messages */
export default adminApi(["GET"], async (req, res) => res.status(200).json(await listMessages(req.query)));
