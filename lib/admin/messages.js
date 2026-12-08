// Contact form messages in the admin area (ContactMessage): the inbox as conversations, replying by email from here,
// and marking them handled. Server only.
import prisma from "@/lib/prisma";
import { CONTACT_TOPICS } from "@/lib/site";
import { emailConfigured, sendContactReplyEmail, senderAddress } from "@/lib/email";
import { newEmailMessageId } from "@/lib/contactReplies";
import { inboxStatus, syncInbox } from "@/lib/inboxSync";
import { AdminError } from "./access";
import { logAdminAction } from "./log";
import { PAGE_SIZE, searchText } from "./users";

const topicLabel = (value) => CONTACT_TOPICS.find((topic) => topic.value === value)?.label || value;
const dateText = (date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(date);

/**
 * One page of conversations, the most recent activity first (a new answer from the customer brings one back to the
 * top): open ones by default, or handled, or all; matching a search. Each has its replies, oldest first.
 */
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
    prisma.contactMessage.findMany({
      where,
      orderBy: { lastActivityAt: "desc" },
      skip: (current - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { replies: { orderBy: { createdAt: "asc" }, select: { id: true, fromAdmin: true, authorEmail: true, subject: true, body: true, createdAt: true } } },
    }),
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
    from: senderAddress(),
    inbox: await inboxStatus(),
    messages: rows.map(({ ipHash, ...row }) => ({ ...row, topicLabel: topicLabel(row.topic), account: accountFor(row) })),
  };
}

/**
 * Emails our reply to the customer and adds it to the conversation. A plain personal email from EMAIL_FROM, so their
 * "Reply" goes to that mailbox, and lib/inboxSync.js brings it into the conversation. It threads under our previous
 * reply in their mail app and can quote their original message. Nothing is saved if the email can't be sent.
 */
async function reply(admin, message, body) {
  const subject = String(body.subject ?? "").replace(/\s+/g, " ").trim().slice(0, 150);
  const text = String(body.body ?? "").replace(/\r\n/g, "\n").trim();
  if (!subject) throw new AdminError("Add a subject.");
  if (text.length < 2) throw new AdminError("Write your reply first.");
  if (text.length > 10_000) throw new AdminError("Keep your reply under 10,000 characters.");

  const previous = await prisma.contactReply.findFirst({
    where: { contactMessageId: message.id, fromAdmin: true, emailMessageId: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { emailMessageId: true },
  });
  const emailMessageId = newEmailMessageId(senderAddress());
  const sent = await sendContactReplyEmail({
    to: message.email,
    subject,
    body: text,
    original: body.quote === false ? null : message.message,
    originalDate: dateText(message.createdAt),
    originalName: message.name,
    messageId: emailMessageId,
    inReplyTo: previous?.emailMessageId || undefined,
  });
  // Without email settings (a local copy) the email is only printed to the log: the reply is still kept
  if (!sent && emailConfigured()) throw new AdminError("The email couldn't be sent, so nothing was saved. Please try again.", 502);

  const now = new Date();
  await prisma.$transaction([
    prisma.contactReply.create({
      data: { contactMessageId: message.id, fromAdmin: true, authorEmail: admin.email, subject, body: text, emailMessageId: sent ? emailMessageId : null },
    }),
    prisma.contactMessage.update({
      where: { id: message.id },
      data: { lastActivityAt: now, ...(body.markHandled === false ? {} : { handledAt: now, handledBy: admin.email }) },
    }),
  ]);
  await logAdminAction(admin, {
    action: "message.reply",
    targetType: "message",
    targetId: message.id,
    targetLabel: `${message.name} <${message.email}>`,
    details: { subject, length: text.length },
  });
  return { message: sent ? `Reply sent to ${message.email}.` : "Reply saved. Email isn't set up here, so it was printed to the server log instead." };
}

/** POST /api/admin/messages/[id] { action: "reply" | "handle" | "reopen" | "delete", ... } */
export async function runMessageAction(admin, id, body = {}) {
  const { action } = body;
  const message = await prisma.contactMessage.findUnique({ where: { id: String(id || "") } });
  if (!message) throw new AdminError("This message doesn't exist any more.", 404);
  const log = (name) => logAdminAction(admin, { action: name, targetType: "message", targetId: message.id, targetLabel: `${message.name} <${message.email}>`, details: { topic: message.topic } });

  if (action === "reply") return reply(admin, message, body);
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

/** POST /api/admin/messages { action: "check-inbox" }: reads customers' new emailed answers now */
export async function checkInbox() {
  let result;
  try {
    result = await syncInbox();
  } catch (error) {
    throw new AdminError(error.message, 502);
  }
  if (!result.configured) throw new AdminError("The mailbox isn't set up yet: add IMAP_HOST, IMAP_USER and IMAP_PASS to the server's settings.");
  const { checked, attached } = result;
  if (attached) return { message: `${attached} new ${attached === 1 ? "answer" : "answers"} added to conversations.` };
  if (checked) return { message: `Checked ${checked} new ${checked === 1 ? "email" : "emails"}: none answer our replies.` };
  return { message: "No new emails." };
}
