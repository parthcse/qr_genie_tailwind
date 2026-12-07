import Link from "next/link";
import { ACTION_LABELS, money } from "@/lib/admin/labels";
import { Card, Empty, ErrorNote, Pager, RowsSkeleton, Select, fmtDateTime, useAdminData, useQueryState } from "./ui";

const ACTION_OPTIONS = [{ value: "", label: "All actions" }, ...Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label }))];

/** The useful part of an entry's details, in words */
function detailText(action) {
  const d = action.details || {};
  if (action.action === "payment.refund") return `${money(d.amount, d.currency)}${d.reason ? `: ${d.reason}` : ""}`;
  if (action.action === "user.plan") return `${d.from} to ${d.to}${d.note ? ` (${d.note})` : ""}`;
  if (action.action === "user.reactivate_trial") return `${d.days} days, until ${new Date(d.until).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}; ${d.codesOn} ${d.codesOn === 1 ? "code" : "codes"} back on${d.emailed === true ? "; emailed" : d.emailed === false ? "; email failed" : ""}`;
  if (action.action === "user.profile") return d.newEmail ? `Email ${d.oldEmail} to ${d.newEmail}` : d.fields ? `Changed ${d.fields.join(", ")}` : "";
  if (action.action === "message.reply") return d.subject ? `"${d.subject}"` : "";
  if (d.reason) return d.reason;
  if (d.note) return d.note;
  if (d.owner) return `Owner ${d.owner}`;
  return "";
}

export default function Activity({ href }) {
  const [query, setQuery, qs] = useQueryState(href("activity"), ["action", "page"]);
  const { data, error, loading, reload } = useAdminData(`activity${qs ? `?${qs}` : ""}`);

  return (
    <div className="space-y-4">
      <div className="rise flex">
        <Select label="Action" value={query.action} onChange={(action) => setQuery({ action })} options={ACTION_OPTIONS} />
      </div>
      <ErrorNote message={error} onRetry={reload} />
      <Card padded={false}>
        {loading && !data ? (
          <RowsSkeleton />
        ) : data?.actions.length ? (
          <ul className={`divide-y divide-indigo-950/[0.05] transition-opacity ${loading ? "opacity-60" : ""}`}>
            {data.actions.map((action) => {
              const detail = detailText(action);
              const label = action.targetType === "user" && action.targetId && action.action !== "user.delete" ? (
                <Link href={href(`users/${action.targetId}`)} className="!text-indigo-700 hover:underline">{action.targetLabel}</Link>
              ) : (
                action.targetLabel
              );
              return (
                <li key={action.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:gap-4 sm:px-5">
                  <span className="w-40 flex-none text-xs tabular-nums text-gray-600">{fmtDateTime(action.createdAt)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-gray-900">
                      <span className="font-semibold">{ACTION_LABELS[action.action] || action.action}</span>
                      {action.targetLabel && <> &middot; {label}</>}
                    </span>
                    {detail && <span className="block break-words text-xs text-gray-600">{detail}</span>}
                  </span>
                  <span className="flex-none text-xs text-gray-500">{action.adminEmail}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="Nothing logged yet" text="Every change made in the admin area is listed here: who did it, when, and to what." />
        )}
      </Card>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setQuery({ page: String(page) })} />}
    </div>
  );
}
