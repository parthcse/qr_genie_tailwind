import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import { FaArrowLeft, FaChartPie, FaEnvelopeOpenText, FaHistory, FaLock, FaQrcode, FaReceipt, FaShieldAlt, FaUsers } from "react-icons/fa";
import DashboardLayout from "@/components/layout/DashboardLayout";
import SeoMeta from "@/components/layout/SeoMeta";
import { setAdminBase } from "@/components/layout/PageSkeleton";
import { ToastHost, useToast } from "@/components/dashboard/DashboardUi";
import { Button, inputClass, useAdminRequest } from "./ui";
import Overview from "./Overview";
import UsersList from "./UsersList";
import UserDetail from "./UserDetail";
import CodesList from "./CodesList";
import Payments from "./Payments";
import Messages from "./Messages";
import Activity from "./Activity";

const SECTIONS = {
  "": { title: "Admin overview", description: "How QR-Genie is doing, and what needs you", Component: Overview },
  users: { title: "Users", description: "Every account, its plan and what it's made", Component: UsersList },
  "qr-codes": { title: "QR codes", description: "Every QR code of every user", Component: CodesList },
  payments: { title: "Payments", description: "Invoices, revenue and refunds", Component: Payments },
  messages: { title: "Messages", description: "What people sent through the contact form", Component: Messages },
  activity: { title: "Activity log", description: "Every change made in the admin area", Component: Activity },
};

/** The emailed-code screen shown until this browser unlocks the admin area (lib/admin/access.js) */
function UnlockScreen({ email }) {
  const router = useRouter();
  const request = useAdminRequest();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const sendCode = async () => {
    setBusy(true);
    setError("");
    try {
      await request("unlock", { method: "POST", body: { send: true } });
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const verify = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request("unlock", { method: "POST", body: { code } });
      router.replace(router.asPath);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const masked = email ? email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => `${a}${"•".repeat(Math.min(6, b.length))}${c}`) : "your email";

  return (
    <div className="dash-shell flex min-h-screen items-center justify-center px-4 py-10">
      <div className="dash-backdrop" aria-hidden="true">
        <span className="dash-finder dash-finder-a" />
        <span className="dash-finder dash-finder-b" />
      </div>
      <div className="glass-strong relative w-full max-w-sm rounded-2xl p-6 text-center sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-500/25">
          <FaShieldAlt className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-xl font-bold tracking-tight text-gray-900">Unlock the admin area</h1>
        {!sent ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              For your safety, we&apos;ll email a 6-digit code to <span className="font-medium text-gray-900">{masked}</span>. It unlocks this browser for 12 hours.
            </p>
            <Button variant="primary" className="mt-6 w-full" onClick={sendCode} disabled={busy}>
              {busy ? "Sending…" : "Email me a code"}
            </Button>
          </>
        ) : (
          <form onSubmit={verify}>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              We sent a code to <span className="font-medium text-gray-900">{masked}</span>. It expires in 10 minutes.
            </p>
            <label className="mt-5 block text-left">
              <span className="mb-1 block text-xs font-medium text-gray-700">6-digit code</span>
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                className={`${inputClass} h-12 text-center font-mono text-xl tracking-[0.4em]`}
                aria-label="6-digit code"
              />
            </label>
            <Button type="submit" variant="primary" className="mt-4 w-full" disabled={busy || code.length !== 6}>
              {busy ? "Checking…" : "Unlock"}
            </Button>
            <button type="button" onClick={sendCode} disabled={busy} className="mt-3 text-xs font-medium !text-indigo-700 hover:underline disabled:opacity-60">
              Send a new code
            </button>
          </form>
        )}
        {error && (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
            {error}
          </p>
        )}
        <button type="button" onClick={() => router.push("/dashboard")} className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium !text-gray-600 hover:!text-gray-900">
          <FaArrowLeft className="h-3 w-3" /> Back to my dashboard
        </button>
      </div>
    </div>
  );
}

/**
 * The admin area (pages/[adminPath]/[[...section]].js): the dashboard's shell with the admin menu, and the section the
 * address names. base is the admin area's address, which only reaches admins.
 */
export default function AdminArea({ base, section, unlocked, admin }) {
  const router = useRouter();
  const request = useAdminRequest();
  const { toast, showToast } = useToast(4200);
  const [openMessages, setOpenMessages] = useState(0);

  useEffect(() => setAdminBase(base), [base]);

  const refreshCounts = useCallback(() => {
    if (!unlocked) return;
    request("messages?view=open")
      .then((data) => setOpenMessages(data.open || 0))
      .catch(() => {});
  }, [request, unlocked]);
  useEffect(() => refreshCounts(), [refreshCounts]);

  const parts = section ? section.split("/") : [];
  const top = parts[0] || "";
  const userId = top === "users" && parts[1] ? parts[1] : null;

  if (!unlocked) {
    return (
      <>
        <SeoMeta title="Admin | QR-Genie" path={base} noindex />
        <UnlockScreen email={admin.email} />
      </>
    );
  }

  const href = (path) => `${base}${path ? `/${path}` : ""}`;
  const navigation = {
    groups: [
      {
        title: "Admin",
        items: [
          { href: href(""), label: "Overview", icon: FaChartPie },
          { href: href("users"), label: "Users", icon: FaUsers },
          { href: href("qr-codes"), label: "QR codes", icon: FaQrcode },
          { href: href("payments"), label: "Payments", icon: FaReceipt },
          { href: href("messages"), label: "Messages", icon: FaEnvelopeOpenText, badge: openMessages },
          { href: href("activity"), label: "Activity log", icon: FaHistory },
        ],
      },
      { title: "Leave", items: [{ href: "/dashboard", label: "My dashboard", icon: FaArrowLeft }] },
    ],
    isActive: (link) => (link === href("") ? top === "" : link.startsWith(`${base}/`) && link === href(top)),
  };

  const lock = async () => {
    try {
      await request("unlock", { method: "DELETE" });
    } finally {
      router.replace(base);
    }
  };

  const info = SECTIONS[top];
  const Section = userId ? UserDetail : info.Component;
  const shared = { base, href, showToast, refreshCounts, admin };

  return (
    <DashboardLayout
      navigation={navigation}
      title={userId ? "User" : info.title}
      description={userId ? "Their account, plan, codes and payments" : info.description}
      actions={
        <Button size="sm" variant="secondary" onClick={lock} title="Lock the admin area in this browser" aria-label="Lock the admin area">
          <FaLock className="h-3 w-3" /> <span className="hidden sm:inline">Lock</span>
        </Button>
      }
    >
      <SeoMeta title={`${userId ? "User" : info.title} | QR-Genie admin`} path={base} noindex />
      <Section key={userId || top} {...shared} userId={userId} />
      <ToastHost toast={toast} />
    </DashboardLayout>
  );
}
