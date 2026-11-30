import { useState } from "react";
import Link from "next/link";
import { FaCheck, FaReply, FaTrashAlt, FaUndo } from "react-icons/fa";
import { SegmentedControl } from "@/components/dashboard/DashboardUi";
import { Badge, Button, Card, ConfirmModal, Empty, ErrorNote, Pager, RowsSkeleton, SearchBox, fmtDateTime, timeAgo, useAdminData, useAdminRequest, useQueryState } from "./ui";

/** A reply in the admin's own email app, quoting the message */
function replyLink(message) {
  const subject = `Re: your message to QR-Genie`;
  const quoted = message.message.split("\n").map((line) => `> ${line}`).join("\n");
  const body = `Hi ${message.name.split(" ")[0]},\n\n\n\n${"—".repeat(10)}\nOn ${fmtDateTime(message.createdAt)} you wrote:\n${quoted}`;
  return `mailto:${encodeURIComponent(message.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export default function Messages({ href, showToast, refreshCounts }) {
  const request = useAdminRequest();
  const [query, setQuery, qs] = useQueryState(href("messages"), ["q", "view", "page"]);
  const { data, error, loading, reload } = useAdminData(`messages${qs ? `?${qs}` : ""}`);
  const [deleting, setDeleting] = useState(null);
  const view = query.view || "open";

  const act = (message, action) =>
    request(`messages/${message.id}`, { method: "POST", body: { action } }).then((result) => {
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
      <ErrorNote message={error} onRetry={reload} />
      {loading && !data ? (
        <Card padded={false}><RowsSkeleton rows={4} /></Card>
      ) : data?.messages.length ? (
        <div className={`rise-group space-y-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {data.messages.map((message) => (
            <article key={message.id} className="glass rounded-2xl p-4 sm:p-5">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">
                    {message.name}{" "}
                    <a href={`mailto:${message.email}`} className="font-normal !text-gray-600 hover:!text-indigo-700">&lt;{message.email}&gt;</a>
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600">
                    {message.topicLabel}, {timeAgo(message.createdAt)}
                    {message.account && (
                      <>
                        ,{" "}
                        <Link href={href(`users/${message.account.id}`)} className="font-medium !text-indigo-700 hover:underline">their account</Link>
                      </>
                    )}
                  </p>
                </div>
                {message.handledAt ? <Badge tone="green">Handled {timeAgo(message.handledAt)}</Badge> : <Badge tone="amber">Open</Badge>}
              </header>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">{message.message}</p>
              <footer className="mt-4 flex flex-wrap gap-2">
                <a href={replyLink(message)} className="inline-flex h-8 items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-3 text-xs font-semibold !text-white shadow-sm transition hover:from-indigo-700 hover:to-purple-700">
                  <FaReply className="h-3 w-3" /> Reply by email
                </a>
                {message.handledAt ? (
                  <Button size="sm" onClick={() => act(message, "reopen").catch((err) => showToast(err.message, "error"))}><FaUndo className="h-3 w-3" /> Reopen</Button>
                ) : (
                  <Button size="sm" onClick={() => act(message, "handle").catch((err) => showToast(err.message, "error"))}><FaCheck className="h-3 w-3" /> Mark handled</Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setDeleting(message)}><FaTrashAlt className="h-3 w-3" /> Delete</Button>
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <Card>
          <Empty title={view === "open" ? "No open messages" : "No messages"} text={view === "open" && !query.q ? "Everything sent through the contact form has been handled." : "Try another search."} />
        </Card>
      )}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setQuery({ page: String(page) })} />}

      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} title="Delete this message?" confirmLabel="Delete" danger onConfirm={() => act(deleting, "delete")}>
        <p>The message from {deleting?.name} is removed for good. Mark it handled instead if you might need it again.</p>
      </ConfirmModal>
    </div>
  );
}
