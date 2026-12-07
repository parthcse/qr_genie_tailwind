import { useState } from "react";
import Link from "next/link";
import { FaExternalLinkAlt, FaLock } from "react-icons/fa";
import { QR_TYPES, qrTypeLabel } from "@/lib/qr/qrTypes";
import { pauseReasonLabel } from "@/lib/admin/labels";
import { SITE_URL } from "@/lib/site";
import { Badge, Button, Card, ConfirmModal, Empty, ErrorNote, Pager, RowsSkeleton, SearchBox, Select, fmtDate, fmtNumber, useAdminData, useAdminRequest, useQueryState } from "./ui";

const STATUS_OPTIONS = [
  { value: "", label: "Active and paused" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "deleted", label: "Deleted" },
];

// offReason (from the server) also covers active codes whose owner's plan has ended: scans already show a paused page
function statusBadge(code) {
  if (code.status === "DELETED") return <Badge tone="grey">Deleted</Badge>;
  if (code.offReason) return <Badge tone="amber">{pauseReasonLabel(code.offReason) || "Paused"}</Badge>;
  return <Badge tone="green">Active</Badge>;
}

export default function CodesList({ href, showToast }) {
  const request = useAdminRequest();
  const [query, setQuery, qs] = useQueryState(href("qr-codes"), ["q", "status", "type", "page"]);
  const { data, error, loading, reload } = useAdminData(`qrs${qs ? `?${qs}` : ""}`);
  const [deleting, setDeleting] = useState(null);
  const typeOptions = [{ value: "", label: "All types" }, ...QR_TYPES.map((type) => ({ value: type.id, label: type.label }))];

  const act = (code, action) =>
    request(`qrs/${code.id}`, { method: "POST", body: { action } }).then((result) => {
      showToast(result.message);
      reload();
    });

  return (
    <div className="space-y-4">
      <div className="rise flex flex-col gap-2 sm:flex-row">
        <SearchBox value={query.q} onChange={(q) => setQuery({ q })} placeholder="Search by name, short link, destination or owner's email" />
        <Select label="Status" value={query.status} onChange={(status) => setQuery({ status })} options={STATUS_OPTIONS} />
        <Select label="Type" value={query.type} onChange={(type) => setQuery({ type })} options={typeOptions} />
      </div>
      <ErrorNote message={error} onRetry={reload} />
      <Card padded={false}>
        {loading && !data ? (
          <RowsSkeleton />
        ) : data?.codes.length ? (
          <ul className={`divide-y divide-indigo-950/[0.05] transition-opacity ${loading ? "opacity-60" : ""}`}>
            {data.codes.map((code) => (
              <li key={code.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-gray-900">{code.name || "Untitled"}</span>
                    {code.hasPassword && <FaLock className="h-3 w-3 flex-none text-gray-400" title="Password protected" />}
                  </span>
                  <span className="block truncate text-xs text-gray-600">
                    {qrTypeLabel(code.type)}
                    {code.linkType === "STATIC" ? ", static" : (
                      <>
                        ,{" "}
                        <a href={`${SITE_URL}/r/${code.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 !text-indigo-700 hover:underline">
                          /r/{code.slug} <FaExternalLinkAlt className="h-2 w-2" />
                        </a>
                      </>
                    )}
                    {/* Only web addresses: a static code's content can hold a Wi-Fi password */}
                    {/^https?:\/\//i.test(code.targetUrl || "") ? `, to ${code.targetUrl.slice(0, 80)}` : ""}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {code.user ? (
                      <Link href={href(`users/${code.user.id}`)} className="!text-gray-600 hover:!text-indigo-700 hover:underline">{code.user.email}</Link>
                    ) : "No owner"}
                    , made {fmtDate(code.createdAt)}, {fmtNumber(code.scanCount)} scans
                  </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  {statusBadge(code)}
                  {code.status !== "DELETED" && code.linkType !== "STATIC" && (
                    code.status === "ACTIVE" ? (
                      <Button size="sm" variant="ghost" onClick={() => act(code, "pause").catch((err) => showToast(err.message, "error"))}>Pause</Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => act(code, "resume").catch((err) => showToast(err.message, "error"))}>Resume</Button>
                    )
                  )}
                  {code.status !== "DELETED" && (
                    <Button size="sm" variant="dangerSoft" onClick={() => setDeleting(code)}>Delete</Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No QR codes match" text={query.q || query.status || query.type ? "Try another search or filter." : "Codes appear here as people make them."} />
        )}
      </Card>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setQuery({ page: String(page) })} />}

      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} title="Delete this QR code?" confirmLabel="Delete code" danger onConfirm={() => act(deleting, "delete")}>
        <p>
          <span className="font-medium text-gray-900">{deleting?.name || "Untitled"}</span> ({deleting?.user?.email || "no owner"}) disappears from its owner&apos;s dashboard, and
          {deleting?.linkType === "STATIC" ? " its page" : " its short link"} says the code isn&apos;t found. Printed copies stop working. Its scan history is kept.
        </p>
      </ConfirmModal>
    </div>
  );
}
