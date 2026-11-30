import { useEffect, useState } from "react";
import Link from "next/link";
import { FaCoins, FaExternalLinkAlt, FaFilePdf, FaUndoAlt } from "react-icons/fa";
import { money } from "@/lib/admin/labels";
import {
  Badge, Button, Card, Empty, ErrorNote, Field, Modal, Pager, RowsSkeleton, SearchBox, Select, Stat, fmtDate, fmtDateTime, inputClass,
  useAdminData, useAdminRequest, useQueryState,
} from "./ui";

const RAZORPAY = "https://dashboard.razorpay.com/app";
const CURRENCIES = [
  { value: "", label: "₹ and $" },
  { value: "INR", label: "Rupees (₹)" },
  { value: "USD", label: "Dollars ($)" },
];

function both(byCurrency) {
  const parts = ["INR", "USD"].filter((c) => byCurrency?.[c]?.total).map((c) => money(byCurrency[c].total, c));
  return parts.length ? parts.join(" + ") : money(0, "INR");
}

/** One invoice, its payment as Razorpay has it now, and the refund form */
function InvoicePanel({ id, onClose, showToast, href }) {
  const request = useAdminRequest();
  const { data, error, loading, reload } = useAdminData(`invoices/${id}`);
  const [refunding, setRefunding] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const payment = data?.payment;
  const invoice = data?.invoice;

  useEffect(() => {
    if (payment) setAmount((payment.refundable / 100).toFixed(2));
  }, [payment]);

  const minor = Math.round(Number.parseFloat(amount || "0") * 100);
  const refund = async () => {
    setBusy(true);
    setFormError("");
    try {
      const result = await request(`invoices/${id}`, { method: "POST", body: { action: "refund", amount: minor, reason } });
      showToast(result.message);
      setRefunding(false);
      setSure(false);
      setReason("");
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={busy ? () => {} : onClose} title={invoice ? `Invoice ${invoice.number}` : "Invoice"} wide>
      {loading && !data ? (
        <div className="space-y-2">
          <div className="dash-skeleton h-4 w-1/2 !rounded" />
          <div className="dash-skeleton h-4 w-2/3 !rounded" />
          <div className="dash-skeleton h-20 w-full !rounded-xl" />
        </div>
      ) : error && !data ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-2xl font-bold tracking-tight text-gray-900 tabular-nums">{money(invoice.total, invoice.currency)}</p>
              <p className="text-gray-600">
                Paid {fmtDateTime(invoice.paidAt)}
                {invoice.paymentMethod ? `, ${invoice.paymentMethod}` : ""}
              </p>
            </div>
            <a href={`/api/admin/invoices/${invoice.id}/pdf`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-xl bg-white px-3 text-xs font-semibold !text-gray-800 ring-1 ring-inset ring-gray-200 transition hover:bg-gray-50">
              <FaFilePdf className="h-3.5 w-3.5 text-rose-500" /> Invoice PDF
            </a>
          </div>

          <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-gray-50 p-4 sm:grid-cols-2">
            <div><dt className="text-xs text-gray-600">Customer</dt><dd className="text-gray-900">{invoice.customer?.name || "—"}<br /><span className="text-gray-600">{invoice.customer?.email}</span></dd></div>
            <div><dt className="text-xs text-gray-600">For</dt><dd className="text-gray-900">{invoice.description}{invoice.lines?.period ? <><br /><span className="text-gray-600">{invoice.lines.period}</span></> : null}</dd></div>
            <div><dt className="text-xs text-gray-600">Tax</dt><dd className="text-gray-900">{invoice.lines?.taxable} + {invoice.lines?.taxRows.map((r) => `${r.label} ${r.amount}`).join(", ")}</dd></div>
            <div><dt className="text-xs text-gray-600">Place of supply</dt><dd className="text-gray-900">{invoice.placeOfSupply}</dd></div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-gray-600">Razorpay payment</dt>
              <dd>
                <a href={`${RAZORPAY}/payments/${invoice.razorpayPaymentId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs !text-indigo-700 hover:underline">
                  {invoice.razorpayPaymentId} <FaExternalLinkAlt className="h-2.5 w-2.5" />
                </a>
                {invoice.userId && (
                  <Link href={href(`users/${invoice.userId}`)} className="ml-3 text-xs font-medium !text-indigo-700 hover:underline">Open customer</Link>
                )}
              </dd>
            </div>
          </dl>

          {data.paymentError && <ErrorNote message={data.paymentError} onRetry={reload} />}
          {payment && (
            <div className="rounded-xl p-4 ring-1 ring-inset ring-gray-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-gray-900">Payment in Razorpay</p>
                <Badge tone={payment.status === "captured" ? (payment.refunded ? "amber" : "green") : payment.status === "refunded" ? "grey" : "amber"}>
                  {payment.refunded ? (payment.refundable ? "Partly refunded" : "Refunded") : payment.status}
                </Badge>
              </div>
              <p className="mt-1 text-gray-600">
                {money(payment.refunded, payment.currency)} refunded so far. {money(payment.refundable, payment.currency)} can still be refunded.
              </p>
              {payment.refunds.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {payment.refunds.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-gray-700">{money(r.amount, payment.currency)} on {fmtDate(r.createdAt)}{r.reason ? `: ${r.reason}` : ""}</span>
                      <Badge tone={r.status === "processed" ? "green" : r.status === "failed" ? "red" : "amber"}>{r.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              {payment.refundable > 0 && !refunding && (
                <Button size="sm" variant="dangerSoft" className="mt-3" onClick={() => setRefunding(true)}>
                  <FaUndoAlt className="h-3 w-3" /> Refund
                </Button>
              )}
              {refunding && (
                <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={`Amount (${payment.currency === "INR" ? "₹" : "$"})`} hint={`At most ${money(payment.refundable, payment.currency)}`}>
                      <input value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className={inputClass} />
                    </Field>
                    <Field label="Reason (kept with the refund)">
                      <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} className={inputClass} />
                    </Field>
                  </div>
                  <label className="flex items-start gap-2 text-sm text-gray-700">
                    <input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} className="mt-0.5 accent-rose-600" />
                    <span>I understand this sends {minor > 0 ? money(minor, payment.currency) : "the money"} back to the customer and can&apos;t be undone. Their plan isn&apos;t changed: cancel it separately if it should stop.</span>
                  </label>
                  {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{formError}</p>}
                  <div className="flex justify-end gap-2">
                    <Button size="sm" onClick={() => { setRefunding(false); setSure(false); setFormError(""); }} disabled={busy}>Cancel</Button>
                    <Button size="sm" variant="danger" onClick={refund} disabled={busy || !sure || !reason.trim() || minor <= 0 || minor > payment.refundable}>
                      {busy ? "Refunding…" : `Refund ${minor > 0 ? money(minor, payment.currency) : ""}`}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function Payments({ href, showToast }) {
  const [query, setQuery] = useQueryState(href("payments"), ["q", "currency", "page", "open"]);
  // The open invoice is in the address too, but doesn't change the list
  const listQs = new URLSearchParams(Object.entries({ q: query.q, currency: query.currency, page: query.page }).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useAdminData(`invoices${listQs ? `?${listQs}` : ""}`);

  return (
    <div className="space-y-4">
      {data && (
        <div className="rise-group grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label="This month" value={both(data.revenue.month)} icon={FaCoins} />
          <Stat label="Last 30 days" value={both(data.revenue.last30)} icon={FaCoins} />
          <Stat label="All time" value={both(data.revenue.all)} hint="Including GST, before any refunds" icon={FaCoins} />
        </div>
      )}
      <div className="rise flex flex-col gap-2 sm:flex-row">
        <SearchBox value={query.q} onChange={(q) => setQuery({ q, open: "" })} placeholder="Search by invoice number, payment ID, customer name or email" />
        <Select label="Currency" value={query.currency} onChange={(currency) => setQuery({ currency, open: "" })} options={CURRENCIES} />
      </div>
      <ErrorNote message={error} onRetry={reload} />
      <Card padded={false}>
        {loading && !data ? (
          <RowsSkeleton />
        ) : data?.invoices.length ? (
          <ul className={`divide-y divide-indigo-950/[0.05] transition-opacity ${loading ? "opacity-60" : ""}`}>
            {data.invoices.map((invoice) => (
              <li key={invoice.id}>
                <button
                  type="button"
                  onClick={() => setQuery({ open: invoice.id, page: query.page })}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/70 focus:outline-none focus-visible:bg-white/70 sm:px-5"
                >
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100">
                    <FaCoins className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-gray-900">{invoice.customerName || invoice.customerEmail || "Customer"}</span>
                    <span className="block truncate text-xs text-gray-600">
                      {invoice.number}, {fmtDate(invoice.paidAt)}
                      {invoice.paymentMethod ? `, ${invoice.paymentMethod}` : ""}
                      {!invoice.user ? ", account deleted" : ""}
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-gray-900">{money(invoice.total, invoice.currency)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No payments match" text={query.q || query.currency ? "Try another search." : "Each payment gets a GST invoice, listed here."} />
        )}
      </Card>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setQuery({ page: String(page), open: "" })} />}
      {query.open && <InvoicePanel id={query.open} onClose={() => setQuery({ open: "", page: query.page })} showToast={showToast} href={href} />}
    </div>
  );
}
