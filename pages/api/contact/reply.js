import prisma from "@/lib/prisma";
import { getClientIp } from "@/lib/clientIp";
import { isRateLimited } from "@/lib/rateLimit";
import { verifyTurnstile } from "@/lib/turnstile";
import { sendCustomerReplyNotification } from "@/lib/email";
import { contactInbox, messageIdFromToken } from "@/lib/contactReplies";
import { CONTACT_TOPICS, SUPPORT_EMAIL } from "@/lib/site";

const TEN_MINUTES = 10 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

/**
 * POST /api/contact/reply { token, message, turnstileToken, website }: the customer's answer from the "Reply online"
 * page (pages/contact/reply/[token].js). It joins the conversation, moves it back to the open messages, and the
 * contact inbox is told. The token (lib/contactReplies.js) is the only key: no account needed. Same protection as the
 * contact form: a hidden honeypot field, Turnstile, and rate limits per visitor and per conversation.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { token, message, turnstileToken, website } = req.body || {};

  // Hidden "website" field: people never see it, bots fill it in. Pretend it worked.
  if (website) return res.status(200).json({ success: true });

  const ip = getClientIp(req);
  if (isRateLimited(`contact-reply-ip:${ip}`, TEN_MINUTES, 10)) {
    return res.status(429).json({ error: `Too many replies. Please try again later or email ${SUPPORT_EMAIL}.` });
  }
  const id = messageIdFromToken(token);
  const conversation = id ? await prisma.contactMessage.findUnique({ where: { id }, select: { id: true, name: true, email: true, topic: true } }) : null;
  if (!conversation) return res.status(404).json({ error: "This conversation isn't available any more. Please use the contact form instead." });

  const text = typeof message === "string" ? message.replace(/\r\n/g, "\n").trim() : "";
  if (text.length < 2) return res.status(400).json({ error: "Write your reply first.", field: "message" });
  if (text.length > 5000) return res.status(400).json({ error: "Keep your reply under 5,000 characters.", field: "message" });

  const human = await verifyTurnstile(turnstileToken, ip);
  if (!human.ok) return res.status(400).json({ error: "Please complete the security check, then send your reply again.", turnstile: true });
  if (isRateLimited(`contact-reply:${id}`, DAY, 20)) {
    return res.status(429).json({ error: `This conversation has had a lot of replies today. Please email ${SUPPORT_EMAIL} instead.` });
  }

  try {
    const now = new Date();
    const [saved] = await prisma.$transaction([
      prisma.contactReply.create({
        data: { contactMessageId: id, fromAdmin: false, authorEmail: conversation.email, body: text },
        select: { id: true, body: true, createdAt: true },
      }),
      // A new answer from the customer needs looking at again
      prisma.contactMessage.update({ where: { id }, data: { lastActivityAt: now, handledAt: null, handledBy: null } }),
    ]);
    await sendCustomerReplyNotification({
      to: contactInbox(),
      name: conversation.name,
      email: conversation.email,
      topicLabel: CONTACT_TOPICS.find((t) => t.value === conversation.topic)?.label || conversation.topic,
      reply: text,
      messageId: id,
    });
    return res.status(200).json({ success: true, reply: { ...saved, fromAdmin: false } });
  } catch (error) {
    console.error("Contact reply failed:", error);
    return res.status(500).json({ error: `We couldn't send your reply. Please email us at ${SUPPORT_EMAIL}.` });
  }
}
