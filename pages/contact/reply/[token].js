import { useState } from "react";
import { FaCheckCircle, FaPaperPlane } from "react-icons/fa";
import PublicLayout from "@/components/layout/PublicLayout";
import SeoMeta from "@/components/layout/SeoMeta";
import Turnstile from "@/components/auth/Turnstile";
import { conversationForToken } from "@/lib/contactReplies";
import { CONTACT_TOPICS, SUPPORT_EMAIL } from "@/lib/site";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
const dateText = (value) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/**
 * "Reply online": the link in our emailed replies to a contact message (lib/contactReplies.js). Shows that one
 * conversation and lets the customer answer without an account; the answer appears in the admin area's Messages.
 * Private by its token: not indexed, not in the sitemap, kept away from Tag Manager (public/gtm-init.js).
 */
export async function getServerSideProps({ params, res }) {
  const conversation = await conversationForToken(params.token);
  if (!conversation) return { notFound: true };
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return {
    props: {
      token: params.token,
      conversation: {
        firstName: conversation.name.split(" ")[0],
        topic: CONTACT_TOPICS.find((t) => t.value === conversation.topic)?.label || conversation.topic,
        message: conversation.message,
        createdAt: conversation.createdAt.toISOString(),
        replies: conversation.replies.map((r) => ({ id: r.id, fromAdmin: r.fromAdmin, body: r.body, createdAt: r.createdAt.toISOString() })),
      },
    },
  };
}

function Bubble({ ours, label, date, children }) {
  return (
    <div className={`flex ${ours ? "justify-start" : "justify-end"}`}>
      <div className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[80%] ${ours ? "rounded-tl-md bg-white ring-1 ring-indigo-100" : "rounded-tr-md bg-indigo-50 ring-1 ring-indigo-100"}`}>
        <p className="text-xs font-medium text-gray-500">
          {label} · {dateText(date)}
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-gray-800">{children}</p>
      </div>
    </div>
  );
}

export default function ContactReplyPage({ token, conversation }) {
  const [replies, setReplies] = useState(conversation.replies);
  const [text, setText] = useState("");
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (text.trim().length < 2) {
      setError("Write your reply first.");
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError("Please complete the security check above the Send button.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/contact/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, message: text, turnstileToken, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `We couldn't send your reply. Please email us at ${SUPPORT_EMAIL}.`);
        if (TURNSTILE_SITE_KEY) setTurnstileReset((n) => n + 1);
        return;
      }
      if (data.reply) setReplies((list) => [...list, data.reply]);
      setText("");
      setSent(true);
      if (TURNSTILE_SITE_KEY) setTurnstileReset((n) => n + 1);
    } catch {
      setError(`We couldn't reach the server. Please try again, or email us at ${SUPPORT_EMAIL}.`);
    } finally {
      setSending(false);
    }
  };

  return (
    <PublicLayout>
      <SeoMeta title="Your conversation | QR-Genie" description="Your conversation with the QR-Genie team." path="/contact" noindex />
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-0">
        <div className="rounded-2xl border border-indigo-100 bg-white/90 p-5 shadow-xl sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Your conversation with QR-Genie</h1>
          <p className="mt-1 text-sm text-gray-600">
            {conversation.topic}, started {dateText(conversation.createdAt)}
          </p>

          <div className="mt-6 space-y-3 rounded-2xl bg-slate-50/80 p-3 sm:p-4" aria-label="Messages">
            <Bubble ours={false} label="You" date={conversation.createdAt}>{conversation.message}</Bubble>
            {replies.map((reply) => (
              <Bubble key={reply.id} ours={reply.fromAdmin} label={reply.fromAdmin ? "QR-Genie team" : "You"} date={reply.createdAt}>
                {reply.body}
              </Bubble>
            ))}
          </div>

          {sent && (
            <p className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
              <FaCheckCircle className="h-4 w-4 flex-none" aria-hidden="true" />
              Thanks, {conversation.firstName}. Your reply has reached us, and we&apos;ll answer by email.
            </p>
          )}

          <form onSubmit={submit} noValidate className="mt-6">
            <label htmlFor="reply-message" className="block text-sm font-medium text-gray-800">
              {sent ? "Anything else?" : "Your reply"}
            </label>
            <textarea
              id="reply-message"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError("");
              }}
              rows={5}
              maxLength={5000}
              className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-100 sm:text-sm"
              placeholder="Write your reply…"
            />
            {/* Hidden from people; bots that fill it in are ignored */}
            <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
              <label htmlFor="reply-website">Website</label>
              <input id="reply-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
            </div>
            {TURNSTILE_SITE_KEY && (
              <div className="mt-4">
                <Turnstile siteKey={TURNSTILE_SITE_KEY} action="contact_reply" onToken={setTurnstileToken} resetKey={turnstileReset} />
              </div>
            )}
            {error && (
              <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={sending}
              className="btn-shine mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-6 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-700 hover:to-purple-700 disabled:opacity-70"
            >
              <FaPaperPlane className="h-3.5 w-3.5" aria-hidden="true" />
              {sending ? "Sending…" : "Send reply"}
            </button>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
}
