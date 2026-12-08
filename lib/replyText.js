// The new part of an emailed answer: mail apps add our earlier message below it ("On 7 Dec 2026, QR-Genie wrote:",
// "-----Original Message-----", "From: … Sent: …", lines starting with ">"). Used by lib/inboxSync.js. No imports, so
// it can be tested on its own.

// Where the quoted history starts in the common mail apps (and a few languages)
const QUOTE_STARTS = [
  /\n[ \t]*On\b[^\n]{1,300}(?:\n[^\n]{0,300})?\bwrote:[ \t]*\n/i, // Gmail, Apple Mail, Thunderbird; Gmail sometimes wraps it
  /\n[ \t]*-{2,}[ \t]*Original Message[ \t]*-{2,}/i, // Outlook
  /\n[ \t]*_{8,}[ \t]*\n[ \t]*From:/i, // Outlook on the web
  /\n[ \t]*From:[^\n]+\n[ \t]*(?:Sent|Date):[^\n]+\n/i, // Outlook desktop headers
  /\n[ \t]*-{2,}[ \t]*Forwarded message[ \t]*-{2,}/i,
  /\n[ \t]*(?:Le|El|Am|Il|Em|Op)\b[^\n]{1,300}(?:a écrit|escribió|schrieb|ha scritto|escreveu|schreef)[^\n]{0,20}:[ \t]*\n/i,
  /\n[ \t]*Sent from my [^\n]{1,40}\n[ \t]*\n?[ \t]*On\b/i,
];

/** The answer without the quoted history. Falls back to dropping ">" lines when the whole text looks quoted. */
export function stripQuotedReply(text) {
  const all = `\n${String(text || "").replace(/\r\n?/g, "\n")}\n`;
  let cut = all.length;
  for (const pattern of QUOTE_STARTS) {
    const match = pattern.exec(all);
    if (match && match.index < cut) cut = match.index;
  }
  const keep = (part) =>
    part
      .split("\n")
      .filter((line) => !/^[ \t]*>/.test(line))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  return keep(all.slice(0, cut)) || keep(all);
}
