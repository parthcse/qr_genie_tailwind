import nodemailer from 'nodemailer';
import { releasedTypeCount } from '@/lib/qr/qrTypes';

/**
 * Outgoing email over SMTP (AWS SES in production).
 * Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and EMAIL_FROM. Without them, emails are printed to the
 * server log instead, so password resets and contact messages still work in development.
 */

const env = (name) => (process.env[name] || '').trim().replace(/^["']|["']$/g, '');

let transporter;

function getTransporter() {
  if (transporter !== undefined) return transporter;
  const host = env('SMTP_HOST');
  const user = env('SMTP_USER');
  const pass = env('SMTP_PASS');
  if (!host || !user || !pass) {
    transporter = null;
    return transporter;
  }
  const port = Number(env('SMTP_PORT') || 587);
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // 465 = TLS from the start; 587 = STARTTLS, required below
    requireTLS: port !== 465,
    auth: { user, pass },
  });
  return transporter;
}

const fromAddress = () => env('EMAIL_FROM') || 'QR-Genie <noreply@qr-genie.co>';

/** False when SMTP isn't set up (emails go to the log), so callers don't report a log-only email as a failure */
export const emailConfigured = () => !!getTransporter();

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Send one email; returns true when the SMTP server accepted it */
async function send(message, label) {
  const smtp = getTransporter();
  if (!smtp) {
    // Production logs never get the body: it can hold password-reset links and sign-in codes
    if (process.env.NODE_ENV === 'production') {
      console.error(`${label} NOT sent: SMTP is not configured (to ${typeof message.to === 'string' ? message.to : 'recipient'}, "${message.subject}")`);
      return false;
    }
    console.log(`\n📧 ===== ${label} (SMTP not configured, not sent) =====`);
    console.log('To:', message.to);
    if (message.replyTo) console.log('Reply-To:', message.replyTo);
    console.log('Subject:', message.subject);
    for (const file of message.attachments || []) console.log(`Attachment: ${file.filename} (${Math.round(file.content.length / 1024)} KB)`);
    console.log(message.text);
    console.log('==================================================\n');
    return false;
  }
  try {
    const info = await smtp.sendMail({ from: fromAddress(), ...message });
    console.log(`${label} sent:`, info.messageId);
    return true;
  } catch (error) {
    console.error(`${label} failed:`, error.message);
    return false;
  }
}

/**
 * Send password reset email
 * @param {string} to - Recipient email address
 * @param {string} resetUrl - Password reset URL with token
 * @param {string} userName - User's name (optional)
 * @returns {Promise<boolean>} - true if the email was sent
 */
