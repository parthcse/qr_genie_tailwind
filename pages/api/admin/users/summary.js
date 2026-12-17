import { adminApi } from "@/lib/admin/access";
import { usersSummary } from "@/lib/admin/users";

/** GET /api/admin/users/summary?q=&period= (or &from=&to=): who joined in that period, above the users list */
export default adminApi(["GET"], async (req, res) => res.status(200).json(await usersSummary(req.query)));
