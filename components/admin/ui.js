import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { AnimatePresence, m } from "motion/react";
import { FaChevronLeft, FaChevronRight, FaSearch, FaTimes } from "react-icons/fa";
import { Portal } from "@/components/dashboard/DashboardUi";

/**
 * Parts shared by the admin pages (components/admin/). They use the dashboard's glass look (styles/globals.css), and
 * motion parts need the <LazyMotion> in DashboardLayout.
 */

/* ---- Talking to the admin API ---- */

/**
 * request(path, { method, body }) for /api/admin: resolves with the JSON, or throws an Error with the message to show.
 * When the admin area locks (the 12 hours ran out, or the password changed) the page reloads onto the unlock screen.
 */
export function useAdminRequest() {
  const router = useRouter();
  return useCallback(
    async (path, { method = "GET", body } = {}) => {
      let res;
      try {
        res = await fetch(`/api/admin/${path}`, {
          method,
          credentials: "include",
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw new Error("Couldn't reach the server. Check your connection and try again.");
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && data.locked) {
        router.replace(router.asPath);
        throw new Error(data.error);
      }
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      return data;
    },
    [router]
  );
}

/** Loads path (with its query) and again whenever it changes; reload() fetches it again after a change */
export function useAdminData(path) {
  const request = useAdminRequest();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    request(path)
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((error) => live && setState((s) => ({ ...s, error: error.message, loading: false })));
    return () => {
      live = false;
    };
  }, [path, request, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}

/** The list filters in the address (?q=&page=…), so reloading or going back keeps them; changes don't reload the page */
export function useQueryState(base, keys) {
  const router = useRouter();
  const read = () => Object.fromEntries(keys.map((key) => [key, typeof router.query[key] === "string" ? router.query[key] : ""]));
  const [values, setValues] = useState(read);
  const latest = useRef(values);
  const update = useCallback(
    (changes) => {
      const next = { ...latest.current, ...changes };
      // Any change other than the page starts again from page 1
      if (!("page" in changes)) next.page = "";
      latest.current = next;
      setValues(next);
      const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v !== "" && v != null)).toString();
      router.replace(`${base}${qs ? `?${qs}` : ""}`, undefined, { shallow: true, scroll: false });
    },
    [base, router]
  );
  const qs = new URLSearchParams(Object.entries(values).filter(([, v]) => v !== "")).toString();
  return [values, update, qs];
}

/* ---- Formatting ---- */

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const fmtDate = (value) => (value ? dateFmt.format(new Date(value)) : "—");
export const fmtDateTime = (value) => (value ? dateTimeFmt.format(new Date(value)) : "—");
export const fmtNumber = (value) => Number(value || 0).toLocaleString("en-IN");

/** "3 min ago", "yesterday", "12 Mar 2026" */
export function timeAgo(value) {
  if (!value) return "—";
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  if (seconds < 172800) return "yesterday";
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} days ago`;
  return fmtDate(value);
}

export function bytes(value) {
  const n = Number(value || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function initials(name, email) {
  const source = (name || email || "?").trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (name ? parts[1]?.[0] || "" : "")).toUpperCase() || "?";
}

/* ---- Building blocks ---- */

// padded={false}: the content (a list) runs edge to edge; the title still keeps a gap under it, so nothing touches it
export function Card({ title, action, children, className = "", padded = true }) {
  return (
    <section className={`glass rise rounded-2xl ${padded ? "p-4 sm:p-5" : ""} ${className}`}>
      {(title || action) && (
        <div className={`flex items-center justify-between gap-3 ${padded ? "mb-3" : "px-4 pb-3 pt-4 sm:px-5"}`}>
          {title && <h2 className="text-sm font-semibold text-gray-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const TONES = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-100",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-100",
  grey: "bg-gray-100 text-gray-600 ring-gray-200",
};

export function Badge({ tone = "grey", children, className = "" }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone] || TONES.grey} ${className}`}>{children}</span>;
}

