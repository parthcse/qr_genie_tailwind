// The admin overview's numbers (GET /api/admin/overview). Server only.
import prisma from "@/lib/prisma";
import { revenueSummary } from "./payments";
import { planBadge } from "./labels";

const DAY = 24 * 60 * 60 * 1000;

export async function overview() {
  const now = new Date();
  const notAdmin = { role: { not: "admin" } };
  const [
    users, newWeek, newMonth, trials, paying, cancelled, suspended, unverified,
    codes, activeCodes, scansAll, scansWeek, openMessages, revenue, recentUsers, recentInvoices, recentActions,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * DAY) } } }),
    prisma.user.count({ where: { createdAt: { gte: new Date(Date.now() - 30 * DAY) } } }),
    prisma.user.count({ where: { ...notAdmin, subscriptionPlan: "TRIAL", trialEndsAt: { gte: now }, suspendedAt: null } }),
    prisma.user.count({ where: { ...notAdmin, subscriptionPlan: "BASIC", subscriptionEndsAt: { gte: now }, subscriptionCancelledAt: null, suspendedAt: null } }),
    prisma.user.count({ where: { ...notAdmin, subscriptionPlan: "BASIC", subscriptionEndsAt: { gte: now }, subscriptionCancelledAt: { not: null } } }),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.user.count({ where: { emailVerifiedAt: null } }),
    prisma.qRCode.count({ where: { status: { not: "DELETED" } } }),
    prisma.qRCode.count({ where: { status: "ACTIVE" } }),
    prisma.qRCode.aggregate({ _sum: { scanCount: true } }),
    prisma.scanEvent.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * DAY) }, blockedByStatus: false } }),
    prisma.contactMessage.count({ where: { handledAt: null } }),
    revenueSummary(),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, email: true, name: true, createdAt: true, role: true, subscriptionPlan: true, subscriptionMonths: true, trialEndsAt: true, subscriptionStartedAt: true, subscriptionEndsAt: true, subscriptionCancelledAt: true, suspendedAt: true },
    }),
    prisma.invoice.findMany({
      orderBy: { paidAt: "desc" },
      take: 6,
      select: { id: true, number: true, paidAt: true, total: true, currency: true, customer: true },
    }),
    prisma.adminAction.findMany({ orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  return {
    users: { total: users, newWeek, newMonth, trials, paying, cancelled, suspended, unverified },
    codes: { total: codes, active: activeCodes, scans: scansAll._sum.scanCount || 0, scansWeek },
    openMessages,
    revenue,
    recentUsers: recentUsers.map((user) => ({ id: user.id, email: user.email, name: user.name, createdAt: user.createdAt, plan: planBadge(user) })),
    recentInvoices: recentInvoices.map(({ customer, ...invoice }) => ({ ...invoice, customerName: customer?.name || null, customerEmail: customer?.email || null })),
    recentActions,
  };
}
