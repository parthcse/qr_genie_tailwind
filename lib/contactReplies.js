// Helpers for the conversation after a contact message (ContactMessage + ContactReply). Server only.
// Our replies are emailed from the admin area (lib/admin/messages.js); customers' answers come back by email and are
// read from the mailbox by lib/inboxSync.js.
import crypto from "crypto";
import { SUPPORT_EMAIL } from "@/lib/site";

/** Where contact messages are emailed: CONTACT_NOTIFY_EMAIL (comma-separated for several), else the support inbox */
export const contactInbox = () => (process.env.CONTACT_NOTIFY_EMAIL || "").trim().replace(/^["']|["']$/g, "") || SUPPORT_EMAIL;

/** A Message-ID for an email we send, on the sending domain, so the customer's answer to it can be matched */
export function newEmailMessageId(from = process.env.EMAIL_FROM || "") {
  const domain = /@([A-Za-z0-9.-]+)/.exec(from)?.[1] || "qr-genie.co";
  return `<reply-${crypto.randomUUID()}@${domain}>`;
}
