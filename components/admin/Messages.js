import { useState } from "react";
import Link from "next/link";
import { FaCheck, FaInbox, FaPaperPlane, FaReply, FaSyncAlt, FaTrashAlt, FaUndo } from "react-icons/fa";
import { SegmentedControl } from "@/components/dashboard/DashboardUi";
import { Badge, Button, Card, ConfirmModal, Empty, ErrorNote, Field, Pager, RowsSkeleton, SearchBox, fmtDateTime, inputClass, timeAgo, useAdminData, useAdminRequest, useQueryState } from "./ui";

const DEFAULT_SUBJECT = "Re: Your message to QR-Genie";
const greeting = (name) => `Hi ${String(name || "").trim().split(/\s+/)[0] || "there"},\n\n\n\nBest regards,\nQR-Genie team`;

/** One message in a conversation: theirs on the left, ours on the right */
function Bubble({ ours, who, when, subject, children }) {
  return (
    <div className={`flex ${ours ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[80%] ${ours ? "rounded-tr-md bg-indigo-50/90 ring-1 ring-inset ring-indigo-100" : "rounded-tl-md bg-white ring-1 ring-inset ring-gray-200"}`}>
        <p className="text-xs text-gray-500">
          <span className="font-medium text-gray-700">{who}</span>, {timeAgo(when)}
          {subject ? <span className="hidden sm:inline">, “{subject}”</span> : null}
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">{children}</p>
      </div>
    </div>
  );
}

/**
 * Whether customers' emailed answers are being read into the conversations (lib/inboxSync.js): when the mailbox was
 * last checked, "Check now", and why the last check failed if it did
 */
