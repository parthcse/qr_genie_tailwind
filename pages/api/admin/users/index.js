import { adminApi } from "@/lib/admin/access";
import { listUsers } from "@/lib/admin/users";

/** GET /api/admin/users?q=&filter=&page=&period= (or &from=&to=): one page of users */
export default adminApi(["GET"], async (req, res) => res.status(200).json(await listUsers(req.query)));
