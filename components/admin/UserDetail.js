import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { FaArrowLeft, FaBan, FaEnvelope, FaExternalLinkAlt, FaFilePdf, FaKey, FaPen, FaRedo, FaSignOutAlt, FaTrashAlt, FaUndo, FaCheck } from "react-icons/fa";
import { DetailsSkeleton } from "@/components/layout/PageSkeleton";
import { ACTION_LABELS, money, pauseReasonLabel } from "@/lib/admin/labels";
import { planNameFor } from "@/lib/billing/terms";
import { TRIAL_DAYS } from "@/lib/billing/subscription";
import { qrTypeLabel } from "@/lib/qr/qrTypes";
import { CONTACT_TOPICS } from "@/lib/site";
import {
  Avatar, Badge, Button, Card, ConfirmModal, Empty, ErrorNote, Field, Modal, bytes, fmtDate, fmtDateTime, fmtNumber, inputClass, timeAgo,
  useAdminData, useAdminRequest,
} from "./ui";

const RAZORPAY = "https://dashboard.razorpay.com/app";
const isoDay = (date) => new Date(date.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10); // the date in India
const daysFromNow = (days) => isoDay(new Date(Date.now() + days * 86400000));

function Row({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <dt className="w-40 flex-none text-xs font-medium text-gray-600">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-gray-900">{children || <span className="text-gray-400">—</span>}</dd>
    </div>
  );
}

const PROFILE = [
  ["name", "Name"], ["email", "Email"], ["telephone", "Phone"], ["company", "Company"], ["address", "Address"], ["city", "City"],
  ["state", "State"], ["zipCode", "Postcode"], ["country", "Country"],
];
const BILLING = [
  ["billingName", "Billing name"], ["billingCompany", "Billing company"], ["billingAddress", "Billing address"], ["billingCity", "Billing city"],
  ["billingState", "Billing state"], ["billingZipCode", "Billing postcode"], ["billingCountry", "Billing country"], ["taxId", "GSTIN / tax ID"],
];

function EditProfileModal({ open, onClose, user, onSave }) {
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const value = (key) => (key in form ? form[key] : user[key] || "");
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await onSave(form);
      setForm({});
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit profile"
      wide
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy || !Object.keys(form).length}>{busy ? "Saving…" : "Save changes"}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {[...PROFILE, ...BILLING].map(([key, label]) => (
          <Field key={key} label={label} hint={key === "email" ? "They'll confirm a new address with a code when they next sign in." : undefined}>
            <input value={value(key)} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className={inputClass} type={key === "email" ? "email" : "text"} />
          </Field>
        ))}
      </div>
      {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
    </Modal>
  );
}

function ChangePlanModal({ open, onClose, user, onSave }) {
  const [plan, setPlan] = useState("paid");
  const [until, setUntil] = useState(daysFromNow(30));
  const [months, setMonths] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const choose = (next) => {
    setPlan(next);
    setUntil(next === "trial" ? daysFromNow(7) : daysFromNow(30));
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await onSave({ plan, until, months: months || undefined, note: note || undefined });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const options = [
    ["paid", "Paid plan until a date", "Free months, or a payment made another way. Nothing is charged."],
    ["trial", "Free trial until a date", "A new or longer trial, with the trial's 2-code limit."],
    ["end", "End access now", "Their QR codes pause straight away. Nothing is deleted."],
  ];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change plan"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={plan === "end" ? "danger" : "primary"} onClick={save} disabled={busy}>{busy ? "Saving…" : plan === "end" ? "End access" : "Change plan"}</Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-gray-600">
        Now: <span className="font-medium text-gray-900">{user.plan.label}</span>
      </p>
      <div className="space-y-2" role="radiogroup" aria-label="New plan">
        {options.map(([value, title, text]) => (
          <label key={value} className={`flex cursor-pointer gap-3 rounded-xl p-3 ring-1 ring-inset transition ${plan === value ? "bg-indigo-50/70 ring-indigo-200" : "ring-gray-200 hover:bg-gray-50"}`}>
            <input type="radio" name="plan" value={value} checked={plan === value} onChange={() => choose(value)} className="mt-1 accent-indigo-600" />
            <span>
              <span className="block text-sm font-semibold text-gray-900">{title}</span>
              <span className="block text-xs text-gray-600">{text}</span>
            </span>
          </label>
        ))}
      </div>
      {plan !== "end" && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Until the end of" hint="India time">
            <input type="date" value={until} min={daysFromNow(1)} onChange={(event) => setUntil(event.target.value)} className={inputClass} />
          </Field>
          {plan === "paid" && (
            <Field label="Plan length shown">
              <select value={months} onChange={(event) => setMonths(event.target.value)} className={inputClass}>
                <option value="">{user.subscriptionMonths ? `Keep (${planNameFor(user.subscriptionMonths)})` : "Paid plan"}</option>
                <option value="3">{planNameFor(3)}</option>
                <option value="6">{planNameFor(6)}</option>
                <option value="12">{planNameFor(12)}</option>
              </select>
            </Field>
          )}
        </div>
      )}
      <div className="mt-3">
        <Field label="Note for the activity log (optional)">
          <input value={note} onChange={(event) => setNote(event.target.value)} className={inputClass} maxLength={300} />
        </Field>
      </div>
      {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
    </Modal>
  );
}

