// Outgoing email (verification, password reset, receipts).
//
// Configure any SMTP provider in .env (Gmail app password, Brevo, Resend, Zoho, Amazon SES...):
//   SMTP_HOST, SMTP_PORT (587 or 465), SMTP_USER, SMTP_PASS, MAIL_FROM ("InvoiceX <no-reply@yourdomain.com>")
//   APP_URL: the address customers open the app at (used in links), e.g. https://app.yourdomain.com
//
// Without SMTP_HOST (local development) nothing is sent: each email is printed in the server
// log and saved as an .html file in .dev-mailbox/ so links can still be clicked.
import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';

const IS_PROD = process.env.NODE_ENV === 'production';
export const APP_URL = (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
const DEV_MAILBOX = path.resolve(process.env.DEV_MAILBOX_DIR || '.dev-mailbox');

const smtpConfigured = Boolean(process.env.SMTP_HOST);
const transport = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
  : null;

if (!smtpConfigured) {
  const msg = 'SMTP_HOST is not set: emails are not sent, they are written to .dev-mailbox/ and the server log.';
  if (IS_PROD) console.error(`WARNING: ${msg} Customers will not receive password reset or verification emails.`);
  else console.log(`[mail] ${msg}`);
}

export const mailEnabled = smtpConfigured;

// Link to a page in the app (the app uses hash routing: /#/page)
export function appLink(page, params = {}) {
  const qs = new URLSearchParams(params).toString();
  return `${APP_URL}/#/${page.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Shared layout: a plain, mobile-friendly card that renders in Gmail/Outlook
function layout({ brand, heading, paragraphs = [], button, rows, footer }) {
  const p = paragraphs.map(t => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155">${t}</p>`).join('');
  const btn = button
    ? `<p style="margin:22px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px">${escapeHtml(button.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#64748b">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all;color:#2563eb">${escapeHtml(button.url)}</span></p>`
    : '';
  const table = rows
    ? `<table style="width:100%;border-collapse:collapse;margin:8px 0 18px;font-size:13px">${rows.map(([k, v]) =>
        `<tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #f1f5f9">${escapeHtml(k)}</td><td style="padding:8px 0;text-align:right;color:#0f172a;font-weight:700;border-bottom:1px solid #f1f5f9">${escapeHtml(v)}</td></tr>`).join('')}</table>`
    : '';
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px">
    <div style="font-size:18px;font-weight:900;color:#0f172a;margin-bottom:18px">${escapeHtml(brand)}</div>
    <h1 style="font-size:20px;margin:0 0 14px;color:#0f172a">${escapeHtml(heading)}</h1>
    ${p}${table}${btn}
    <p style="margin:18px 0 0;font-size:12px;color:#94a3b8;line-height:1.5">${footer || ''}</p>
  </div></body></html>`;
}

function htmlToText(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2: $1')
    .replace(/<\/(p|tr|h1|div)>/gi, '\n')
    .replace(/<\/td><td[^>]*>/gi, ': ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// settings: { email_sender_name, email_support_address } from system_settings
// fromName / replyTo override the sender (e.g. a customer's business sending its invoice)
// attachments: [{ filename, content: Buffer, contentType }]
export async function sendMail({ to, cc, subject, html, settings = {}, fromName, replyTo, attachments, headers }) {
  const senderName = String(fromName || settings.email_sender_name || 'InvoiceX').replace(/["<>\r\n]/g, '').slice(0, 80);
  const fromAddress = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@invoicex.local';
  const bareAddress = (fromAddress.match(/<([^>]+)>/) || [null, fromAddress])[1];
  const from = `"${senderName}" <${bareAddress}>`;
  const message = {
    from, to, cc, subject, html, text: htmlToText(html),
    replyTo: replyTo || settings.email_support_address || undefined,
    attachments,
    headers,
  };

  if (!transport) {
    try {
      fs.mkdirSync(DEV_MAILBOX, { recursive: true });
      const file = path.join(DEV_MAILBOX, `${new Date().toISOString().replace(/[:.]/g, '-')}-${String(to).replace(/[^a-z0-9@.]/gi, '_')}.html`);
      fs.writeFileSync(file, `<!-- From: ${escapeHtml(from)} | To: ${escapeHtml(to)}${cc ? ` | Cc: ${escapeHtml(cc)}` : ''} | Subject: ${escapeHtml(subject)} -->\n${html}`);
      for (const a of attachments || []) fs.writeFileSync(`${file}.${a.filename.replace(/[^a-z0-9._-]/gi, '_')}`, a.content);
      console.log(`[mail:dev] To: ${to} | ${subject}\n${message.text.split('\n').filter(l => /https?:\/\//.test(l)).join('\n')}\n  saved: ${file}`);
    } catch (err) {
      console.error('[mail:dev] could not save email:', err.message);
    }
    return { delivered: false, dev: true };
  }

  await transport.sendMail(message);
  return { delivered: true };
}

// ---------- Email templates ----------

