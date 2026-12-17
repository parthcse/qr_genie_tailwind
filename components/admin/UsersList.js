import Link from "next/link";
import { FaChevronRight } from "react-icons/fa";
import { USER_FILTERS } from "@/lib/admin/labels";
import { Avatar, Badge, Card, Empty, ErrorNote, Pager, RowsSkeleton, SearchBox, Select, fmtDate, fmtNumber, useAdminData, useQueryState } from "./ui";
import { PeriodPicker, PeriodSummary } from "./UsersPeriod";

export default function UsersList({ href }) {
  const [query, setQuery, qs] = useQueryState(href("users"), ["q", "filter", "period", "from", "to", "page"]);
  const { data, error, loading, reload } = useAdminData(`users${qs ? `?${qs}` : ""}`);

  return (
    <div className="space-y-4">
      <div className="rise flex flex-col gap-2 sm:flex-row">
        <SearchBox value={query.q} onChange={(q) => setQuery({ q })} placeholder="Search by email, name or company" />
        <Select label="Show" value={query.filter} onChange={(filter) => setQuery({ filter })} options={USER_FILTERS} />
      </div>
      <PeriodPicker query={query} setQuery={setQuery} />
      <PeriodSummary query={query} setQuery={setQuery} />
      <ErrorNote message={error} onRetry={reload} />
      <Card padded={false}>
        {loading && !data ? (
          <RowsSkeleton />
        ) : data?.users.length ? (
          <ul className={`divide-y divide-indigo-950/[0.05] transition-opacity ${loading ? "opacity-60" : ""}`}>
            {data.users.map((user) => (
              <li key={user.id}>
                <Link href={href(`users/${user.id}`)} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-white/70 sm:px-5">
                  <Avatar name={user.name} email={user.email} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-gray-900">{user.name || user.email}</span>
                      {!user.emailVerifiedAt && <Badge tone="amber">Email not confirmed</Badge>}
                    </span>
                    <span className="block truncate text-xs text-gray-600">
                      {user.name ? user.email : "No name"}
                      {user.company ? `, ${user.company}` : ""}
                    </span>
                    <span className="block text-xs text-gray-600 md:hidden">Joined {fmtDate(user.createdAt)}</span>
                  </span>
                  <span className="hidden flex-none text-right text-xs text-gray-600 md:block">
                    <span className="block tabular-nums">
                      {fmtNumber(user.codes)} {user.codes === 1 ? "code" : "codes"}, {fmtNumber(user.scans)} scans
                    </span>
                    <span className="block">Joined {fmtDate(user.createdAt)}</span>
                  </span>
                  <Badge tone={user.plan.tone} className="hidden sm:inline-flex">
                    {user.plan.label}
                  </Badge>
                  <FaChevronRight className="h-3 w-3 flex-none text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500 motion-reduce:transform-none" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No users match" text={query.q || query.filter || query.period || query.from || query.to ? "Try other dates, another search or another filter." : "Accounts appear here as people sign up."} />
        )}
      </Card>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(page) => setQuery({ page: String(page) })} />}
    </div>
  );
}