export function Avatar({ name, email, className = "" }) {
  return (
    <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 text-xs font-semibold text-white ${className}`} aria-hidden="true">
      {initials(name, email)}
    </span>
  );
}

export function Stat({ label, value, hint, href, icon: Icon }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-600">{label}</p>
        {Icon && <Icon className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />}
      </div>
      <p className="mt-1.5 text-2xl font-bold tracking-tight text-gray-900 tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-gray-600">{hint}</p>}
    </>
  );
  const box = "glass rise block rounded-2xl p-4 transition";
  return href ? (
    <Link href={href} className={`${box} group hover:-translate-y-0.5 hover:shadow-lg hover:shadow-indigo-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 motion-reduce:transform-none`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

const BUTTONS = {
  primary: "bg-gradient-to-r from-indigo-600 to-purple-600 !text-white shadow-sm shadow-indigo-500/20 hover:from-indigo-700 hover:to-purple-700",
  secondary: "bg-white !text-gray-800 ring-1 ring-inset ring-gray-200 hover:bg-gray-50",
  danger: "bg-rose-600 !text-white shadow-sm hover:bg-rose-700",
  dangerSoft: "bg-white !text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50",
  ghost: "!text-gray-700 hover:bg-indigo-50 hover:!text-indigo-700",
};

export function Button({ variant = "secondary", size = "md", className = "", children, ...props }) {
  const sizing = size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm";
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-60 ${sizing} ${BUTTONS[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export const inputClass =
  "block w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition placeholder:text-gray-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100";

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-gray-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

/** A search box that waits for a pause in typing before searching */
export function SearchBox({ value, onChange, placeholder }) {
  const [text, setText] = useState(value || "");
  const timer = useRef(null);
  useEffect(() => setText(value || ""), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">{placeholder}</span>
      <FaSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
      <input
        type="search"
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onChange(next.trim()), 350);
        }}
        className={`${inputClass} h-10 pl-9`}
      />
    </label>
  );
}

export function Select({ value, onChange, options, label }) {
  return (
    <label className="block flex-none">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={`${inputClass} h-10 pr-8`}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Pager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return <p className="px-1 pt-3 text-xs text-gray-600">{fmtNumber(total)} in total</p>;
  return (
    <div className="flex items-center justify-between gap-3 px-1 pt-3 text-xs text-gray-600">
      <span>
        {fmtNumber((page - 1) * pageSize + 1)}–{fmtNumber(Math.min(total, page * pageSize))} of {fmtNumber(total)}
      </span>
      <span className="flex items-center gap-1">
        <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <FaChevronLeft className="h-3 w-3" />
        </Button>
        <span className="tabular-nums">
          {page} / {pages}
        </span>
        <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <FaChevronRight className="h-3 w-3" />
        </Button>
      </span>
    </div>
  );
}

export function Empty({ title, text }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      {text && <p className="mt-1 text-sm text-gray-600">{text}</p>}
    </div>
  );
}

export function ErrorNote({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rise flex items-center justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-inset ring-rose-100" role="alert">
      <span>{message}</span>
      {onRetry && (
        <Button size="sm" variant="dangerSoft" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Shimmering rows while a list loads */
export function RowsSkeleton({ rows = 6 }) {
  return (
    <div className="px-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-indigo-950/[0.05] py-3.5 last:border-0">
          <div className="dash-skeleton h-8 w-8 flex-none !rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="dash-skeleton h-3 w-1/3 !rounded" />
            <div className="dash-skeleton h-2.5 w-1/2 !rounded" />
          </div>
          <div className="dash-skeleton hidden h-6 w-20 !rounded-full sm:block" />
        </div>
      ))}
    </div>
  );
}

/* ---- Dialogs ---- */

export function Modal({ open, onClose, title, children, footer, wide = false }) {
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = panel.current?.querySelector("input, select, textarea, button:not([data-close])");
    first?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);
  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4">
            <m.div className="absolute inset-0 bg-indigo-950/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
            <m.div
              ref={panel}
              role="dialog"
              aria-modal="true"
              aria-label={title}
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}
            >
              <div className="flex flex-none items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
                <h2 className="text-base font-semibold text-gray-900">{title}</h2>
                <button
                  type="button"
                  data-close
                  onClick={onClose}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <FaTimes className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
              {footer && <div className="flex flex-none flex-wrap items-center justify-end gap-2 border-t border-gray-100 px-5 py-3">{footer}</div>}
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

/**
 * Asks before an action, then runs it. confirmText makes the admin type something (an email, REFUND) first.
 * onConfirm returns a promise; an error it throws is shown in the dialog.
 */
export function ConfirmModal({ open, onClose, title, children, confirmLabel, danger = false, confirmText, onConfirm }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) {
      setTyped("");
      setError("");
      setBusy(false);
    }
  }, [open]);
  const ready = !confirmText || typed.trim().toLowerCase() === String(confirmText).toLowerCase();
  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={run} disabled={!ready || busy}>
            {busy ? "Working…" : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm leading-relaxed text-gray-700">{children}</div>
      {confirmText && (
        <div className="mt-4">
          <Field label={`Type ${confirmText} to confirm`}>
            <input value={typed} onChange={(event) => setTyped(event.target.value)} className={inputClass} autoComplete="off" spellCheck={false} />
          </Field>
        </div>
      )}
      {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
    </Modal>
  );
}
