import { adminApi } from "@/lib/admin/access";
import { listInvoices } from "@/lib/admin/payments";

/** GET /api/admin/invoices?q=&currency=&page=: one page of invoices, with revenue totals */
export default adminApi(["GET"], async (req, res) => res.status(200).json(await listInvoices(req.query)));
