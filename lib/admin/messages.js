// Contact form messages in the admin area (ContactMessage): the inbox, and marking them handled. Server only.
import prisma from "@/lib/prisma";
import { CONTACT_TOPICS } from "@/lib/site";
import { AdminError } from "./access";
import { logAdminAction } from "./log";
import { PAGE_SIZE, searchText } from "./users";

const topicLabel = (value) => CONTACT_TOPICS.find((topic) => topic.value === value)?.label || value;

/** One page of messages, newest first: open ones by default, or handled, or all; matching a search */
export async function listMessages({ q, view, page }) {
  const text = searchText(q);
  const where = {
    AND: [
      view === "handled" ? { handledAt: { not: null } } : view === "all" ? {} : { handledAt: null },
      text
        ? { OR: ["name", "email", "message"].map((field) => ({ [field]: { contains: text, mode: "insensitive" } })) }
        : {},
    ],
  };
  const current = Math.max(1, Math.min(10_000, Number.parseInt(page, 10) || 1));
  const [total, rows, open] = await Promise.all([
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.findMany({ where, orderBy: { createdAt: "desc" }, skip: (current - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.contactMessage.count({ where: { handledAt: null } }),
  ]);
  // Who sent it, when they have an account: by the account they were signed in to, else by email
  const emails = [...new Set(rows.map((row) => row.email.toLowerCase()))];
  const accounts = rows.length
    ? await prisma.user.findMany({
        where: { OR: [{ id: { in: rows.map((row) => row.userId).filter(Boolean) } }, { email: { in: emails } }] },
        select: { id: true, email: true },
      })
    : [];
  const accountFor = (row) => accounts.find((a) => a.id === row.userId) || accounts.find((a) => a.email === row.email.toLowerCase()) || null;
  return {
    total,
    open,
    page: current,
    pageSize: PAGE_SIZE,
    messages: rows.map(({ ipHash, ...row }) => ({ ...row, topicLabel: topicLabel(row.topic), account: accountFor(row) })),
  };
}

/** POST /api/admin/messages/[id] { action: "handle" | "reopen" | "delete" } */
export async function runMessageAction(admin, id, { action } = {}) {
  const message = await prisma.contactMessage.findUnique({ where: { id: String(id || "") } });
  if (!message) throw new AdminError("This message doesn't exist any more.", 404);
  const log = (name) => logAdminAction(admin, { action: name, targetType: "message", targetId: message.id, targetLabel: `${message.name} <${message.email}>`, details: { topic: message.topic } });

  if (action === "handle") {
    await prisma.contactMessage.update({ where: { id: message.id }, data: { handledAt: new Date(), handledBy: admin.email } });
    await log("message.handle");
    return { message: "Marked as handled." };
  }
  if (action === "reopen") {
    await prisma.contactMessage.update({ where: { id: message.id }, data: { handledAt: null, handledBy: null } });
    await log("message.reopen");
    return { message: "Moved back to open messages." };
  }
  if (action === "delete") {
    await prisma.contactMessage.delete({ where: { id: message.id } });
    await log("message.delete");
    return { message: "Deleted." };
  }
  throw new AdminError("Unknown action.");
}
