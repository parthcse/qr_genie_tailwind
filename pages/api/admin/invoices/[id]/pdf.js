import prisma from "@/lib/prisma";
import { adminApi, AdminError } from "@/lib/admin/access";
import { renderInvoicePdf } from "@/lib/invoices/invoicePdf";
import { describeInvoice } from "@/lib/invoices/invoiceFormat";

/** GET /api/admin/invoices/[id]/pdf: the invoice as the customer received it */
export default adminApi(["GET"], async (req, res) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: String(req.query.id || "") } });
  if (!invoice) throw new AdminError("This invoice doesn't exist.", 404);
  const pdf = await renderInvoicePdf(invoice);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${describeInvoice(invoice).filename}"`);
  res.setHeader("Content-Length", pdf.length);
  return res.status(200).send(pdf);
});
