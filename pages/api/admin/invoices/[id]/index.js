import { adminApi, AdminError } from "@/lib/admin/access";
import { invoiceWithPayment, refundInvoice } from "@/lib/admin/payments";
import { isRateLimited } from "@/lib/rateLimit";

/**
 * GET /api/admin/invoices/[id]: the invoice and its payment as Razorpay has it now (refunded so far, each refund).
 * POST /api/admin/invoices/[id] { action: "refund", amount, reason }: refunds through Razorpay (amount in paise / cents).
 */
export default adminApi(["GET", "POST"], async (req, res, admin) => {
  if (req.method === "GET") return res.status(200).json(await invoiceWithPayment(req.query.id));
  const { action, ...body } = req.body || {};
  if (action !== "refund") throw new AdminError("Unknown action.");
  if (isRateLimited(`admin-refund:${admin.id}`, 10 * 60 * 1000, 10)) throw new AdminError("Too many refunds at once. Please wait 10 minutes.", 429);
  return res.status(200).json(await refundInvoice(admin, req.query.id, body));
});
