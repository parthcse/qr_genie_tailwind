import { adminApi } from "@/lib/admin/access";
import { listCodes } from "@/lib/admin/codes";

/** GET /api/admin/qrs?q=&status=&type=&page=: one page of every user's QR codes */
export default adminApi(["GET"], async (req, res) => res.status(200).json(await listCodes(req.query)));
