import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaFileInvoice, FaLock, FaTimes } from "react-icons/fa";
import BillingFields from "@/components/billing/BillingFields";
import { billingStartingValues } from "@/lib/billing/billingDetails";

/**
 * The step before payment on the billing page, when the account has no complete billing details yet: they go on the
 * GST invoice. Filled in from what the account already has. Saving stores them on the account
 * (api/account/billing, complete: true) and calls onSaved(user) so checkout carries on.
 * planLabel: the plan being bought ("12-month plan"), for the explanation under the heading.
 */
export default function BillingDetailsModal({ open, account, currency, planLabel, onClose, onSaved }) {
  const [values, setValues] = useState(() => billingStartingValues(account, currency));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = useRef(null);

  useEffect(() => {
    if (!open) return;
    setValues(billingStartingValues(account, currency));
    setErrors({});
    setError("");
    setBusy(false);
    // The first empty required field, else the first field
    requestAnimationFrame(() => {
      const fields = [...(panel.current?.querySelectorAll("input, select") || [])];
      (fields.find((el) => el.required && !el.value) || fields[0])?.focus();
    });
    // Only when it opens: the account loading later shouldn't wipe what's been typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, busy, onClose]);

  if (!open || typeof document === "undefined") return null;

  const change = (name, value) => {
    setValues((v) => ({ ...v, [name]: value, ...(name === "billingCountry" ? { billingState: "" } : {}) }));
    setErrors((e) => ({ ...e, [name]: undefined }));
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/account/billing", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...values, complete: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data.fields || {});
        setError(data.fields ? "" : data.error || "We couldn't save your billing details. Please try again.");
        setBusy(false);
        // Bring the first field to fix into view
        requestAnimationFrame(() => panel.current?.querySelector('[aria-invalid="true"]')?.focus());
        return;
      }
      onSaved(data.user);
    } catch {
      setError("We couldn't reach the server. Please try again.");
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-sm motion-safe:animate-fade-in sm:items-center"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="billing-details-title"
        className="relative my-auto w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl motion-safe:animate-modal-pop sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <FaTimes className="h-4 w-4" />
        </button>
        <div className="flex items-start gap-4 pr-8">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
            <FaFileInvoice className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="billing-details-title" className="text-xl font-bold tracking-tight text-gray-900">
              Your billing details
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-gray-600">
              {planLabel ? `For the GST invoice of your ${planLabel}. ` : "For your GST invoice. "}
              We ask once; you can change them later on your account page.
            </p>
          </div>
        </div>

        <form onSubmit={submit} noValidate className="mt-6">
          <BillingFields values={values} onChange={change} errors={errors} checkout idPrefix="checkout" />
          {error && (
            <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-xs text-gray-600">
              <FaLock className="h-3 w-3 flex-none text-gray-400" aria-hidden="true" />
              Next, you pay securely with Razorpay.
            </p>
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="h-11 rounded-xl border border-gray-200 bg-white px-5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-shine h-11 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-6 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-700 hover:to-purple-700 disabled:opacity-70"
              >
                {busy ? "Saving…" : "Continue to payment"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