function InboxStatus({ inbox, onCheck }) {
  const [busy, setBusy] = useState(false);
  if (!inbox) return null;
  if (!inbox.configured) {
    return (
      <p className="rise text-xs text-gray-600">
        Customers&apos; emailed answers will show up in these conversations once the mailbox&apos;s IMAP settings are added to the server.
      </p>
    );
  }
  const check = async () => {
    setBusy(true);
    try {
      await onCheck();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rise flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
      <span className="inline-flex items-center gap-1.5">
        <FaInbox className="h-3 w-3 text-indigo-400" aria-hidden="true" />
        Answers to {inbox.address} come in here every 2 minutes{inbox.checkedAt ? `, last checked ${timeAgo(inbox.checkedAt)}` : ""}.
      </span>
      <Button size="sm" variant="ghost" onClick={check} disabled={busy}>
        <FaSyncAlt className={`h-3 w-3 ${busy ? "motion-safe:animate-spin" : ""}`} /> {busy ? "Checking…" : "Check now"}
      </Button>
      {inbox.lastError && (
        <span className="w-full rounded-lg bg-amber-50 px-3 py-2 text-amber-900 ring-1 ring-inset ring-amber-200" role="alert">
          The mailbox couldn&apos;t be read: {inbox.lastError}
        </span>
      )}
    </div>
  );
}

/** Writing a reply in the page; sending emails it (from the site's address) and adds it to the conversation */
function Composer({ message, from, inbox, onSend, onCancel }) {
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(() => greeting(message.name));
  const [quote, setQuote] = useState(true);
  const [markHandled, setMarkHandled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await onSend({ subject, body, quote, markHandled });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 space-y-3 rounded-2xl bg-white/80 p-4 ring-1 ring-inset ring-indigo-100" role="group" aria-label={`Reply to ${message.name}`}>
      <div className="flex flex-col gap-1 text-xs text-gray-600 sm:flex-row sm:gap-6">
        <span>
          To: <span className="font-medium text-gray-900">{message.name} &lt;{message.email}&gt;</span>
        </span>
        {from && (
          <span>
            From: <span className="font-medium text-gray-900">{from}</span>
          </span>
        )}
      </div>
      <Field label="Subject">
        <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={150} className={inputClass} />
      </Field>
      <Field label="Message">
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={9}
          maxLength={10000}
          className={`${inputClass} leading-relaxed`}
          autoFocus
          onFocus={(event) => {
            // Start typing after the greeting
            const at = event.target.value.indexOf("\n\n") + 2;
            if (at > 1 && event.target.value === greeting(message.name)) event.target.setSelectionRange(at, at);
          }}
        />
      </Field>
      <div className="flex flex-col gap-2 text-sm text-gray-700 sm:flex-row sm:gap-6">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={quote} onChange={(event) => setQuote(event.target.checked)} className="accent-indigo-600" />
          Quote their message below my reply
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={markHandled} onChange={(event) => setMarkHandled(event.target.checked)} className="accent-indigo-600" />
          Mark as handled after sending
        </label>
      </div>
      <p className="text-xs text-gray-500">
        It goes as a normal email{from ? ` from ${from}` : ""}.
        {inbox?.configured ? " When they answer, it arrives in that mailbox and shows up here too." : " Their answer arrives in that mailbox."}
      </p>
      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button size="sm" variant="primary" onClick={send} disabled={busy || body.trim().length < 2 || !subject.trim()}>
          <FaPaperPlane className="h-3 w-3" /> {busy ? "Sending…" : "Send reply"}
        </Button>
      </div>
    </div>
  );
}

export default function Messages({ href, showToast, refreshCounts }) {
  const request = useAdminRequest();
  const [query, setQuery, qs] = useQueryState(href("messages"), ["q", "view", "page"]);
  const { data, error, loading, reload } = useAdminData(`messages${qs ? `?${qs}` : ""}`);
  const [deleting, setDeleting] = useState(null);
  const [replying, setReplying] = useState(null);
  const view = query.view || "open";

  const act = (message, action, extra = {}) =>
    request(`messages/${message.id}`, { method: "POST", body: { action, ...extra } }).then((result) => {
      showToast(result.message);
      reload();
      refreshCounts();
    });

  return (
    <div className="space-y-4">
      <div className="rise flex flex-col gap-2 sm:flex-row sm:items-center">
        <SegmentedControl
          label="Show"
          value={view}
          onChange={(next) => setQuery({ view: next === "open" ? "" : next })}
          options={[
            { value: "open", label: "Open", count: data?.open },
            { value: "handled", label: "Handled" },
            { value: "all", label: "All" },
          ]}
          className="sm:w-80"
        />
        <SearchBox value={query.q} onChange={(q) => setQuery({ q })} placeholder="Search by name, email or text" />
      </div>
      <InboxStatus
        inbox={data?.inbox}
        onCheck={() =>
          request("messages", { method: "POST", body: { action: "check-inbox" } })
            .then((result) => showToast(result.message))
            .catch((err) => showToast(err.message, "error"))
            .finally(() => {
              reload();
              refreshCounts();
            })
        }
      />
      <ErrorNote message={error} onRetry={reload} />
      {loading && !data ? (
        <Card padded={false}><RowsSkeleton rows={4} /></Card>
      ) : data?.messages.length ? (
        <div className={`rise-group space-y-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {data.messages.map((message) => {
            const lastFromCustomer = message.replies.length > 0 && !message.replies[message.replies.length - 1].fromAdmin;
            return (
              <article key={message.id} className="glass rounded-2xl p-4 sm:p-5">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900">
                      {message.name}{" "}
                      <a href={`mailto:${message.email}`} className="font-normal !text-gray-600 hover:!text-indigo-700">&lt;{message.email}&gt;</a>
                    </p>
                    <p className="mt-0.5 text-xs text-gray-600">
                      {message.topicLabel}, {fmtDateTime(message.createdAt)}
                      {message.account && (
                        <>
                          ,{" "}
                          <Link href={href(`users/${message.account.id}`)} className="font-medium !text-indigo-700 hover:underline">their account</Link>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {lastFromCustomer && <Badge tone="indigo">New reply</Badge>}
                    {message.handledAt ? <Badge tone="green">Handled {timeAgo(message.handledAt)}</Badge> : <Badge tone="amber">Open</Badge>}
                  </div>
                </header>

                <div className="mt-3 space-y-2.5">
                  <Bubble ours={false} who={message.name} when={message.createdAt}>{message.message}</Bubble>
                  {message.replies.map((reply) => (
                    <Bubble key={reply.id} ours={reply.fromAdmin} who={reply.fromAdmin ? `You (${reply.authorEmail})` : message.name} when={reply.createdAt} subject={reply.fromAdmin ? reply.subject : null}>
                      {reply.body}
                    </Bubble>
                  ))}
                </div>

                {replying === message.id ? (
                  <Composer
                    message={message}
                    from={data.from}
                    inbox={data.inbox}
                    onCancel={() => setReplying(null)}
                    onSend={(body) => act(message, "reply", body).then(() => setReplying(null))}
                  />
                ) : (
                  <footer className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" onClick={() => setReplying(message.id)}>
                      <FaReply className="h-3 w-3" /> {message.replies.some((r) => r.fromAdmin) ? "Reply again" : "Reply"}
                    </Button>
                    {message.handledAt ? (
                      <Button size="sm" onClick={() => act(message, "reopen").catch((err) => showToast(err.message, "error"))}><FaUndo className="h-3 w-3" /> Reopen</Button>
                    ) : (
                      <Button size="sm" onClick={() => act(message, "handle").catch((err) => showToast(err.message, "error"))}><FaCheck className="h-3 w-3" /> Mark handled</Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(message)}><FaTrashAlt className="h-3 w-3" /> Delete</Button>
                  </footer>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <Card>
          <Empty title={view === "open" ? "No open messages" : "No messages"} text={view === "open" && !query.q ? "Everything sent through the contact form has been handled." : "Try another search."} />
        </Card>
      )}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setQuery({ page: String(page) })} />}

      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} title="Delete this conversation?" confirmLabel="Delete" danger onConfirm={() => act(deleting, "delete")}>
        <p>The message from {deleting?.name}{deleting?.replies?.length ? " and every reply in the conversation" : ""} is removed for good. Mark it handled instead if you might need it again.</p>
      </ConfirmModal>
    </div>
  );
}
