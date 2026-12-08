// Customers' emailed answers into the admin area's conversations. Server only.
// Our replies (lib/admin/messages.js) are sent from EMAIL_FROM, so when a customer presses Reply their answer lands in
// that mailbox. This reads the mailbox over IMAP (IMAP_HOST, IMAP_USER, IMAP_PASS), read-only, so the mailbox stays
// exactly as it is for whoever uses it; nothing is marked as read, moved or deleted. An email joins a conversation
// only when it answers one of our replies (its In-Reply-To or References names that reply's Message-ID) and comes
// from the address the conversation is with; everything else is left alone. It reopens the message, like a new
// contact message would. Runs every 2 minutes on a production server (instrumentation.js), and from "Check now".
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import prisma from "@/lib/prisma";
import { stripQuotedReply } from "@/lib/replyText";

const MINUTE = 60 * 1000;
const FIRST_LOOK_BACK_DAYS = 3; // the first check (or after the mailbox was rebuilt) reads the last few days only

const env = (name) => String(process.env[name] || "").trim().replace(/^["']|["']$/g, "");
const settings = () => ({
  host: env("IMAP_HOST"),
  port: Number(env("IMAP_PORT") || 993),
  user: env("IMAP_USER"),
  pass: env("IMAP_PASS"),
  mailbox: env("IMAP_MAILBOX") || "INBOX",
});

export const inboxConfigured = () => {
  const s = settings();
  return !!(s.host && s.user && s.pass);
};

/** The mailbox being read (its address) and how the last check went, for the admin area */
export async function inboxStatus() {
  if (!inboxConfigured()) return { configured: false };
  const s = settings();
  const state = await prisma.mailboxState.findUnique({ where: { id: s.mailbox } });
  return { configured: true, address: s.user, checkedAt: state?.checkedAt || null, lastError: state?.lastError || null };
}

const ids = (value) => (Array.isArray(value) ? value : value ? String(value).split(/\s+/) : []).map((id) => id.trim()).filter(Boolean);

/**
 * Adds one parsed email to its conversation, if it answers one of our replies and comes from that customer.
 * Returns { attached: true, messageId } or { attached: false, reason }.
 */
export async function attachInboundEmail(parsed) {
  const from = parsed.from?.value?.[0]?.address?.toLowerCase();
  if (!from) return { attached: false, reason: "no sender" };
  const refs = [...ids(parsed.inReplyTo), ...ids(parsed.references)];
  if (!refs.length) return { attached: false, reason: "not a reply" };

  const ours = await prisma.contactReply.findFirst({
    where: { fromAdmin: true, emailMessageId: { in: refs } },
    orderBy: { createdAt: "desc" },
    select: { contactMessage: { select: { id: true, email: true, lastActivityAt: true } } },
  });
  if (!ours) return { attached: false, reason: "not an answer to our replies" };
  const conversation = ours.contactMessage;
  if (conversation.email.toLowerCase() !== from) return { attached: false, reason: "from someone else" };

  const emailMessageId = parsed.messageId ? String(parsed.messageId).trim() : null;
  if (emailMessageId && (await prisma.contactReply.findFirst({ where: { emailMessageId }, select: { id: true } }))) {
    return { attached: false, reason: "already in the conversation" };
  }

  const body = stripQuotedReply(parsed.text || "").slice(0, 10_000) || "(The email had no text.)";
  const now = new Date();
  const sentAt = parsed.date instanceof Date && !Number.isNaN(parsed.date.getTime()) && parsed.date < now ? parsed.date : now;
  await prisma.$transaction([
    prisma.contactReply.create({ data: { contactMessageId: conversation.id, fromAdmin: false, authorEmail: from, body, emailMessageId, createdAt: sentAt } }),
    // Their answer needs looking at again
    prisma.contactMessage.update({
      where: { id: conversation.id },
      data: { handledAt: null, handledBy: null, ...(sentAt > conversation.lastActivityAt ? { lastActivityAt: sentAt } : {}) },
    }),
  ]);
  return { attached: true, messageId: conversation.id };
}

let running = null;

/** Reads the mailbox's new emails once. Returns { checked, attached }; throws if the mailbox can't be read. */
export function syncInbox() {
  // Only one check at a time: "Check now" during a scheduled check waits for that one
  if (!running) running = readInbox().finally(() => (running = null));
  return running;
}

async function readInbox() {
  if (!inboxConfigured()) return { checked: 0, attached: 0, configured: false };
  const s = settings();
  const client = new ImapFlow({ host: s.host, port: s.port, secure: s.port === 993, auth: { user: s.user, pass: s.pass }, logger: false, socketTimeout: 60_000 });
  const state = await prisma.mailboxState.findUnique({ where: { id: s.mailbox } });
  let checked = 0;
  let attached = 0;
  try {
    await client.connect();
    const box = await client.mailboxOpen(s.mailbox, { readOnly: true });
    const validity = String(box.uidValidity);
    const fresh = !state || state.uidValidity !== validity;
    let lastUid = fresh ? 0 : state.lastUid;

    // The first time, only the last few days; afterwards, everything after the last email looked at
    const range = fresh ? await client.search({ since: new Date(Date.now() - FIRST_LOOK_BACK_DAYS * 24 * 60 * MINUTE) }, { uid: true }) : `${lastUid + 1}:*`;
    const known = lastUid;
    if (!Array.isArray(range) || range.length) {
      for await (const message of client.fetch(range, { uid: true, source: true }, { uid: true })) {
        if (message.uid <= known) continue; // "n:*" always includes the newest email, even if it was seen
        lastUid = Math.max(lastUid, message.uid);
        checked += 1;
        try {
          const result = await attachInboundEmail(await simpleParser(message.source));
          if (result.attached) attached += 1;
        } catch (error) {
          console.error(`Inbox: email ${message.uid} couldn't be read:`, error.message);
        }
      }
    }
    // Everything up to the newest email has been looked at
    if (fresh) lastUid = Math.max(lastUid, Number(box.uidNext) - 1);
    await prisma.mailboxState.upsert({
      where: { id: s.mailbox },
      create: { id: s.mailbox, uidValidity: validity, lastUid, checkedAt: new Date(), lastError: null },
      update: { uidValidity: validity, lastUid, checkedAt: new Date(), lastError: null },
    });
    return { checked, attached, configured: true };
  } catch (error) {
    // Kept for the admin area; the message never includes the password
    const reason = String(error.responseText || error.message || error).slice(0, 300);
    await prisma.mailboxState
      .upsert({ where: { id: s.mailbox }, create: { id: s.mailbox, checkedAt: new Date(), lastError: reason }, update: { checkedAt: new Date(), lastError: reason } })
      .catch(() => {});
    throw new Error(`The inbox couldn't be read: ${reason}`);
  } finally {
    await client.logout().catch(() => client.close());
  }
}

let started = false;

/** Checks the mailbox 30 seconds after the server starts, then every 2 minutes */
export function startInboxSync() {
  if (started || !inboxConfigured()) return;
  started = true;
  const run = () =>
    syncInbox()
      .then(({ attached }) => attached && console.log(`Inbox: ${attached} customer ${attached === 1 ? "answer" : "answers"} added to conversations`))
      .catch((error) => console.error(error.message));
  setTimeout(run, 30 * 1000).unref?.();
  setInterval(run, 2 * MINUTE).unref?.();
}