export async function sendPasswordResetEmail(to, resetUrl, userName = null) {
  const greeting = userName ? `Hello ${userName},` : 'Hello,';
  const year = new Date().getFullYear();

  return send(
    {
      to,
      subject: 'Reset your password - QR-Genie',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Reset your password</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #334155; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: white; border-radius: 8px; padding: 30px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
            <h1 style="color: #1e293b; margin-top: 0;">Reset your password</h1>
            <p>${escapeHtml(greeting)}</p>
            <p>We received a request to reset the password for your QR-Genie account.</p>
            <p>Click the button below to choose a new password:</p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${escapeHtml(resetUrl)}" style="display: inline-block; background: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 500;">Reset password</a>
            </div>
            <p style="color: #64748b; font-size: 14px;">Or copy and paste this link into your browser:</p>
            <p style="color: #64748b; font-size: 12px; word-break: break-all; background: #f1f5f9; padding: 10px; border-radius: 4px;">${escapeHtml(resetUrl)}</p>
            <p style="color: #64748b; font-size: 14px; margin-top: 30px;">This link expires in 1 hour.</p>
            <p style="color: #64748b; font-size: 14px;">If you didn't ask to reset your password, you can ignore this email.</p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 30px 0;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${year} QR-Genie. All rights reserved.</p>
          </div>
        </body>
        </html>
      `,
      text: [
        'Reset your password - QR-Genie',
        '',
        greeting,
        '',
        'We received a request to reset the password for your QR-Genie account.',
        'Open this link to choose a new password:',
        resetUrl,
        '',
        'This link expires in 1 hour.',
        "If you didn't ask to reset your password, you can ignore this email.",
        '',
        `© ${year} QR-Genie. All rights reserved.`,
      ].join('\n'),
    },
    'Password reset email'
  );
}

const siteUrl = () => (env('NEXT_PUBLIC_APP_URL') || env('NEXT_PUBLIC_BASE_URL') || 'https://qr-genie.co').replace(/\/$/, '');

// Subject lines are plain text: keep user-provided parts on one line
const oneLine = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

/**
 * Branded shell for HTML emails: logo, a white card with a brand-coloured top edge, and a footer.
 * Tables and inline styles only, because email clients ignore stylesheets. `body` must already be escaped.
 */
function emailLayout({ title, preheader, body, footerNote = '' }) {
  const site = siteUrl();
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#334155;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
<tr><td style="padding:0 4px 18px;">
<a href="${site}" style="text-decoration:none;color:#4338ca;font-size:20px;font-weight:700;"><img src="${site}/favicon.png" width="32" height="32" alt="" style="vertical-align:middle;border:0;border-radius:8px;margin-right:8px;">QR-Genie</a>
</td></tr>
<tr><td style="background:#ffffff;border-radius:16px;border-top:4px solid #6d28d9;padding:32px 28px;">
${body}
</td></tr>
<tr><td style="padding:20px 8px 0;text-align:center;font-size:12px;line-height:1.6;color:#475569;">
${footerNote}${footerNote ? '<br>' : ''}&copy; ${year} QR-Genie &middot; <a href="${site}" style="color:#475569;">${escapeHtml(site.replace(/^https?:\/\//, ''))}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

const emailHeading = (text) => `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0f172a;">${escapeHtml(text)}</h1>`;
const emailSubheading = (text) => `<h2 style="margin:28px 0 10px;font-size:15px;color:#0f172a;">${escapeHtml(text)}</h2>`;
const emailParagraph = (html) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">${html}</p>`;
const emailButton = (href, label) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;background:#4f46e5;color:#ffffff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;">${escapeHtml(label)}</a>`;

/** Label / value table; rows with an empty value are left out. Values are escaped here. */
function emailDetails(rows) {
  const shown = rows.filter(([, value]) => value !== null && value !== undefined && value !== '');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;font-size:14px;">${shown
    .map(([label, value], i) => {
      const line = i ? 'border-top:1px solid #e2e8f0;' : '';
      return `<tr><td style="padding:10px 14px;color:#475569;width:40%;vertical-align:top;${line}">${escapeHtml(label)}</td><td style="padding:10px 14px;color:#0f172a;font-weight:600;word-break:break-word;${line}">${escapeHtml(value)}</td></tr>`;
    })
    .join('')}</table>`;
}
const textDetails = (rows) =>
  rows.filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) => `${label}: ${value}`);

/**
 * The 6-digit code that confirms an email address (lib/emailVerification.js).
 * purpose "signup": a new account; "change": a new address entered on the account page.
 */
export async function sendVerificationCodeEmail({ to, name, code, minutes, purpose = 'signup' }) {
  const site = siteUrl();
  const hello = name ? `Hi ${name},` : 'Hi,';
  const isChange = purpose === 'change';
  const subject = `${code} is your QR-Genie verification code`;
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const heading = isChange ? 'Confirm your new email address' : 'Confirm your email address';
  const lead = isChange
    ? 'Enter this code on your QR-Genie account page to start signing in with this address:'
    : 'Enter this code on the QR-Genie page you just came from to finish creating your account:';
  const retryPath = isChange ? '/dashboard/account' : '/auth/verify-email';
  const retryLabel = isChange ? 'account page' : 'verification page';
  const ignore = isChange
    ? "Didn't ask to change your QR-Genie email? You can ignore this email; nothing changes without this code."
    : "Didn't sign up for QR-Genie? Someone may have typed your address by mistake. You can ignore this email.";

  const html = emailLayout({
    title: subject,
    preheader: `Your code is ${spaced}. It expires in ${minutes} minutes.`,
    body: [
      emailHeading(heading),
      emailParagraph(escapeHtml(hello)),
      emailParagraph(lead),
      `<div style="margin:24px 0;text-align:center;"><div style="display:inline-block;padding:16px 28px;border-radius:14px;background:#eef2ff;border:1px solid #c7d2fe;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#312e81;">${escapeHtml(code)}</div></div>`,
      emailParagraph(`<span style="font-size:14px;color:#475569;">The code expires in ${minutes} minutes. If it has expired, ask for a new one on the <a href="${site}${retryPath}" style="color:#4338ca;">${retryLabel}</a>.</span>`),
      emailParagraph(`<span style="font-size:13px;color:#475569;">${escapeHtml(ignore)}</span>`),
    ].join('\n'),
  });

  const text = [
    heading,
    '',
    hello,
    '',
    lead,
    '',
    `    ${code}`,
    '',
    `The code expires in ${minutes} minutes. Need a new one? ${site}${retryPath}`,
    '',
    ignore,
  ].join('\n');

  return send({ to, subject, html, text }, isChange ? 'Email change code' : 'Verification code email');
}

// Colours for a status badge and figures (trial reminders, by how urgent the email is; the monthly summary)
const TRIAL_TONES = {
  calm: { tint: '#eef2ff', ink: '#4338ca', soft: '#f5f7ff', line: '#e0e7ff' },
  urgent: { tint: '#fef3c7', ink: '#b45309', soft: '#fffbeb', line: '#fde68a' },
  paused: { tint: '#ffe4e6', ink: '#be123c', soft: '#fff5f6', line: '#fecdd3' },
};

const emailBadge = (text, tone) =>
  `<span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${tone.tint};color:${tone.ink};font-size:12px;font-weight:700;letter-spacing:0.02em;">${escapeHtml(text)}</span>`;

/** A row of figures (value over label), e.g. codes, scans and the end date; [value, label] pairs */
function emailStats(items, tone) {
  const width = Math.floor(100 / items.length);
  const cells = items
    .map(
      ([value, label], i) =>
        `<td width="${width}%" style="padding:14px 4px;text-align:center;vertical-align:top;${i ? `border-left:1px solid ${tone.line};` : ''}">` +
        `<div style="font-size:19px;line-height:1.2;font-weight:700;color:#0f172a;white-space:nowrap;">${escapeHtml(value)}</div>` +
        `<div style="margin-top:4px;font-size:12px;line-height:1.4;color:#64748b;">${escapeHtml(label)}</div></td>`
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;margin:6px 0 22px;background:${tone.soft};border:1px solid ${tone.line};border-radius:14px;border-collapse:separate;"><tr>${cells}</tr></table>`;
}

/** A short ticked list in a soft panel, with an optional title */
function emailChecklist(title, items) {
  const rows = items
    .map(
      (item) =>
        `<tr><td width="26" style="padding:5px 0;vertical-align:top;"><span style="display:inline-block;width:18px;height:18px;line-height:18px;border-radius:999px;background:#dcfce7;color:#15803d;font-size:11px;font-weight:700;text-align:center;">&#10003;</span></td>` +
        `<td style="padding:5px 0;font-size:14px;line-height:1.5;color:#334155;">${escapeHtml(item)}</td></tr>`
    )
    .join('');
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;border-collapse:separate;"><tr><td style="padding:16px 18px;">` +
    (title ? `<div style="margin:0 0 6px;font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(title)}</div>` : '') +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr></table>`
  );
}

/** The big call to action: a full-width gradient button (solid colour where gradients aren't shown), a line under it */
const emailCta = (href, label, note) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;"><tr><td align="center" style="border-radius:12px;background:#4f46e5;background-image:linear-gradient(135deg,#4f46e5,#7c3aed);">` +
  `<a href="${escapeHtml(href)}" style="display:block;padding:15px 22px;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;border-radius:12px;">${escapeHtml(label)} &rarr;</a></td></tr></table>` +
  (note ? `<p style="margin:0 0 24px;text-align:center;font-size:12px;line-height:1.5;color:#64748b;">${escapeHtml(note)}</p>` : '');

/**
 * Free-trial reminders for people who haven't bought a plan (lib/billing/trialReminders.js):
 * stage "ending" 2 days before the trial ends (daysLeft says how many), "tomorrow" 24 hours before, "ended" as soon as
 * it has ended, "last" 3 days after (the final one we send).
 * Subjects lead with "Subscribe Now", the same words as the button, so it's clear payment is the next step; "ended"
 * and "last" share one subject. codes and scans say what's at stake; endsOn is the trial's end date as text.
 * Each has a status badge, the figures at stake, a short ticked list, the Subscribe Now button and a "just reply" line
 * (the From address is the support mailbox).
 */
export async function sendTrialReminderEmail({ to, name, stage, endsOn, codes, scans, daysLeft = 2 }) {
  const site = siteUrl();
  const hello = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  const codeWords = codes === 1 ? 'Your QR code' : `Your ${codes} QR codes`;
  const codesLower = codeWords.charAt(0).toLowerCase() + codeWords.slice(1);
  const them = codes === 1 ? 'it' : 'them';
  const isAre = codes === 1 ? 'is' : 'are';
  const codesShort = codes === 1 ? 'Your QR code' : 'Your QR codes';
  // The "ended" and "last" emails share this subject
  const afterSubject = codes ? `Subscribe Now to switch your QR ${codes === 1 ? 'code' : 'codes'} back on` : 'Subscribe Now to keep using QR-Genie';
  const when = daysLeft <= 1 ? 'tomorrow' : `in ${daysLeft} days`;
  const types = releasedTypeCount();
  const features = ['Unlimited dynamic QR codes', `All ${types} QR code types`, 'Scan analytics for your dynamic codes', 'Edit dynamic codes even after printing'];
  const comeBack = [
    'Every code, design and scan count is saved',
    "The same links, so anything you've printed works again",
    'Back on straight away when you subscribe',
  ];
  const before = (endLabel) => [
    [String(codes), codes === 1 ? 'QR code' : 'QR codes'],
    [scans.toLocaleString('en-IN'), scans === 1 ? 'scan so far' : 'scans so far'],
    [endsOn.replace(/^(\d+) (\w{3})\w* \d{4}$/, '$1 $2'), endLabel], // "11 Dec": fits a third of a phone screen
  ];

  const copy = {
    ending: {
      subject: `Subscribe Now: your QR-Genie free trial ends ${when}`,
      tone: TRIAL_TONES.calm,
      badge: daysLeft <= 1 ? 'Ends tomorrow' : `${daysLeft} days left`,
      heading: `Your free trial ends ${when}`,
      lines: codes
        ? [
            `Your free trial ends on ${endsOn}. Subscribe before then and ${codesLower} keep working without a break.`,
            `If the trial ends without a plan, ${them === 'it' ? 'it pauses' : 'they pause'}: anyone who scans ${them} sees a paused page instead of your content.`,
          ]
        : [`Your free trial ends on ${endsOn}. Subscribe before then to keep creating QR codes.`],
      stats: codes ? before('trial ends') : null,
      listTitle: 'Every plan includes',
      list: features,
    },
    tomorrow: {
      subject: 'Subscribe Now: your QR-Genie free trial ends tomorrow',
      tone: TRIAL_TONES.urgent,
      badge: 'Ends tomorrow',
      heading: 'Your free trial ends tomorrow',
      lines: codes
        ? [
            `Just a day to go: your free trial ends on ${endsOn}. After that ${codesLower} will pause, and anyone who scans ${them} will see a paused page.`,
            "Subscribe Now and nothing stops: the same links keep working, so anything you've printed is safe.",
          ]
        : [`Just a day to go: your free trial ends on ${endsOn}. After that you won't be able to create QR codes until you subscribe.`],
      stats: codes ? before('trial ends') : null,
      listTitle: 'Every plan includes',
      list: features,
    },
    ended: {
      subject: afterSubject,
      tone: TRIAL_TONES.paused,
      badge: codes ? 'QR codes paused' : 'Trial ended',
      heading: codes ? `${codesShort} ${isAre} paused` : 'Your free trial has ended',
      lines: codes
        ? [`Your free trial ended on ${endsOn}, so ${codesLower} ${isAre} paused: people who scan ${them} now see a paused page instead of your content.`]
        : [`Your free trial ended on ${endsOn}. Subscribe Now to start creating dynamic QR codes you can edit after printing.`],
      stats: codes ? before('trial ended') : null,
      listTitle: codes ? 'Nothing is lost' : 'Every plan includes',
      list: codes ? comeBack : features,
    },
    last: {
      subject: afterSubject,
      tone: TRIAL_TONES.paused,
      badge: codes ? 'Still paused' : 'Trial ended',
      heading: codes ? `${codesShort} ${isAre} still paused` : 'Your account is ready when you are',
      lines: codes
        ? [
            `It's been 3 days since your free trial ended, and ${codesLower} ${isAre} still paused. Every scan in that time has shown a paused page.`,
            'Everything is still saved and ready to switch back on.',
          ]
        : [`It's been 3 days since your free trial ended. Your account is still here: whenever you need dynamic QR codes, Subscribe Now and start creating.`],
      stats: codes ? before('trial ended') : null,
      listTitle: codes ? 'Nothing is lost' : 'Every plan includes',
      list: codes ? comeBack : features,
    },
  }[stage];
  if (!copy) throw new Error(`Unknown trial reminder stage: ${stage}`);
  const link = `${site}/dashboard/billing`;
  const button = 'Subscribe Now';
  const trust = 'Secure payment by Razorpay · Cancel anytime from your billing page';
  const help = "Questions about plans? Just reply to this email and we'll help.";

  const html = emailLayout({
    title: copy.subject,
    preheader: copy.lines[0],
    body: [
      `<div style="margin:0 0 14px;">${emailBadge(copy.badge, copy.tone)}</div>`,
      `<h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;color:#0f172a;">${escapeHtml(copy.heading)}</h1>`,
      emailParagraph(escapeHtml(hello)),
      ...copy.lines.map((line) => emailParagraph(escapeHtml(line))),
      copy.stats ? emailStats(copy.stats, copy.tone) : '<div style="height:8px;"></div>',
      emailChecklist(copy.listTitle, copy.list),
      emailCta(link, button, trust),
      `<div style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:13px;line-height:1.6;color:#475569;">` +
        `${escapeHtml(help)}<br>See every plan and price: <a href="${site}/pricing" style="color:#4338ca;font-weight:600;">${site.replace(/^https?:\/\//, '')}/pricing</a></div>`,
    ].join('\n'),
  });
  const text = [
    copy.heading,
    '',
    hello,
    '',
    ...copy.lines.flatMap((line) => [line, '']),
    ...(copy.stats ? [copy.stats.map(([value, label]) => `${value} ${label}`).join(' · '), ''] : []),
    `${copy.listTitle}:`,
    ...copy.list.map((item) => `- ${item}`),
    '',
    `${button}: ${link}`,
    trust,
    '',
    help,
    `Plans and prices: ${site}/pricing`,
  ].join('\n');

  return send({ to, subject: copy.subject, html, text }, `Trial reminder (${stage})`);
}

/**
 * Sent when an admin gives someone a new free trial (lib/admin/users.js reactivateTrial): how long, until when, and
 * that their codes work again. codes: how many are on now; endsOn: the new end date as text.
 */
export async function sendTrialReactivatedEmail({ to, name, days, endsOn, codes }) {
  const site = siteUrl();
  const hello = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  const subject = 'Your QR-Genie free trial is active again';
  const lines = [
    `Good news: we've given you ${days} more ${days === 1 ? 'day' : 'days'} of QR-Genie for free, until ${endsOn}.`,
    codes
      ? `${codes === 1 ? 'Your QR code is' : `Your ${codes} QR codes are`} working again: anyone who scans ${codes === 1 ? 'it' : 'them'} sees your content as before.`
      : 'You can create and edit your QR codes again from your dashboard.',
  ];
  const keepGoing = `To keep everything working after ${endsOn}, Subscribe Now at any time.`;

  const html = emailLayout({
    title: subject,
    preheader: lines[0],
    body: [
      emailHeading('Your free trial is active again'),
      emailParagraph(escapeHtml(hello)),
      ...lines.map((line) => emailParagraph(escapeHtml(line))),
      `<div style="margin:24px 0 8px;">${emailButton(`${site}/dashboard`, 'Open my dashboard')}</div>`,
      emailParagraph(
        `<span style="font-size:14px;color:#475569;">To keep everything working after ${escapeHtml(endsOn)}, <a href="${site}/dashboard/billing" style="color:#4338ca;font-weight:600;">Subscribe Now</a> at any time.</span>`
      ),
    ].join('\n'),
  });
  const text = ['Your free trial is active again', '', hello, '', ...lines.flatMap((line) => [line, '']), `Open my dashboard: ${site}/dashboard`, '', `${keepGoing} ${site}/dashboard/billing`].join('\n');

  return send({ to, subject, html, text }, 'Trial reactivated email');
}

/**
 * The 6-digit code that unlocks the admin area (lib/admin/unlock.js). It never contains the admin area's address, so
 * a forwarded or leaked copy doesn't reveal it.
 */
export async function sendAdminCodeEmail({ to, name, code, minutes }) {
  const hello = name ? `Hi ${name},` : 'Hi,';
  const subject = `${code} unlocks the QR-Genie admin area`;
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const lead = 'Someone signed in to your admin account asked to open the QR-Genie admin area. Enter this code there to unlock it:';
  const warning =
    "Didn't ask for this? Someone may know your password. Change it from your account page straight away; that also signs out every other browser.";

  const html = emailLayout({
    title: subject,
    preheader: `Your admin code is ${spaced}. It expires in ${minutes} minutes.`,
    body: [
      emailHeading('Unlock the admin area'),
      emailParagraph(escapeHtml(hello)),
      emailParagraph(lead),
      `<div style="margin:24px 0;text-align:center;"><div style="display:inline-block;padding:16px 28px;border-radius:14px;background:#eef2ff;border:1px solid #c7d2fe;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#312e81;">${escapeHtml(code)}</div></div>`,
      emailParagraph(`<span style="font-size:14px;color:#475569;">The code expires in ${minutes} minutes and works once.</span>`),
      emailParagraph(`<span style="font-size:13px;color:#475569;">${escapeHtml(warning)}</span>`),
    ].join('\n'),
  });

  const text = [
    'Unlock the admin area',
    '',
    hello,
    '',
    lead,
    '',
    `    ${code}`,
    '',
    `The code expires in ${minutes} minutes and works once.`,
    '',
    warning,
  ].join('\n');

  return send({ to, subject, html, text }, 'Admin unlock code');
}

/** Sent to the old address after the sign-in email was changed, so an unexpected change gets noticed */
export async function sendEmailChangedNotice({ to, name, newEmail }) {
  const site = siteUrl();
  const hello = name ? `Hi ${name},` : 'Hi,';
  const subject = 'Your QR-Genie sign-in email was changed';
  const contact = `${site}/contact?topic=privacy`;

  const html = emailLayout({
    title: subject,
    preheader: `From now on you sign in with ${newEmail}.`,
    body: [
      emailHeading('Your sign-in email was changed'),
      emailParagraph(escapeHtml(hello)),
      emailParagraph(
        `The email address for your QR-Genie account was changed to <strong style="color:#0f172a;">${escapeHtml(newEmail)}</strong>. From now on, sign in with that address. This address will no longer receive account emails.`
      ),
      emailParagraph(
        `If you made this change, there's nothing else to do. <strong style="color:#0f172a;">If you didn't</strong>, <a href="${contact}" style="color:#4338ca;">contact us</a> straight away.`
      ),
    ].join('\n'),
  });

  const text = [
    'Your sign-in email was changed',
    '',
    hello,
    '',
    `The email address for your QR-Genie account was changed to ${newEmail}. From now on, sign in with that address.`,
    'This address will no longer receive account emails.',
    '',
    `If you made this change, there's nothing else to do. If you didn't, contact us straight away: ${contact}`,
  ].join('\n');

  return send({ to, subject, html, text }, 'Email changed notice');
}

/**
 * Plan email to the customer. kind "new": a paid plan (3, 6 or 12 months) has just been bought; kind "renewal": the
 * payment for a later period went through. details: { planName, price, amountPaid, method, paidOn, startsOn,
 * renewsOn, paymentId, subscriptionId, reactivatedCount, features } (all display strings, any may be missing).
 * startsOn is set when the paid months begin after the customer's free days.
 */
export async function sendPlanEmailToCustomer({ to, name, kind, details, supportEmail }) {
  const site = siteUrl();
  const hello = name ? `Hi ${name},` : 'Hi,';
  const isNew = kind !== 'renewal';
  const plan = details.planName || 'plan';
  const subject = isNew ? `Your QR-Genie ${plan} is active` : 'Payment received: your QR-Genie plan is renewed';
  const heading = isNew ? `Your ${plan} is active` : 'Your plan has been renewed';
  const lead = isNew
    ? `Thank you for subscribing to QR-Genie. Your payment went through and your ${plan} is now active.${
        details.startsOn ? ` Your free days continue, and your paid months start on ${details.startsOn}.` : ''
      }`
    : `We've received your payment${details.amountPaid ? ` of ${details.amountPaid}` : ''}. Your ${plan} carries on without interruption.`;
  const reactivated =
    isNew && details.reactivatedCount > 0
      ? `We've also switched back on ${details.reactivatedCount} QR code${details.reactivatedCount === 1 ? '' : 's'} that ${details.reactivatedCount === 1 ? 'was' : 'were'} paused when your previous plan ended.`
      : '';
  const rows = [
    ['Plan', details.planName],
    ['Price', details.price],
    ['Amount paid', details.amountPaid],
    ['Paid with', details.method],
    ['Paid on', details.paidOn],
    ['Plan starts', isNew ? details.startsOn : null],
    ['Next renewal', details.renewsOn],
    ['Payment ID', details.paymentId],
    ['Subscription ID', isNew ? details.subscriptionId : null],
  ];
  const features = isNew && details.features?.length ? details.features : [];
  const renewalNote = details.renewsOn
    ? `Your plan renews automatically on ${details.renewsOn}.`
    : 'Your plan renews automatically each billing period.';

  const html = emailLayout({
    title: subject,
    preheader: isNew ? 'Thanks for subscribing. Here are your plan details.' : `Thanks for your payment. Next renewal: ${details.renewsOn || 'next billing period'}.`,
    body: [
      emailHeading(heading),
      emailParagraph(escapeHtml(hello)),
      emailParagraph(escapeHtml(lead)),
      reactivated ? emailParagraph(escapeHtml(reactivated)) : '',
      emailSubheading(isNew ? 'Plan details' : 'Payment details'),
      emailDetails(rows),
      features.length
        ? emailSubheading("What's included") +
          `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;color:#334155;">${features
            .map((f) => `<tr><td style="padding:3px 10px 3px 0;color:#059669;font-weight:700;vertical-align:top;">&#10003;</td><td style="padding:3px 0;">${escapeHtml(f)}</td></tr>`)
            .join('')}</table>`
        : '',
      `<div style="margin:28px 0 8px;">${emailButton(`${site}/dashboard`, isNew ? 'Go to your dashboard' : 'Open QR-Genie')}</div>`,
      emailParagraph(
        `<span style="font-size:13px;color:#475569;">${escapeHtml(renewalNote)} See your plan, or cancel it any time, on the <a href="${site}/dashboard/billing" style="color:#4338ca;">billing page</a>; our <a href="${site}/refund-policy" style="color:#4338ca;">refund policy</a> explains what happens to your payment.</span>`
      ),
    ].join('\n'),
    footerNote: `Questions? Reply to this email or write to <a href="mailto:${escapeHtml(supportEmail)}" style="color:#475569;">${escapeHtml(supportEmail)}</a>.<br>Payments are processed securely by Razorpay.`,
  });

  const text = [
    heading,
    '',
    hello,
    '',
    lead,
    ...(reactivated ? ['', reactivated] : []),
    '',
    isNew ? 'Plan details' : 'Payment details',
    ...textDetails(rows),
    ...(features.length ? ['', "What's included", ...features.map((f) => `- ${f}`)] : []),
    '',
    `Dashboard: ${site}/dashboard`,
    `Billing: ${site}/dashboard/billing`,
    '',
    `${renewalNote} To cancel, use the billing page: ${site}/dashboard/billing`,
    `Refund policy: ${site}/refund-policy`,
    '',
    `Questions? Reply to this email or write to ${supportEmail}.`,
    'Payments are processed securely by Razorpay.',
  ].join('\n');

  return send({ to, replyTo: supportEmail, subject, html, text }, isNew ? 'Plan activated email' : 'Plan renewed email');
}

/**
 * Plan email to the admin: a new subscriber (kind "new") or a renewal payment (kind "renewal").
 * customer: { name, email, company, telephone, country, signedUpOn, previousPlan }. Replying goes to the customer.
 */
export async function sendPlanEmailToAdmin({ to, kind, customer, details, activeSubscribers, source }) {
  const isNew = kind !== 'renewal';
  const who = customer.name ? `${customer.name} (${customer.email})` : customer.email;
  const subject = isNew
    ? `[QR-Genie] New subscriber: ${oneLine(who)}${details.price ? ` - ${details.price}` : ''}`
    : `[QR-Genie] Renewal: ${oneLine(customer.email)}${details.amountPaid ? ` - ${details.amountPaid}` : ''}`;
  const heading = isNew ? 'New subscriber' : 'Subscription renewed';
  const plan = details.planName || 'a paid plan';
  const lead = isNew ? `${who} has just subscribed to the ${plan}.` : `${who} has paid for another period of the ${plan}.`;
  const customerRows = [
    ['Name', customer.name],
    ['Email', customer.email],
    ['Company', customer.company],
    ['Phone', customer.telephone],
    ['Country', customer.country],
    ['Signed up', customer.signedUpOn],
    ['Plan before', isNew ? customer.previousPlan : null],
  ];
  const paymentRows = [
    ['Plan', details.planName],
    ['Price', details.price],
    ['Amount paid', details.amountPaid],
    ['Paid with', details.method],
    ['Paid on', details.paidOn],
    ['Plan starts', isNew ? details.startsOn : null],
    ['Next renewal', details.renewsOn],
    ['Payment ID', details.paymentId],
    ['Subscription ID', details.subscriptionId],
    ['Razorpay customer ID', details.customerId],
    ['Confirmed by', source === 'webhook' ? 'Razorpay webhook' : 'Checkout'],
    ['QR codes switched back on', details.reactivatedCount > 0 ? String(details.reactivatedCount) : null],
  ];
  const dashboard = 'https://dashboard.razorpay.com/app';
  const links = [
    details.paymentId ? emailButton(`${dashboard}/payments/${details.paymentId}`, 'Payment in Razorpay') : '',
    details.subscriptionId
      ? `<a href="${escapeHtml(`${dashboard}/subscriptions/${details.subscriptionId}`)}" style="display:inline-block;margin-left:8px;padding:12px 4px;color:#4338ca;font-weight:600;font-size:14px;">Subscription in Razorpay</a>`
      : '',
  ].join('');

  const html = emailLayout({
    title: subject,
    preheader: lead,
    body: [
      emailHeading(heading),
      emailParagraph(escapeHtml(lead)),
      emailSubheading('Customer'),
      emailDetails(customerRows),
      emailSubheading('Payment'),
      emailDetails(paymentRows),
      typeof activeSubscribers === 'number'
        ? emailParagraph(`<span style="display:inline-block;margin-top:20px;font-size:14px;">Paying subscribers now: <strong style="color:#0f172a;">${activeSubscribers}</strong></span>`)
        : '',
      links ? `<div style="margin:12px 0 4px;">${links}</div>` : '',
    ].join('\n'),
    footerNote: 'Sent to the QR-Genie admin inbox. Reply to answer the customer directly.',
  });

  const text = [
    heading,
    '',
    lead,
    '',
    'Customer',
    ...textDetails(customerRows),
    '',
    'Payment',
    ...textDetails(paymentRows),
    ...(typeof activeSubscribers === 'number' ? ['', `Paying subscribers now: ${activeSubscribers}`] : []),
    ...(details.paymentId ? ['', `Payment: ${dashboard}/payments/${details.paymentId}`] : []),
    ...(details.subscriptionId ? [`Subscription: ${dashboard}/subscriptions/${details.subscriptionId}`] : []),
  ].join('\n');

  return send(
    // Address object, so a comma or "<" in the customer's name can't break the header
    { to, replyTo: { name: oneLine(customer.name || customer.email), address: customer.email }, subject, html, text },
    isNew ? 'New subscriber email' : 'Renewal admin email'
  );
}

/**
 * Sent when a customer cancels their plan on the billing page. endsOn: the last day of the paid period.
 * refund: { amount, ok, freeDaysEndOn } when the plan was cancelled during the free days and refunded in full.
 */
export async function sendCancellationEmailToCustomer({ to, name, endsOn, supportEmail, refund = null }) {
  if (refund) return sendRefundedCancellationEmail({ to, name, supportEmail, refund });
  const site = siteUrl();
  const hello = name ? `Hi ${name},` : 'Hi,';
  const subject = 'Your QR-Genie subscription is cancelled';
  const until = endsOn ? ` until ${endsOn}` : ' until the end of the period you have paid for';
  const lead = "We've cancelled your QR-Genie plan as you asked. It won't renew, and you won't be charged again.";

  const html = emailLayout({
    title: subject,
    preheader: `Your plan stays active${until}. You won't be charged again.`,
    body: [
      emailHeading('Your subscription is cancelled'),
      emailParagraph(escapeHtml(hello)),
      emailParagraph(escapeHtml(lead)),
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;border:1px solid #fde68a;border-radius:14px;border-collapse:separate;background:#fffbeb;"><tr><td style="padding:18px 20px;">
<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#b45309;">Your plan stays active until</div>
<div style="margin-top:6px;font-size:24px;font-weight:800;color:#0f172a;">${escapeHtml(endsOn || 'the end of your paid period')}</div>
<div style="margin-top:8px;font-size:14px;line-height:1.6;color:#475569;">Until then everything works as usual. After that date your QR codes are paused. Nothing is deleted: if you subscribe again, they work straight away with the same links.</div>
</td></tr></table>`,
      `<div style="margin:22px 0 8px;">${emailButton(`${site}/dashboard/billing`, 'View billing')}</div>`,
      emailParagraph(
        `<span style="font-size:13px;color:#475569;">Changed your mind? You can choose a new plan on the billing page once this period ends. Our <a href="${site}/refund-policy" style="color:#4338ca;">refund policy</a> explains how cancelling works.</span>`
      ),
    ].join('\n'),
    footerNote: `Questions? Reply to this email or write to <a href="mailto:${escapeHtml(supportEmail)}" style="color:#475569;">${escapeHtml(supportEmail)}</a>.`,
  });

  const text = [
    'Your subscription is cancelled',
    '',
    hello,
    '',
    lead,
    '',
    `Your plan stays active${until}. Until then everything works as usual. After that date your QR codes are paused.`,
    'Nothing is deleted: if you subscribe again, they work straight away with the same links.',
    '',
    `Billing: ${site}/dashboard/billing`,
    `Refund policy: ${site}/refund-policy`,
    '',
    `Questions? Reply to this email or write to ${supportEmail}.`,
  ].join('\n');

  return send({ to, replyTo: supportEmail, subject, html, text }, 'Cancellation email');
}

/** Cancelled during the free days, before the paid months started: the payment is refunded in full */
async function sendRefundedCancellationEmail({ to, name, supportEmail, refund }) {
  const site = siteUrl();
  const hello = name ? `Hi ${name},` : 'Hi,';
  const subject = 'Your QR-Genie plan is cancelled and refunded';
  const amount = refund.amount || 'your payment';
  const lead = refund.ok
    ? `We've cancelled your QR-Genie plan as you asked. Your paid months hadn't started yet, so we've refunded ${amount} in full. Refunds usually reach your account within 5-7 working days, depending on your bank.`
    : `We've cancelled your QR-Genie plan as you asked. Your paid months hadn't started yet, so you'll get ${amount} back in full: we're processing the refund and will email you once it's done.`;
  const freeDays = refund.freeDaysEndOn
    ? `Your free days carry on until ${refund.freeDaysEndOn}, so you can keep using QR-Genie until then or choose a plan again.`
    : 'You can choose a plan again any time.';

  const html = emailLayout({
    title: subject,
    preheader: refund.ok ? `${amount} refunded in full.` : `${amount} will be refunded in full.`,
    body: [
      emailHeading('Your plan is cancelled and refunded'),
      emailParagraph(escapeHtml(hello)),
      emailParagraph(escapeHtml(lead)),
      emailParagraph(escapeHtml(freeDays)),
      `<div style="margin:22px 0 8px;">${emailButton(`${site}/dashboard/billing`, 'View billing')}</div>`,
    ].join('\n'),
    footerNote: `Questions? Reply to this email or write to <a href="mailto:${escapeHtml(supportEmail)}" style="color:#475569;">${escapeHtml(supportEmail)}</a>.`,
  });

  const text = ['Your plan is cancelled and refunded', '', hello, '', lead, '', freeDays, '', `Billing: ${site}/dashboard/billing`, '', `Questions? Reply to this email or write to ${supportEmail}.`].join('\n');

  return send({ to, replyTo: supportEmail, subject, html, text }, 'Cancellation refund email');
}

/**
 * Admin notice that a customer cancelled; replying goes to the customer. refund: { amount, paymentId, refundId, error,
 * invoiceNumber } when it was cancelled during the free days and refunded (error: the refund must be done by hand).
 */
export async function sendCancellationEmailToAdmin({ to, customer, endsOn, reason, subscriptionId, refund = null }) {
  const who = customer.name ? `${customer.name} (${customer.email})` : customer.email;
  const refundFailed = !!refund?.error;
  const subject = `[QR-Genie] ${refundFailed ? 'REFUND NEEDED - ' : ''}Cancelled: ${oneLine(customer.email)}${
    refund ? ` - refunded ${refund.amount || ''}`.trimEnd() : endsOn ? ` - ends ${endsOn}` : ''
  }`;
  const lead = refund
    ? refundFailed
      ? `${who} cancelled during their free days, before the paid months started. The automatic refund failed: please refund payment ${refund.paymentId || '(see Razorpay)'} in full from the Razorpay dashboard.`
      : `${who} cancelled during their free days, before the paid months started, and was refunded in full automatically.`
    : `${who} has cancelled their plan on the billing page. It won't renew.`;
  const rows = [
    ['Name', customer.name],
    ['Email', customer.email],
    ['Company', customer.company],
    ['Plan ends on', endsOn],
    ['Refund', refund ? (refundFailed ? `Failed: ${refund.error}` : `${refund.amount} (refund ${refund.refundId})`) : null],
    ['Payment ID', refund?.paymentId],
    ['GST invoice', refund?.invoiceNumber ? `${refund.invoiceNumber}: issue a credit note for this refund` : null],
    ['Reason given', reason || 'None given'],
    ['Subscription ID', subscriptionId],
  ];
  const dashboard = 'https://dashboard.razorpay.com/app';

  const html = emailLayout({
    title: subject,
    preheader: lead,
    body: [
      emailHeading('Subscription cancelled'),
      emailParagraph(escapeHtml(lead)),
      emailDetails(rows),
      subscriptionId ? `<div style="margin:20px 0 4px;">${emailButton(`${dashboard}/subscriptions/${subscriptionId}`, 'Subscription in Razorpay')}</div>` : '',
    ].join('\n'),
    footerNote: 'Sent to the QR-Genie admin inbox. Reply to answer the customer directly.',
  });

  const text = [
    'Subscription cancelled',
    '',
    lead,
    '',
    ...textDetails(rows),
    ...(subscriptionId ? ['', `Subscription: ${dashboard}/subscriptions/${subscriptionId}`] : []),
  ].join('\n');

  return send(
    { to, replyTo: { name: oneLine(customer.name || customer.email), address: customer.email }, subject, html, text },
    'Cancellation admin email'
  );
}

/**
 * Tells someone their account has gone, after it's deleted (pages/api/account/delete.js). refund: { amount, error } when
 * a plan bought during the free days was refunded.
 */
export async function sendAccountDeletedEmail({ to, name, refund = null, supportEmail }) {
  const hello = name ? `Hi ${name},` : 'Hi,';
  const subject = 'Your QR-Genie account has been deleted';
  const refundLine = refund
    ? refund.error
      ? `You'll get ${refund.amount || 'your payment'} back in full; we're processing the refund and will email you.`
      : `We've refunded ${refund.amount || 'your payment'} in full; it usually reaches your account within 5-7 working days.`
    : null;
  const lines = [
    'Your account, QR codes, scan history and uploaded files have been permanently deleted, and you will not be charged again. Printed QR codes that opened a link or page no longer work.',
    refundLine,
    'Tax law requires us to keep any GST invoices for your payments. They are no longer linked to an account.',
    `If you didn't ask for this, contact us straight away at ${supportEmail}.`,
  ].filter(Boolean);

  const html = emailLayout({
    title: subject,
    preheader: 'Your account and its data have been permanently deleted.',
    body: [emailHeading('Your account has been deleted'), emailParagraph(escapeHtml(hello)), ...lines.map((line) => emailParagraph(escapeHtml(line)))].join('\n'),
  });
  const text = ['Your account has been deleted', '', hello, '', ...lines.flatMap((line) => [line, ''])].join('\n');

  return send({ to, subject, html, text }, 'Account deleted email');
}

/**
 * Tells the admin an account was deleted. customer is only set when a subscription was involved, because a payment may
 * need following up; otherwise the notice says nothing about who it was. removed: the counts from accountDataSummary.
 */
export async function sendAccountDeletedAdminEmail({ to, customer = null, planName, subscriptionId, refund = null, removed }) {
  const refundFailed = !!refund?.error;
  const subject = `[QR-Genie] ${refundFailed ? 'REFUND NEEDED - ' : ''}Account deleted${customer ? `: ${oneLine(customer.email)}` : ''}`;
  const lead = refundFailed
    ? `An account with a plan bought during its free days was deleted, and the automatic refund failed: please refund payment ${refund.paymentId || '(look it up by the subscription)'} in the Razorpay dashboard.`
    : subscriptionId
      ? 'An account with a subscription was deleted. The subscription was cancelled straight away, so it will not charge again.'
      : 'An account was deleted. It had no subscription to stop.';
  const rows = [
    ['Name', customer?.name],
    ['Email', customer?.email],
    ['Company', customer?.company],
    ['Plan', planName],
    ['Refund', refund ? (refundFailed ? `Failed: ${refund.error}` : `${refund.amount} (refund ${refund.refundId})`) : null],
    ['Payment ID', refund?.paymentId],
    ['GST invoice', refund?.invoiceNumber ? `${refund.invoiceNumber}: issue a credit note for this refund` : null],
    ['Subscription ID', subscriptionId],
    ['Removed', `${removed.qrCodes} QR codes, ${removed.scans} scans, ${removed.files} files`],
    ['Invoices kept', String(removed.invoices)],
  ];
  const html = emailLayout({
    title: subject,
    preheader: lead,
    body: [emailHeading('Account deleted'), emailParagraph(escapeHtml(lead)), emailDetails(rows)].join('\n'),
    footerNote: 'Sent to the QR-Genie admin inbox.',
  });
  const text = ['Account deleted', '', lead, '', ...textDetails(rows)].join('\n');
  return send({ to, subject, html, text }, 'Account deleted admin email');
}

/**
 * A payment Razorpay reports for an account that no longer exists: it was deleted while the charge was on its way, so
 * the money needs refunding by hand.
 */
export async function sendPaymentForDeletedAccountEmail({ to, paymentId, subscriptionId, amount, stopped }) {
  const subject = `[QR-Genie] REFUND NEEDED - payment for a deleted account`;
  const lead = `Razorpay took a payment for an account that has been deleted. Please refund payment ${paymentId} in the Razorpay dashboard.`;
  const rows = [
    ['Amount', amount],
    ['Payment ID', paymentId],
    ['Subscription ID', subscriptionId],
    ['Subscription', stopped ? 'Cancelled now, so it will not charge again' : 'Could not be cancelled: please cancel it in the Razorpay dashboard'],
  ];
  const html = emailLayout({
    title: subject,
    preheader: lead,
    body: [emailHeading('Payment for a deleted account'), emailParagraph(escapeHtml(lead)), emailDetails(rows)].join('\n'),
    footerNote: 'Sent to the QR-Genie admin inbox.',
  });
  const text = ['Payment for a deleted account', '', lead, '', ...textDetails(rows)].join('\n');
  return send({ to, subject, html, text }, 'Deleted account payment email');
}

/**
 * The GST tax invoice for a payment (lib/invoices/invoices.js), with the PDF attached. invoice: the display text from
 * describeInvoice (lib/invoices/invoiceFormat.js) plus method and paymentId.
 */
export async function sendInvoiceEmail({ to, name, invoice, pdf, supportEmail }) {
  const site = siteUrl();
  const hello = name ? `Hi ${name},` : 'Hi,';
  const subject = `Your QR-Genie invoice ${invoice.number}`;
  const lead = 'Here is your tax invoice for your QR-Genie plan. The PDF is attached to this email, so you can save it for your records.';
  const sizeKb = Math.max(1, Math.round(pdf.length / 1024));
  const accountLink = `${site}/dashboard/account?tab=billing`;
  const billingNote = 'The name, address and GSTIN on your invoices come from Billing information on your account page. Changes there apply to your next invoice.';

  const line = (label, value, { total = false } = {}) => {
    const edge = total ? 'border-top:1px solid #e2e8f0;padding-top:12px;' : '';
    return `<tr><td style="padding:6px 0;font-size:14px;color:${total ? '#0f172a' : '#475569'};font-weight:${total ? 700 : 400};${edge}">${escapeHtml(label)}</td><td align="right" style="padding:6px 0;font-size:${total ? 17 : 14}px;color:#0f172a;font-weight:${total ? 800 : 600};white-space:nowrap;${edge}">${escapeHtml(value)}</td></tr>`;
  };
  const details = [
    ['Service period', invoice.period],
    ['Paid with', invoice.method],
    ['Payment ID', invoice.paymentId],
  ].filter(([, value]) => value);
  const breakdown = [[invoice.taxableLabel, invoice.taxable], ...invoice.taxRows.map((row) => [row.label, row.amount])];

  const receipt = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:14px;border-collapse:separate;">
<tr><td style="background:#f5f3ff;border-radius:14px 14px 0 0;border-bottom:1px solid #ede9fe;padding:20px 22px;">
<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#6d28d9;">Amount paid</div>
<div style="margin-top:6px;"><span style="font-size:30px;line-height:1.2;font-weight:800;color:#0f172a;vertical-align:middle;">${escapeHtml(invoice.total)}</span><span style="display:inline-block;margin-left:10px;padding:3px 10px;border-radius:999px;background:#d1fae5;color:#047857;font-size:11px;font-weight:700;letter-spacing:0.5px;vertical-align:middle;">PAID</span></div>
<div style="margin-top:6px;font-size:13px;color:#475569;">Invoice ${escapeHtml(invoice.number)} &middot; ${escapeHtml(invoice.issuedOn)}</div>
</td></tr>
<tr><td style="padding:10px 22px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${details.map(([label, value]) => line(label, value)).join('')}</table></td></tr>
<tr><td style="padding:4px 22px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px dashed #cbd5e1;margin-top:6px;">
<tr><td colspan="2" style="padding:12px 0 2px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#475569;">Price breakdown</td></tr>
${breakdown.map(([label, value]) => line(label, value)).join('')}
${line(invoice.totalLabel, invoice.total, { total: true })}
</table></td></tr>
</table>`;

  const attachment = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;">
<tr><td width="48" style="padding:12px 0 12px 14px;vertical-align:middle;"><div style="width:34px;height:40px;border-radius:6px;background:#fee2e2;color:#b91c1c;font-size:10px;font-weight:800;line-height:40px;text-align:center;">PDF</div></td>
<td style="padding:12px 14px;vertical-align:middle;"><div style="font-size:14px;font-weight:600;color:#0f172a;word-break:break-all;">${escapeHtml(invoice.filename)}</div><div style="font-size:12px;color:#475569;">Tax invoice &middot; ${sizeKb} KB &middot; attached to this email</div></td></tr>
</table>`;

  const html = emailLayout({
    title: subject,
    preheader: `${invoice.total} paid on ${invoice.paidOn}. Your GST invoice is attached as a PDF.`,
    body: [
      emailHeading('Thanks for your payment'),
      emailParagraph(escapeHtml(hello)),
      emailParagraph(escapeHtml(lead)),
      receipt,
      attachment,
      `<div style="margin:26px 0 8px;">${emailButton(`${site}/dashboard/billing`, 'View billing')}</div>`,
      emailParagraph(`<span style="font-size:13px;color:#475569;">The name, address and GSTIN on your invoices come from <a href="${accountLink}" style="color:#4338ca;">Billing information</a> on your account page. Changes there apply to your next invoice.</span>`),
    ].join('\n'),
    footerNote: `Questions about this invoice? Reply to this email or write to <a href="mailto:${escapeHtml(supportEmail)}" style="color:#475569;">${escapeHtml(supportEmail)}</a>.<br>Payments are processed securely by Razorpay.`,
  });

  const text = [
    'Thanks for your payment',
    '',
    hello,
    '',
    lead,
    '',
    `Invoice: ${invoice.number}`,
    `Invoice date: ${invoice.issuedOn}`,
    ...details.map(([label, value]) => `${label}: ${value}`),
    '',
    ...breakdown.map(([label, value]) => `${label}: ${value}`),
    `${invoice.totalLabel}: ${invoice.total}`,
    '',
    `Attached: ${invoice.filename}`,
    `Billing: ${site}/dashboard/billing`,
    '',
    `${billingNote} ${accountLink}`,
    '',
    `Questions about this invoice? Reply to this email or write to ${supportEmail}.`,
  ].join('\n');

  return send(
    {
      to,
      replyTo: supportEmail,
      subject,
      html,
      text,
      attachments: [{ filename: invoice.filename, content: pdf, contentType: 'application/pdf' }],
    },
    'Invoice email'
  );
}

/**
 * Forward a contact-form message to the support inbox. Plain text only, because the content is user input;
 * replying goes straight to the sender. Returns false (the message stays in the database) if it can't be sent.
 */
export async function sendContactNotification({ to, name, email, topicLabel, message, messageId }) {
  return send(
    {
      to,
      // Address object and one-line subject: the visitor's name can't add recipients or break the headers
      replyTo: { name: oneLine(name), address: email },
      subject: `[QR-Genie] ${topicLabel} from ${oneLine(name)}`,
      text: [
        'New message from the QR-Genie contact form',
        '',
        `From: ${name} <${email}>`,
        `Topic: ${topicLabel}`,
        `Reference: ${messageId}`,
        '',
        message,
      ].join('\n'),
    },
    'Contact form notification'
  );
}

/** The address emails are sent from (EMAIL_FROM), for the admin area's reply form */
export const senderAddress = () => fromAddress();

/**
 * Our reply to a contact message, written in the admin area (lib/admin/messages.js). It looks like a normal personal
 * email: just the text, no site layout or links, and their message quoted below the way mail apps do it. Sent from
 * EMAIL_FROM, so when they press Reply the answer goes to that mailbox (and lib/inboxSync.js adds it to the
 * conversation). messageId / inReplyTo thread it in their mail app.
 */
export async function sendContactReplyEmail({ to, subject, body, original, originalDate, originalName, messageId, inReplyTo }) {
  const cleanSubject = oneLine(subject).slice(0, 150);
  const paragraphs = String(body)
    .trim()
    .split(/\n\s*\n/)
    .map((para) => `<p style="margin:0 0 12px;">${escapeHtml(para.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
  const said = `On ${originalDate}, ${oneLine(originalName) || 'you'} wrote:`;
  const quote = original
    ? `<div style="margin:20px 0 6px;color:#6b7280;">${escapeHtml(said)}</div><blockquote style="margin:0;padding:0 0 0 12px;border-left:2px solid #d1d5db;color:#4b5563;">${escapeHtml(original).replace(/\n/g, '<br>')}</blockquote>`
    : '';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body style="margin:0;padding:12px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1f2937;">${paragraphs}${quote}</body></html>`;
  const text = [String(body).trim(), ...(original ? ['', said, ...String(original).split('\n').map((line) => `> ${line}`)] : [])].join('\n');

  return send(
    { to, subject: cleanSubject, html, text, ...(messageId ? { messageId } : {}), ...(inReplyTo ? { inReplyTo, references: [inReplyTo] } : {}) },
    'Contact reply'
  );
}

// "8 Dec 2026, 14:05" in India time, for the admin notices below
const adminTime = (date) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(date);

/**
 * To the admin (ADMIN_NOTIFY_EMAIL) when someone signs up (pages/api/auth/register.js). trialDays is 0 when the
 * address had an account before, so no new free trial; country comes from their IP and may be null.
 */
export async function sendNewUserAdminEmail({ to, user, country, trialDays, totalUsers }) {
  const who = user.name ? `${user.name} (${user.email})` : user.email;
  const subject = `[QR-Genie] New sign-up: ${oneLine(who)}`;
  const rows = [
    ['Name', user.name],
    ['Email', user.email],
    ['Signed up', `${adminTime(user.createdAt || new Date())} (India time)`],
    ['Country', country],
    ['Free trial', trialDays ? `${trialDays} days, until ${adminTime(user.trialEndsAt)}` : 'None: this address had an account before'],
    ['Email confirmed', 'Not yet (they were just sent the code)'],
    ['Users now', totalUsers != null ? totalUsers.toLocaleString('en-IN') : null],
  ];
  const html = emailLayout({
    title: subject,
    preheader: `${who} just signed up.`,
    body: [emailHeading('New sign-up'), emailParagraph(`${escapeHtml(who)} just created a QR-Genie account.`), emailDetails(rows)].join('\n'),
  });
  const text = ['New sign-up', '', ...textDetails(rows)].join('\n');
  return send({ to, subject, html, text }, 'New user admin notice');
}

/**
 * To the admin when someone makes their first QR code (pages/api/create-dynamic.js): what it is and where it points.
 * code: { name, typeLabel, linkType, shortLink, target }; plan: their plan in words.
 */
export async function sendFirstQrAdminEmail({ to, user, code, plan }) {
  const who = user.name ? `${user.name} (${user.email})` : user.email;
  const subject = `[QR-Genie] First QR code: ${oneLine(who)}`;
  const rows = [
    ['Who', who],
    ['Code', code.name || 'Untitled'],
    ['Type', `${code.typeLabel}${code.linkType === 'STATIC' ? ' (static)' : ''}`],
    ['Short link', code.shortLink],
    ['Points to', code.target],
    ['Plan', plan],
    ['Made', `${adminTime(new Date())} (India time)`],
  ];
  const html = emailLayout({
    title: subject,
    preheader: `${who} made their first QR code.`,
    body: [emailHeading('First QR code'), emailParagraph(`${escapeHtml(who)} just made their first QR code.`), emailDetails(rows)].join('\n'),
  });
  const text = ['First QR code', '', ...textDetails(rows)].join('\n');
  return send({ to, subject, html, text }, 'First QR code admin notice');
}

/** Figures for this month next to the month before: [label, this month, the month before] */
function emailComparison(rows, [thisMonth, before]) {
  const cell = 'padding:10px 14px;vertical-align:top;';
  const head = `${cell}font-size:12px;font-weight:600;color:#64748b;`;
  const body = rows
    .map(
      ([label, value, previous]) =>
        `<tr><td style="${cell}border-top:1px solid #e2e8f0;color:#475569;">${escapeHtml(label)}</td>` +
        `<td align="right" style="${cell}border-top:1px solid #e2e8f0;color:#0f172a;font-weight:700;">${escapeHtml(value)}</td>` +
        `<td align="right" style="${cell}border-top:1px solid #e2e8f0;color:#64748b;">${escapeHtml(previous)}</td></tr>`
    )
    .join('');
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;font-size:14px;">` +
    `<tr><td style="${head}">&nbsp;</td><td align="right" style="${head}">${escapeHtml(thisMonth)}</td><td align="right" style="${head}">${escapeHtml(before)}</td></tr>${body}</table>`
  );
}

/**
 * To the admin on the 1st (lib/admin/monthlySummary.js): last month's new users, the month in numbers next to the month
 * before, and where the site stands now. It doesn't link to the admin area, whose address stays out of emails.
 */
export async function sendMonthlySummaryEmail({ to, summary }) {
  const { month, title, previousMonth, joined, people, numbers, now } = summary;
  const count = (n) => Number(n || 0).toLocaleString('en-IN');
  const persons = (n) => (n ? `${count(n)} ${n === 1 ? 'person' : 'people'}` : 'Nobody');
  const difference = joined.joined - joined.previous.joined;
  const compared = difference
    ? `${count(Math.abs(difference))} ${difference > 0 ? 'more' : 'fewer'} than in ${previousMonth}`
    : `the same as in ${previousMonth}`;
  const lead = `${persons(joined.joined)} joined QR-Genie in ${month}, ${compared}.`;
  const subject = `[QR-Genie] ${title} summary: ${count(joined.joined)} new ${joined.joined === 1 ? 'user' : 'users'}`;
  const stats = [
    [count(joined.joined), 'joined'],
    [count(joined.withCodes), 'have QR codes'],
    [count(joined.trial), 'on free trial'],
    [count(joined.paid), 'paying'],
  ];
  const { month: m, before: b } = numbers;
  const rows = [
    ['New users', count(joined.joined), count(joined.previous.joined)],
    ['Payments', count(m.payments), count(b.payments)],
    ['Revenue, before refunds', m.revenue, b.revenue],
    ['Subscriptions cancelled', count(m.cancelled), count(b.cancelled)],
    ['Trials that ended without a plan', count(m.trialsEnded), count(b.trialsEnded)],
    ['QR codes made', count(m.codes), count(b.codes)],
    ['Scans', count(m.scans), count(b.scans)],
    ['Contact messages', count(m.messages), count(b.messages)],
  ];
  const today = [
    ['Users', count(now.total)],
    ['On a free trial', count(now.trials)],
    ['Paying', count(now.paying)],
  ];
  const day = (date) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  const more = joined.joined - people.length;
  const where = `${more > 0 ? `And ${count(more)} more. ` : ''}See them all in the admin area, under Users, with "Last month".`;
  const peopleTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:12px;border-collapse:separate;font-size:14px;">${people
    .map((person, i) => {
      const line = i ? 'border-top:1px solid #e2e8f0;' : '';
      return (
        `<tr><td style="padding:10px 14px;vertical-align:top;word-break:break-word;${line}"><span style="color:#0f172a;font-weight:600;">${escapeHtml(person.name || 'No name')}</span><br><span style="font-size:12px;color:#64748b;">${escapeHtml(person.email)}</span></td>` +
        `<td align="right" style="padding:10px 14px;vertical-align:top;white-space:nowrap;${line}"><span style="color:#0f172a;">${escapeHtml(day(person.joinedAt))}</span><br><span style="font-size:12px;color:#64748b;">${escapeHtml(person.plan)}</span></td></tr>`
      );
    })
    .join('')}</table>`;

  const html = emailLayout({
    title: subject,
    preheader: lead,
    body: [
      `<div style="margin:0 0 14px;">${emailBadge('Monthly summary', TRIAL_TONES.calm)}</div>`,
      `<h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:#0f172a;">${escapeHtml(title)}</h1>`,
      emailParagraph(escapeHtml(lead)),
      ...(joined.joined ? [emailParagraph('Where they are today:'), emailStats(stats, TRIAL_TONES.calm)] : []),
      emailSubheading('The month in numbers'),
      emailComparison(rows, [month, previousMonth]),
      ...(people.length
        ? [emailSubheading(`Who joined in ${month}`), peopleTable, `<p style="margin:10px 0 0;font-size:13px;line-height:1.6;color:#475569;">${escapeHtml(where)}</p>`]
        : []),
      emailSubheading('QR-Genie today'),
      emailDetails(today),
    ].join('\n'),
  });
  const text = [
    `QR-Genie summary, ${title}`,
    '',
    lead,
    ...(joined.joined ? [`Where they are today: ${stats.slice(1).map(([value, label]) => `${label} ${value}`).join(', ')}.`] : []),
    '',
    `The month in numbers (${previousMonth} in brackets)`,
    ...rows.map(([label, value, previous]) => `${label}: ${value} (${previous})`),
    ...(people.length
      ? ['', `Who joined in ${month}`, ...people.map((person) => `${day(person.joinedAt)}: ${person.name ? `${person.name}, ` : ''}${person.email}, ${person.plan}`), where]
      : []),
    '',
    'QR-Genie today',
    ...textDetails(today),
  ].join('\n');
  return send({ to, subject, html, text }, 'Monthly summary');
}
