// Payments in the admin area: invoices (one for every captured payment), revenue, and refunds. Server only.
// Refunds go through Razorpay; the money and its status live there, and the activity log records who refunded what.
import prisma from "@/lib/prisma";
import { getRazorpayClient } from "@/lib/billing/razorpayClient";
import { describeInvoice } from "@/lib/invoices/invoiceFormat";
import { AdminError } from "./access";
import { logAdminAction } from "./log";
import { money } from "./labels";
import { PAGE_SIZE, searchText } from "./users";

const DAY = 24 * 60 * 60 * 1000;

// Sums of invoice totals per currency since a date (all time without one): { INR: 1200000, USD: 23988 }
async function revenueSince(since) {
  const rows = await prisma.invoice.groupBy({
    by: ["currency"],
    where: since ? { paidAt: { gte: since } } : {},
    _sum: { total: true },
    _count: true,
  });
  return Object.fromEntries(rows.map((row) => [row.currency, { total: row._sum.total || 0, count: row._count }]));
}

/** Revenue this month, in the last 30 days and all time, per currency */
export async function revenueSummary() {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 5.5 * 60 * 60 * 1000); // 1st, 00:00 India time
  const [month, last30, all] = await Promise.all([revenueSince(monthStart), revenueSince(new Date(Date.now() - 30 * DAY)), revenueSince(null)]);
  return { month, last30, all };
}

/** One page of invoices, newest first, matching a search (number, payment ID or customer) and a currency */
export async function listInvoices({ q, currency, page }) {
  const text = searchText(q);
  const where = {
    AND: [
      ["INR", "USD"].includes(currency) ? { currency } : {},
      text
        ? {
            OR: [
              { number: { contains: text, mode: "insensitive" } },
              { razorpayPaymentId: { contains: text, mode: "insensitive" } },
              { user: { email: { contains: text, mode: "insensitive" } } },
              { user: { name: { contains: text, mode: "insensitive" } } },
            ],
          }
        : {},
    ],
  };
  const current = Math.max(1, Math.min(10_000, Number.parseInt(page, 10) || 1));
  const [total, invoices, revenue] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      select: {
        id: true, number: true, issuedAt: true, paidAt: true, total: true, currency: true, paymentMethod: true,
        razorpayPaymentId: true, razorpaySubscriptionId: true, description: true, customer: true,
        user: { select: { id: true, email: true, name: true } },
      },
      orderBy: { paidAt: "desc" },
      skip: (current - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    revenueSummary(),
  ]);
  return {
    total,
    page: current,
    pageSize: PAGE_SIZE,
    revenue,
    // The customer as printed on the invoice: the account may have been deleted since
    invoices: invoices.map(({ customer, ...invoice }) => ({ ...invoice, customerName: customer?.name || null, customerEmail: customer?.email || null })),
  };
}

async function findInvoice(id) {
  const invoice = await prisma.invoice.findUnique({ where: { id: String(id || "") } });
  if (!invoice) throw new AdminError("This invoice doesn't exist.", 404);
  return invoice;
}

/** Razorpay's errors carry their reason in error.description; some only have a status code */
const razorpayReason = (error) =>
  error?.error?.description || error?.message || (error?.statusCode ? `it answered with status ${error.statusCode}` : "no reason given");

/** The invoice with its payment as Razorpay has it now: captured, how much has been refunded, and each refund */
export async function invoiceWithPayment(id) {
  const invoice = await findInvoice(id);
  const lines = describeInvoice(invoice);
  let payment = null;
  let paymentError = null;
  try {
    const rzp = getRazorpayClient();
    // The payment first: its error says what's wrong. A failed refund list only means none can be shown.
    const p = await rzp.payments.fetch(invoice.razorpayPaymentId);
    const refunds = await rzp.payments.fetchMultipleRefund(invoice.razorpayPaymentId, { count: 50 }).catch(() => null);
    payment = {
      status: p.status,
      amount: p.amount,
      currency: p.currency,
      refunded: p.amount_refunded || 0,
      refundable: p.status === "captured" ? Math.max(0, p.amount - (p.amount_refunded || 0)) : 0,
      method: p.method,
      refunds: (refunds?.items || []).map((r) => ({ id: r.id, amount: r.amount, status: r.status, createdAt: new Date(r.created_at * 1000), reason: r.notes?.reason || null })),
    };
  } catch (error) {
    paymentError = `Razorpay didn't answer: ${razorpayReason(error)}`;
  }
  return { invoice: { ...invoice, lines }, payment, paymentError };
}

/**
 * Refunds an invoice's payment, in full or in part, through Razorpay. The amount comes in paise / cents and may not be
 * more than what's still refundable, checked against Razorpay first. The customer's plan isn't changed: cancel it
 * separately if it should stop.
 */
export async function refundInvoice(admin, id, body = {}) {
  const invoice = await findInvoice(id);
  const amount = Number.parseInt(body.amount, 10);
  if (!Number.isInteger(amount) || amount <= 0) throw new AdminError("Enter the amount to refund.");
  const reason = typeof body.reason === "string" ? body.reason.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  if (!reason) throw new AdminError("Say why you're refunding: it's kept with the refund.");

  const rzp = getRazorpayClient();
  let payment;
  try {
    payment = await rzp.payments.fetch(invoice.razorpayPaymentId);
  } catch (error) {
    throw new AdminError(`Razorpay didn't answer, so nothing was refunded: ${razorpayReason(error)}`, 502);
  }
  if (payment.status !== "captured") throw new AdminError(`This payment is ${payment.status}, so it can't be refunded.`);
  const refundable = payment.amount - (payment.amount_refunded || 0);
  if (refundable <= 0) throw new AdminError("This payment has already been refunded in full.");
  if (amount > refundable) throw new AdminError(`You can refund at most ${money(refundable, payment.currency)}.`);

  let refund;
  try {
    refund = await rzp.payments.refund(invoice.razorpayPaymentId, {
      amount,
      speed: "normal",
      notes: { reason, invoice: invoice.number, by: admin.email },
    });
  } catch (error) {
    throw new AdminError(`Razorpay refused the refund: ${razorpayReason(error)}`, 502);
  }
  await logAdminAction(admin, {
    action: "payment.refund",
    targetType: "invoice",
    targetId: invoice.id,
    targetLabel: invoice.number,
    details: { amount, currency: payment.currency, refundId: refund.id, paymentId: invoice.razorpayPaymentId, reason, customer: invoice.customer?.email || null },
  });
  return { message: `Refund of ${money(amount, payment.currency)} started (${refund.id}). Razorpay usually completes it within 5 to 7 working days.` };
}