export function verifyEmailMail({ name, url, brand }) {
  return {
    subject: `Confirm your email for ${brand}`,
    html: layout({
      brand,
      heading: 'Confirm your email address',
      paragraphs: [
        `Hi ${escapeHtml(name)},`,
        `Thanks for signing up. Please confirm this is your email address so you can buy plans and redeem codes, and so we can reach you about your account.`,
      ],
      button: { label: 'Confirm email', url },
      footer: `This link expires in 48 hours. If you didn't create an account, you can ignore this email.`,
    }),
  };
}

export function resetPasswordMail({ name, url, brand, hasPassword }) {
  return {
    subject: hasPassword ? `Reset your ${brand} password` : `Set a password for ${brand}`,
    html: layout({
      brand,
      heading: hasPassword ? 'Reset your password' : 'Set a password',
      paragraphs: [
        `Hi ${escapeHtml(name)},`,
        hasPassword
          ? 'We received a request to reset the password for your account. Click below to choose a new one.'
          : 'You usually sign in with Google. Click below to also set a password, so you can sign in with your email.',
      ],
      button: { label: hasPassword ? 'Choose a new password' : 'Set a password', url },
      footer: `This link expires in 1 hour and can be used once. If you didn't ask for this, ignore this email: your password stays the same.`,
    }),
  };
}

export function passwordChangedMail({ name, brand, supportEmail }) {
  return {
    subject: `Your ${brand} password was changed`,
    html: layout({
      brand,
      heading: 'Your password was changed',
      paragraphs: [
        `Hi ${escapeHtml(name)},`,
        'The password for your account was just changed, and other devices were signed out.',
        `If this wasn't you, reset your password right away${supportEmail ? ` and contact us at ${escapeHtml(supportEmail)}` : ''}.`,
      ],
      button: { label: 'Reset password', url: appLink('forgot-password') },
    }),
  };
}

export function receiptMail({ name, brand, rows, supportEmail, invoiceUrl }) {
  return {
    subject: `Payment received: ${brand}`,
    html: layout({
      brand,
      heading: 'Thank you for your payment',
      paragraphs: [`Hi ${escapeHtml(name)},`, 'Your payment was successful and your plan is active.'],
      rows,
      button: invoiceUrl
        ? { label: 'View your GST invoice', url: invoiceUrl }
        : { label: 'View my account', url: appLink('account', { tab: 'billing' }) },
      footer: `Keep this email for your records.${supportEmail ? ` Questions? Write to ${escapeHtml(supportEmail)}.` : ''}`,
    }),
  };
}

// General-purpose notice (plan reminders, trial, security alerts, announcements).
// paragraphs are HTML: escape any user-supplied text before passing it in.
export function noticeMail({ brand, subject, heading, name, paragraphs = [], rows, button, footer }) {
  return {
    subject,
    html: layout({ brand, heading, paragraphs: [...(name ? [`Hi ${escapeHtml(name)},`] : []), ...paragraphs], rows, button, footer }),
  };
}

export function refundMail({ name, brand, rows, supportEmail }) {
  return {
    subject: `Refund processed: ${brand}`,
    html: layout({
      brand,
      heading: 'Your refund has been processed',
      paragraphs: [
        `Hi ${escapeHtml(name)},`,
        'We have refunded your payment. It usually reaches your original payment method within 5 to 7 working days. Your account is now on the Free plan.',
      ],
      rows,
      footer: supportEmail ? `Questions? Write to ${escapeHtml(supportEmail)}.` : '',
    }),
  };
}

export function ticketReplyMail({ name, brand, subject, message, reply, supportEmail }) {
  return {
    subject: `Re: ${subject}`,
    html: layout({
      brand,
      heading: 'We replied to your message',
      paragraphs: [
        `Hi ${escapeHtml(name)},`,
        escapeHtml(reply).replace(/\n/g, '<br>'),
        `<span style="color:#94a3b8">Your message: “${escapeHtml(message).slice(0, 600).replace(/\n/g, '<br>')}”</span>`,
      ],
      footer: supportEmail ? `You can reply to this email or write to ${escapeHtml(supportEmail)}.` : '',
    }),
  };
}

export function newTicketMail({ brand, from, subject, message }) {
  return {
    subject: `[${brand} support] ${subject}`,
    html: layout({
      brand,
      heading: 'New support message',
      paragraphs: [`From: ${escapeHtml(from)}`, escapeHtml(message).replace(/\n/g, '<br>')],
      footer: 'Reply from Super Admin → Support Tickets; the customer gets your reply by email.',
    }),
  };
}

// A customer's invoice/quotation sent to their client, with the PDF attached
export function documentMail({ businessName, message, viewUrl, docLabel, poweredBy }) {
  return {
    html: layout({
      brand: businessName,
      heading: docLabel,
      paragraphs: [escapeHtml(message).replace(/\n/g, '<br>')],
      button: viewUrl ? { label: 'View online', url: viewUrl } : undefined,
      footer: `${escapeHtml(docLabel)} is attached as a PDF. Reply to this email to contact ${escapeHtml(businessName)}.<br>Sent with ${escapeHtml(poweredBy)}.`,
    }),
  };
}
