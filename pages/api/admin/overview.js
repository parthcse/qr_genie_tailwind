import { adminApi } from "@/lib/admin/access";
import { overview } from "@/lib/admin/overview";

/** GET /api/admin/overview: the numbers and latest items on the admin overview */
export default adminApi(["GET"], async (req, res) => res.status(200).json(await overview()));