/** A confirm with a short free-text box (a reason or note) */
function NoteConfirm({ open, onClose, title, children, label, confirmLabel, danger, onConfirm }) {
  const [text, setText] = useState("");
  return (
    <ConfirmModal open={open} onClose={() => { setText(""); onClose(); }} title={title} confirmLabel={confirmLabel} danger={danger} onConfirm={() => onConfirm(text)}>
      {children}
      <Field label={label}>
        <input value={text} onChange={(event) => setText(event.target.value)} className={inputClass} maxLength={300} />
      </Field>
    </ConfirmModal>
  );
}

/** A new free trial from today: how many days (the usual trial length to start with), and whether to email them */
function ReactivateTrialModal({ open, onClose, user, pausedCodes, onConfirm }) {
  const [days, setDays] = useState(String(TRIAL_DAYS));
  const [email, setEmail] = useState(true);
  const n = Number.parseInt(days, 10);
  const valid = Number.isInteger(n) && n >= 1 && n <= 30;
  const until = valid ? new Date(Date.now() + n * 86400000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;
  return (
    <ConfirmModal
      open={open}
      onClose={() => {
        setDays(String(TRIAL_DAYS));
        setEmail(true);
        onClose();
      }}
      title="Reactivate their free trial?"
      confirmLabel="Reactivate trial"
      onConfirm={() => {
        if (!valid) throw new Error("Choose between 1 and 30 days.");
        return onConfirm({ days: n, email });
      }}
    >
      <p>
        {user.name || user.email} gets a new free trial starting today{until ? `, until ${until}` : ""}.
        {pausedCodes > 0 && ` Their ${pausedCodes === 1 ? "paused code comes" : `${pausedCodes} paused codes come`} back on straight away.`} Codes they paused
        themselves stay paused. The trial reminder emails start again for the new trial.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Days" hint="1 to 30">
          <input type="number" min={1} max={30} value={days} onChange={(event) => setDays(event.target.value)} className={inputClass} />
        </Field>
      </div>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={email} onChange={(event) => setEmail(event.target.checked)} className="mt-1 accent-indigo-600" />
        <span>Email them that their free trial is active again, with a link to their dashboard</span>
      </label>
    </ConfirmModal>
  );
}

export default function UserDetail({ userId, href, showToast }) {
  const router = useRouter();
  const request = useAdminRequest();
  const { data, error, loading, reload } = useAdminData(`users/${userId}`);
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);

  if (loading && !data) return <DetailsSkeleton />;
  if (error && !data) {
    return (
      <div className="space-y-3">
        <ErrorNote message={error} onRetry={reload} />
        <Link href={href("users")} className="inline-flex items-center gap-1.5 text-sm font-medium !text-indigo-700"><FaArrowLeft className="h-3 w-3" /> All users</Link>
      </div>
    );
  }

  const { user, codes, invoices, messages, actions } = data;
  const isAdmin = user.role === "admin";
  const running = !!user.razorpaySubscriptionId && !user.subscriptionCancelledAt && user.status === "SUBSCRIPTION_ACTIVE";

  // Runs an action; throws so a dialog can show the error, and shows the server's message as a toast
  const act = async (action, body = {}) => {
    const result = await request(`users/${user.id}`, { method: "POST", body: { action, ...body } });
    showToast(result.message);
    if (result.deleted) router.push(href("users"));
    else reload();
  };
  const quick = (action) => act(action).catch((err) => showToast(err.message, "error"));
  // A new free trial for someone whose trial or plan has ended (not while a paid plan runs, nor while suspended)
  const canReactivate = !isAdmin && !running && !user.suspendedAt && !["SUBSCRIPTION_ACTIVE", "TRIAL_ACTIVE"].includes(user.status);
  const planPaused = codes.filter((code) => ["TRIAL_EXPIRED", "SUBSCRIPTION_EXPIRED"].includes(code.offReason)).length;
  const codeAction = (id, action) =>
    request(`qrs/${id}`, { method: "POST", body: { action } })
      .then((result) => {
        showToast(result.message);
        reload();
      })
      .catch((err) => showToast(err.message, "error"));

  return (
    <div className="space-y-4">
      <Link href={href("users")} className="rise inline-flex items-center gap-1.5 text-sm font-medium !text-gray-600 hover:!text-indigo-700">
        <FaArrowLeft className="h-3 w-3" /> All users
      </Link>

      {user.suspendedAt && (
        <div className="rise flex flex-col gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-inset ring-rose-100 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-rose-900">Suspended {fmtDate(user.suspendedAt)}</p>
            <p className="mt-0.5 text-sm text-rose-800">{user.suspendedReason || "No reason given."} They can't sign in, and their codes show a paused page.</p>
          </div>
          <Button variant="secondary" onClick={() => setDialog("unsuspend")}><FaUndo className="h-3 w-3" /> Lift suspension</Button>
        </div>
      )}

      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Avatar name={user.name} email={user.email} className="!h-12 !w-12 !text-sm" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-bold tracking-tight text-gray-900">{user.name || user.email}</h2>
              <Badge tone={user.plan.tone}>{user.plan.label}</Badge>
              {user.emailVerifiedAt ? <Badge tone="green">Email confirmed</Badge> : <Badge tone="amber">Email not confirmed</Badge>}
            </div>
            <p className="mt-0.5 break-all text-sm text-gray-600">{user.email}</p>
            {user.pendingEmail && <p className="mt-1 text-xs text-amber-800">Changing their email to {user.pendingEmail} (waiting for the code)</p>}
            <p className="mt-2 text-xs text-gray-600">
              Joined {fmtDate(user.createdAt)}. {fmtNumber(codes.length)} {codes.length === 1 ? "code" : "codes"}
              {data.deletedCodes ? ` (+${data.deletedCodes} deleted)` : ""}, {fmtNumber(data.scans)} scans, {data.folders} {data.folders === 1 ? "folder" : "folders"}, {bytes(data.storageBytes)} of files.
            </p>
          </div>
        </div>
        {!isAdmin && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-indigo-950/[0.06] pt-4">
            {!user.emailVerifiedAt && <Button size="sm" onClick={() => setDialog("verify")}><FaCheck className="h-3 w-3" /> Mark email confirmed</Button>}
            <Button size="sm" onClick={() => setDialog("reset")} disabled={!!user.suspendedAt}><FaKey className="h-3 w-3" /> Send password reset</Button>
            <Button size="sm" onClick={() => setDialog("signout")}><FaSignOutAlt className="h-3 w-3" /> Sign out everywhere</Button>
            <a href={`mailto:${user.email}`} className="inline-flex h-8 items-center gap-2 rounded-xl bg-white px-3 text-xs font-semibold !text-gray-800 ring-1 ring-inset ring-gray-200 transition hover:bg-gray-50"><FaEnvelope className="h-3 w-3" /> Email them</a>
            <span className="flex-1" />
            {!user.suspendedAt && <Button size="sm" variant="dangerSoft" onClick={() => setDialog("suspend")}><FaBan className="h-3 w-3" /> Suspend</Button>}
            <Button size="sm" variant="danger" onClick={() => setDialog("delete")}><FaTrashAlt className="h-3 w-3" /> Delete account</Button>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Plan"
          action={!isAdmin && (
            <div className="flex flex-wrap justify-end gap-2">
              {running && <Button size="sm" variant="dangerSoft" onClick={() => setDialog("cancel")}>Cancel subscription</Button>}
              {canReactivate && <Button size="sm" variant="primary" onClick={() => setDialog("reactivate")}><FaRedo className="h-3 w-3" /> Reactivate trial</Button>}
              <Button size="sm" onClick={() => setDialog("plan")}>Change plan</Button>
            </div>
          )}
        >
          <dl className="divide-y divide-indigo-950/[0.05]">
            <Row label="Now">{user.plan.label}</Row>
            <Row label="Free trial">{user.trialEndsAt ? `${fmtDate(user.trialStartedAt)} to ${fmtDate(user.trialEndsAt)}` : null}</Row>
            <Row label="Trial reminders">
              {[
                user.trialEndingEmailAt && `2 days before (${fmtDate(user.trialEndingEmailAt)})`,
                user.trialTomorrowEmailAt && `1 day before (${fmtDate(user.trialTomorrowEmailAt)})`,
                user.trialEndedEmailAt && `Ended (${fmtDate(user.trialEndedEmailAt)})`,
                user.trialLastEmailAt && `3 days after (${fmtDate(user.trialLastEmailAt)})`,
              ].filter(Boolean).join(", ") || null}
            </Row>
            <Row label="Paid plan">{user.subscriptionEndsAt ? `${planNameFor(user.subscriptionMonths)}, ${fmtDate(user.subscriptionStartedAt)} to ${fmtDate(user.subscriptionEndsAt)}` : null}</Row>
            <Row label="Cancelled">{user.subscriptionCancelledAt ? `${fmtDate(user.subscriptionCancelledAt)}${user.cancellationReason ? `: ${user.cancellationReason}` : ""}` : null}</Row>
            <Row label="Razorpay subscription">
              {user.razorpaySubscriptionId && (
                <a href={`${RAZORPAY}/subscriptions/${user.razorpaySubscriptionId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs !text-indigo-700 hover:underline">
                  {user.razorpaySubscriptionId} <FaExternalLinkAlt className="h-2.5 w-2.5" />
                </a>
              )}
            </Row>
          </dl>
        </Card>

        <Card title="Profile and billing" action={<Button size="sm" onClick={() => setDialog("profile")}><FaPen className="h-3 w-3" /> Edit</Button>}>
          <dl className="divide-y divide-indigo-950/[0.05]">
            {[...PROFILE.filter(([key]) => key !== "name" && key !== "email"), ...BILLING].filter(([key]) => user[key]).map(([key, label]) => (
              <Row key={key} label={label}>{user[key]}</Row>
            ))}
            {![...PROFILE, ...BILLING].some(([key]) => key !== "name" && key !== "email" && user[key]) && <p className="py-2 text-sm text-gray-600">No profile or billing details yet.</p>}
          </dl>
        </Card>
      </div>

      <Card title={`QR codes (${codes.length})`} action={codes.length > 0 && <Link href={href(`qr-codes?q=${encodeURIComponent(user.email)}`)} className="text-xs font-medium !text-indigo-700 hover:underline">Open in QR codes</Link>} padded={false}>
        {canReactivate && planPaused > 0 && (
          <div className="mx-4 mb-2 flex flex-col gap-3 rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-inset ring-amber-200 sm:mx-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-amber-900">
              {planPaused === 1 ? "1 code is" : `${planPaused} codes are`} paused because their {user.status === "TRIAL_EXPIRED" ? "free trial" : "plan"} ended.
              Reactivating the trial switches {planPaused === 1 ? "it" : "them"} back on.
            </p>
            <Button size="sm" variant="primary" className="flex-none" onClick={() => setDialog("reactivate")}><FaRedo className="h-3 w-3" /> Reactivate trial</Button>
          </div>
        )}
        {codes.length ? (
          <ul className="divide-y divide-indigo-950/[0.05] pb-1">
            {codes.map((code) => (
              <li key={code.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-gray-900">{code.name || "Untitled"}</span>
                  <span className="block truncate text-xs text-gray-600">
                    {qrTypeLabel(code.type)}, {code.linkType === "STATIC" ? "static" : `/r/${code.slug}`}, {fmtNumber(code.scanCount)} scans
                  </span>
                </span>
                <Badge tone={code.offReason ? "amber" : "green"}>{code.offReason ? pauseReasonLabel(code.offReason) || "Paused" : "Active"}</Badge>
                {code.linkType !== "STATIC" && (code.status === "ACTIVE" ? (
                  <Button size="sm" variant="ghost" onClick={() => codeAction(code.id, "pause")}>Pause</Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => codeAction(code.id, "resume")}>Resume</Button>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No QR codes" />
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Payments (${invoices.length})`} padded={false}>
          {invoices.length ? (
            <ul className="divide-y divide-indigo-950/[0.05] pb-1">
              {invoices.map((invoice) => (
                <li key={invoice.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <span className="min-w-0 flex-1">
                    <Link href={href(`payments?open=${invoice.id}`)} className="block truncate text-sm font-medium !text-gray-900 hover:!text-indigo-700">{invoice.number}</Link>
                    <span className="block truncate text-xs text-gray-600">{fmtDate(invoice.paidAt)}{invoice.paymentMethod ? `, ${invoice.paymentMethod}` : ""}</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-gray-900">{money(invoice.total, invoice.currency)}</span>
                  <a href={`/api/admin/invoices/${invoice.id}/pdf`} target="_blank" rel="noreferrer" title="Invoice PDF" className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-indigo-50 hover:text-indigo-700"><FaFilePdf className="h-3.5 w-3.5" /></a>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No payments" />
          )}
        </Card>

        <Card title={`Messages (${messages.length})`} padded={false}>
          {messages.length ? (
            <ul className="divide-y divide-indigo-950/[0.05] pb-1">
              {messages.map((message) => (
                <li key={message.id} className="px-4 py-2.5 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-gray-900">{CONTACT_TOPICS.find((topic) => topic.value === message.topic)?.label || message.topic}</span>
                    <span className="flex items-center gap-2 text-xs text-gray-600">{message.handledAt ? <Badge tone="green">Handled</Badge> : <Badge tone="amber">Open</Badge>}{timeAgo(message.createdAt)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-gray-700">{message.message}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No messages" />
          )}
        </Card>
      </div>

      <Card title="Admin history" padded={false}>
        {actions.length ? (
          <ul className="divide-y divide-indigo-950/[0.05] pb-1">
            {actions.map((action) => (
              <li key={action.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-2.5 sm:px-5">
                <span className="text-sm text-gray-900">
                  {ACTION_LABELS[action.action] || action.action}
                  {action.details?.to ? `: ${action.details.from} to ${action.details.to}` : ""}
                  {action.details?.reason ? `: ${action.details.reason}` : ""}
                  {action.details?.note ? ` (${action.details.note})` : ""}
                </span>
                <span className="text-xs text-gray-600">{action.adminEmail}, {fmtDateTime(action.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No admin changes yet" />
        )}
      </Card>

      <EditProfileModal open={dialog === "profile"} onClose={close} user={user} onSave={(form) => act("profile", form)} />
      <ChangePlanModal open={dialog === "plan"} onClose={close} user={user} onSave={(body) => act("plan", body)} />
      <ReactivateTrialModal open={dialog === "reactivate"} onClose={close} user={user} pausedCodes={planPaused} onConfirm={(body) => act("reactivate-trial", body)} />
      <ConfirmModal open={dialog === "verify"} onClose={close} title="Mark email confirmed?" confirmLabel="Mark confirmed" onConfirm={() => act("verify-email")}>
        <p>Only do this when you know {user.email} is theirs: they won't need to enter the code we emailed.</p>
      </ConfirmModal>
      <ConfirmModal open={dialog === "reset"} onClose={close} title="Send a password reset link?" confirmLabel="Send link" onConfirm={() => act("reset-password")}>
        <p>We&apos;ll email {user.email} a link to choose a new password. It works for 1 hour. Their current password keeps working until they use it.</p>
      </ConfirmModal>
      <ConfirmModal open={dialog === "signout"} onClose={close} title="Sign out everywhere?" confirmLabel="Sign them out" onConfirm={() => act("sign-out")}>
        <p>Every browser and device signed in to this account is signed out. They can sign straight back in with their password.</p>
      </ConfirmModal>
      <NoteConfirm open={dialog === "suspend"} onClose={close} title="Suspend this account?" label="Reason (only admins see it)" confirmLabel="Suspend" danger onConfirm={(reason) => act("suspend", { reason })}>
        <p>They&apos;re signed out at once and can&apos;t sign in, and all their QR codes show a paused page. Nothing is deleted, and you can lift it any time.</p>
        {running && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Their subscription keeps renewing while suspended. Cancel it too if they shouldn&apos;t be charged.</p>}
      </NoteConfirm>
      <ConfirmModal open={dialog === "unsuspend"} onClose={close} title="Lift the suspension?" confirmLabel="Lift suspension" onConfirm={() => act("unsuspend")}>
        <p>They can sign in again, and the codes the suspension paused come back on (unless their plan has ended).</p>
      </ConfirmModal>
      <NoteConfirm open={dialog === "cancel"} onClose={close} title="Cancel their subscription?" label="Note (optional, kept with the cancellation)" confirmLabel="Cancel subscription" danger onConfirm={(note) => act("cancel-subscription", { note })}>
        <p>Razorpay stops charging them. They keep the time they&apos;ve paid for, and we email them that it&apos;s cancelled. If they bought during their free days, the payment is refunded in full, as when they cancel themselves.</p>
      </NoteConfirm>
      <ConfirmModal open={dialog === "delete"} onClose={close} title="Delete this account for good?" confirmLabel="Delete account" danger confirmText={user.email} onConfirm={() => act("delete", { confirmEmail: user.email })}>
        <p>This can&apos;t be undone. It removes their QR codes (their short links stop working), scans, folders, files and messages. GST invoices are kept, as tax law requires.</p>
        <p>Any subscription is stopped first, so they&apos;re never charged again. We email them that the account was deleted.</p>
      </ConfirmModal>
    </div>
  );
}
