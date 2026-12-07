// Conversations after a contact message (ContactMessage + ContactReply). Server only.
// Our replies are emailed from the admin area (lib/admin/messages.js); each email carries a "Reply online" link to
// /contact/reply/<token>, where the customer can answer without an account. The token is the message's id plus an
// HMAC of it made with the server secret, so it can't be guessed or altered and nothing needs storing; it shows that
// one conversation only.
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { SITE_URL, SUPPORT_EMAIL } from "@/lib/site";

/** Where contact messages and customers' answers are emailed: CONTACT_NOTIFY_EMAIL (comma-separated for several), else the support inbox */
export const contactInbox = () => (process.env.CONTACT_NOTIFY_EMAIL || "").trim().replace(/^["']|["']$/g, "") || SUPPORT_EMAIL;

const sign = (id) => crypto.createHmac("sha256", process.env.JWT_SECRET || "").update(`contact-reply:${id}`).digest("base64url").slice(0, 32);

export const replyToken = (messageId) => `${messageId}.${sign(messageId)}`;
export const replyUrl = (messageId) => `${SITE_URL}/contact/reply/${replyToken(messageId)}`;

/** The ContactMessage id a reply token is for, or null if the token isn't one of ours */
export function messageIdFromToken(token) {
  const match = /^([a-z0-9]{10,40})\.([A-Za-z0-9_-]{32})$/i.exec(String(token || ""));
  if (!match) return null;
  const expected = Buffer.from(sign(match[1]));
  const given = Buffer.from(match[2]);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given) ? match[1] : null;
}

/** What the customer's conversation page shows: their message and every reply, oldest first; null for a bad token */
export async function conversationForToken(token) {
  const id = messageIdFromToken(token);
  if (!id) return null;
  return prisma.contactMessage.findUnique({
    where: { id },
    select: {
      id: true, name: true, email: true, topic: true, message: true, createdAt: true,
      replies: { orderBy: { createdAt: "asc" }, select: { id: true, fromAdmin: true, body: true, createdAt: true } },
    },
  });
}

/** A Message-ID for an email we send, on the sending domain, so replies to it can be threaded */
export function newEmailMessageId(from = process.env.EMAIL_FROM || "") {
  const domain = /@([A-Za-z0-9.-]+)/.exec(from)?.[1] || "qr-genie.co";
  return `<reply-${crypto.randomUUID()}@${domain}>`;
}
