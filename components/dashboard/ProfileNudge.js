import { useEffect, useState } from "react";
import Link from "next/link";
import { FaUserEdit } from "react-icons/fa";

// The personal details the card asks for (the account page's Personal information); company is left out, since not
// everyone has one
const PROFILE_FIELDS = ["name", "telephone", "address", "city", "state", "zipCode", "country"];
const HIDE_DAYS = 14;
const storageKey = (userId) => `qrgenie.profileNudgeHidden.${userId}`;

/** How many of the profile details an account has: { added, total } */
export function profileProgress(user) {
  const added = PROFILE_FIELDS.filter((field) => String(user?.[field] || "").trim()).length;
  return { added, total: PROFILE_FIELDS.length };
}

/**
 * "Complete your profile": a small card on the dashboard's first page (DashboardLayout) while the account's personal
 * details have gaps. Nothing needs them, so it only nudges: "Not now" hides it for 14 days in this browser, and it
 * goes away once everything is filled in. Billing details are asked for separately, at the first purchase.
 */
export default function ProfileNudge({ user }) {
  // Hidden until we know: the browser's "Not now" can only be read after the page has loaded
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    let until = 0;
    try {
      until = Number(window.localStorage.getItem(storageKey(user.id))) || 0;
    } catch {
      // Blocked storage: show it; "Not now" then hides it for this visit only
    }
    setHidden(until > Date.now());
  }, [user?.id]);

  if (!user?.id || hidden) return null;
  const { added, total } = profileProgress(user);
  if (added >= total) return null;

  const notNow = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(storageKey(user.id), String(Date.now() + HIDE_DAYS * 24 * 60 * 60 * 1000));
    } catch {
      // It just comes back next visit
    }
  };
  const percent = Math.max(6, Math.round((added / total) * 100));

  return (
    <section aria-label="Complete your profile" className="glass rise mb-4 flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:p-5">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
        <FaUserEdit className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-gray-900">Complete your profile</p>
        <p className="mt-0.5 text-sm text-gray-600">
          Add your phone number and address. We&apos;ll fill them in for you at checkout, and they help us reach you if
          anything needs your attention.
        </p>
        <div className="mt-2.5 flex items-center gap-3">
          <div className="h-1.5 w-40 max-w-full overflow-hidden rounded-full bg-indigo-950/[0.06]" aria-hidden="true">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-purple-600" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-xs tabular-nums text-gray-600">
            {added} of {total} details added
          </span>
        </div>
      </div>
      <div className="flex flex-none items-center gap-2">
        <Link
          href="/dashboard/account"
          className="btn-shine inline-flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-4 text-sm font-semibold !text-white shadow-md shadow-indigo-500/20 transition hover:from-indigo-700 hover:to-purple-700"
        >
          Complete profile
        </Link>
        <button
          type="button"
          onClick={notNow}
          className="inline-flex h-10 items-center rounded-xl px-3 text-sm font-medium text-gray-600 transition hover:bg-white/70 hover:text-gray-900"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
