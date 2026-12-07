// QR codes in the admin area: every code of every user, and pausing, resuming or deleting one. Server only.
import prisma from "@/lib/prisma";
import { getQrPauseReason, PLAN_STATUS_FIELDS } from "@/lib/billing/subscription";
import { fileIdsOfCode, removeUnusedFiles } from "@/lib/qr/fileStore";
import { AdminError } from "./access";
import { logAdminAction } from "./log";
import { PAGE_SIZE, searchText } from "./users";

const STATUSES = { active: "ACTIVE", paused: "PAUSED", deleted: "DELETED" };

/** One page of codes, newest first, matching a search (name, short link, destination or owner's email) and filters */
export async function listCodes({ q, status, type, page }) {
  const text = searchText(q);
  const where = {
    AND: [
      // Deleted codes only when asked for: they're gone for their owners
      STATUSES[status] ? { status: STATUSES[status] } : { status: { not: "DELETED" } },
      typeof type === "string" && /^[a-z-]{2,30}$/.test(type) ? { type } : {},
      text
        ? {
            OR: [
              { name: { contains: text, mode: "insensitive" } },
              { slug: { contains: text, mode: "insensitive" } },
              { targetUrl: { contains: text, mode: "insensitive" } },
              { user: { email: { contains: text, mode: "insensitive" } } },
            ],
          }
        : {},
    ],
  };
  const current = Math.max(1, Math.min(10_000, Number.parseInt(page, 10) || 1));
  const [total, codes] = await Promise.all([
    prisma.qRCode.count({ where }),
    prisma.qRCode.findMany({
      where,
      select: {
        id: true, name: true, slug: true, type: true, linkType: true, status: true, deactivatedReason: true, scanCount: true,
        createdAt: true, targetUrl: true, passwordHash: true, user: { select: { ...PLAN_STATUS_FIELDS, email: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (current - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return {
    total,
    page: current,
    pageSize: PAGE_SIZE,
    // Only whether a code has a password, never its hash. offReason: why scans show a paused page, also when the
    // owner's plan has ended but they haven't signed in since (the database pauses codes only then).
    codes: codes.map(({ passwordHash, user, ...code }) => ({
      ...code,
      hasPassword: !!passwordHash,
      offReason: code.status === "PAUSED" ? code.deactivatedReason || "MANUAL" : code.status === "ACTIVE" && user ? getQrPauseReason(user) : null,
      user: user ? { id: user.id, email: user.email, name: user.name } : null,
    })),
  };
}

/** POST /api/admin/qrs/[id] { action: "pause" | "resume" | "delete" } */
export async function runCodeAction(admin, id, { action } = {}) {
  const qr = await prisma.qRCode.findUnique({ where: { id: String(id || "") }, include: { user: { select: { ...PLAN_STATUS_FIELDS, email: true } } } });
  if (!qr || qr.status === "DELETED") throw new AdminError("This QR code doesn't exist any more.", 404);
  const label = `/r/${qr.slug}${qr.name ? ` (${qr.name})` : ""}`;
  const log = (name, details) => logAdminAction(admin, { action: name, targetType: "qr", targetId: qr.id, targetLabel: label, details: { owner: qr.user?.email || null, ...details } });

  if (action === "pause") {
    if (qr.linkType === "STATIC") throw new AdminError("Static codes hold their content in the printed pattern, so they can't be paused.");
    if (qr.status === "PAUSED") throw new AdminError("This code is already paused.");
    await prisma.qRCode.update({ where: { id: qr.id }, data: { status: "PAUSED", deactivatedReason: "MANUAL" } });
    await log("qr.pause");
    return { message: "Paused. Scans now show a paused page." };
  }
  if (action === "resume") {
    if (qr.status === "ACTIVE") throw new AdminError("This code is already active.");
    const reason = getQrPauseReason(qr.user);
    if (reason === "SUSPENDED") throw new AdminError("Its owner is suspended. Lift the suspension first.");
    if (reason) throw new AdminError("Its owner's trial or plan has ended, so scans would still show a paused page. Reactivate their trial (on their user page) or change their plan first.");
    await prisma.qRCode.update({ where: { id: qr.id }, data: { status: "ACTIVE", deactivatedReason: null } });
    await log("qr.resume");
    return { message: "Resumed. Scans work again." };
  }
  if (action === "delete") {
    // The same soft delete as the owner's: the short link says "not found", the scan history stays
    await prisma.qRCode.update({ where: { id: qr.id }, data: { status: "DELETED", deactivatedReason: "MANUAL" } });
    if (qr.userId) await removeUnusedFiles(qr.userId, fileIdsOfCode(qr));
    await log("qr.delete", { type: qr.type, scans: qr.scanCount });
    return { message: "Deleted. Its short link now says the code isn't found." };
  }
  throw new AdminError("Unknown action.");
}
