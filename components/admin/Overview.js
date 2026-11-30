import Link from "next/link";
import { FaCoins, FaEnvelopeOpenText, FaQrcode, FaUserClock, FaUsers, FaWaveSquare, FaCrown } from "react-icons/fa";
import { AdminContentSkeleton } from "@/components/layout/PageSkeleton";
import { ACTION_LABELS, money } from "@/lib/admin/labels";
import { Avatar, Badge, Card, Empty, ErrorNote, Stat, fmtNumber, timeAgo, useAdminData } from "./ui";

/** Revenue in both currencies, the larger first: "₹24,000 + $239.88" */
function revenueText(byCurrency) {
  const parts = ["INR", "USD"].filter((c) => byCurrency?.[c]?.total).map((c) => money(byCurrency[c].total, c));
  return parts.length ? parts.join(" + ") : money(0, "INR");
}

export default function Overview({ href }) {
  const { data, error, loading, reload } = useAdminData("overview");
  if (loading && !data) return <AdminContentSkeleton />;
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;
  const { users, codes, revenue, openMessages } = data;

  return (
    <div className="space-y-4">
      <div className="rise-group grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Users" value={fmtNumber(users.total)} hint={`${fmtNumber(users.newWeek)} new this week, ${fmtNumber(users.newMonth)} in 30 days`} href={href("users")} icon={FaUsers} />
        <Stat label="Paying" value={fmtNumber(users.paying)} hint={users.cancelled ? `${users.cancelled} cancelled, still running` : "Subscribed and renewing"} href={href("users?filter=paid")} icon={FaCrown} />
        <Stat label="On free trial" value={fmtNumber(users.trials)} hint={users.unverified ? `${users.unverified} haven't confirmed their email` : "Trials running now"} href={href("users?filter=trial")} icon={FaUserClock} />
        <Stat label="Open messages" value={fmtNumber(openMessages)} hint={openMessages ? "Waiting for a reply" : "All handled"} href={href("messages")} icon={FaEnvelopeOpenText} />
        <Stat label="Revenue this month" value={revenueText(revenue.month)} hint={`Last 30 days: ${revenueText(revenue.last30)}`} href={href("payments")} icon={FaCoins} />
        <Stat label="Revenue all time" value={revenueText(revenue.all)} hint={`${fmtNumber(Object.values(revenue.all).reduce((n, c) => n + c.count, 0))} payments`} href={href("payments")} icon={FaCoins} />
        <Stat label="QR codes" value={fmtNumber(codes.total)} hint={`${fmtNumber(codes.active)} active`} href={href("qr-codes")} icon={FaQrcode} />
        <Stat label="Scans" value={fmtNumber(codes.scans)} hint={`${fmtNumber(codes.scansWeek)} in the last 7 days`} icon={FaWaveSquare} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Newest sign-ups" action={<Link href={href("users")} className="text-xs font-medium !text-indigo-700 hover:underline">All users</Link>} padded={false}>
          {data.recentUsers.length ? (
            <ul className="px-2 pb-2">
              {data.recentUsers.map((user) => (
                <li key={user.id}>
                  <Link href={href(`users/${user.id}`)} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-white/70">
                    <Avatar name={user.name} email={user.email} className="!h-8 !w-8" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">{user.name || user.email}</span>
                      <span className="block truncate text-xs text-gray-600">{timeAgo(user.createdAt)}</span>
                    </span>
                    <Badge tone={user.plan.tone}>{user.plan.label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No users yet" />
          )}
        </Card>

        <Card title="Latest payments" action={<Link href={href("payments")} className="text-xs font-medium !text-indigo-700 hover:underline">All payments</Link>} padded={false}>
          {data.recentInvoices.length ? (
            <ul className="px-2 pb-2">
              {data.recentInvoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link href={href(`payments?open=${invoice.id}`)} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-white/70">
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100">
                      <FaCoins className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">{invoice.customerName || invoice.customerEmail || invoice.number}</span>
                      <span className="block truncate text-xs text-gray-600">
                        {invoice.number} · {timeAgo(invoice.paidAt)}
                      </span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-gray-900">{money(invoice.total, invoice.currency)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No payments yet" text="Invoices appear here as customers pay." />
          )}
        </Card>

        <Card title="Recent admin actions" action={<Link href={href("activity")} className="text-xs font-medium !text-indigo-700 hover:underline">Activity log</Link>} padded={false}>
          {data.recentActions.length ? (
            <ul className="px-4 pb-3">
              {data.recentActions.map((action) => (
                <li key={action.id} className="flex items-start gap-3 border-b border-indigo-950/[0.05] py-2.5 last:border-0">
                  <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-indigo-400" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-gray-900">{ACTION_LABELS[action.action] || action.action}</span>
                    <span className="block truncate text-xs text-gray-600">
                      {action.targetLabel ? `${action.targetLabel} · ` : ""}
                      {timeAgo(action.createdAt)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Nothing yet" text="Changes you make here are listed for the record." />
          )}
        </Card>
      </div>

      {users.suspended > 0 && (
        <p className="rise text-xs text-gray-600">
          {users.suspended} suspended {users.suspended === 1 ? "account" : "accounts"}.{" "}
          <Link href={href("users?filter=suspended")} className="font-medium !text-indigo-700 hover:underline">
            See them
          </Link>
        </p>
      )}
    </div>
  );
}
