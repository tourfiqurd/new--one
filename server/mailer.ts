import nodemailer from 'nodemailer';
import type { OtpPurpose } from './otpService.ts';

export type EmailProvider = 'resend' | 'brevo' | 'smtp' | 'none';

export interface EmailProviderStatus {
  configured: boolean;
  provider: EmailProvider;
  missingKeys: string[];
}

export function getEmailProviderStatus(env: NodeJS.ProcessEnv = process.env): EmailProviderStatus {
  if (env.RESEND_API_KEY?.trim()) {
    return { configured: true, provider: 'resend', missingKeys: [] };
  }
  if (env.BREVO_API_KEY?.trim()) {
    return { configured: true, provider: 'brevo', missingKeys: [] };
  }
  const missingSmtp: string[] = [];
  if (!env.SMTP_HOST?.trim()) missingSmtp.push('SMTP_HOST');
  if (!env.SMTP_USER?.trim()) missingSmtp.push('SMTP_USER');
  if (!env.SMTP_PASS?.trim()) missingSmtp.push('SMTP_PASS');
  if (missingSmtp.length === 0) {
    return { configured: true, provider: 'smtp', missingKeys: [] };
  }
  return {
    configured: false,
    provider: 'none',
    missingKeys: ['RESEND_API_KEY (or BREVO_API_KEY)', ...missingSmtp],
  };
}

/** Backwards-compatible alias used by existing server code. */
export function getSmtpStatus(): EmailProviderStatus {
  return getEmailProviderStatus();
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildOtpMessage(options: {
  otpCode: string;
  purpose: OtpPurpose;
  recipientName?: string;
}) {
  const isSetup = options.purpose === 'account_setup';
  const subject = isSetup
    ? 'একাডেমিয়া — ইমেইল যাচাইকরণ ও পাসওয়ার্ড তৈরি (OTP)'
    : 'একাডেমিয়া — পাসওয়ার্ড রিসেট যাচাইকরণ কোড (OTP)';
  const heading = isSetup ? 'আপনার অ্যাকাউন্ট সক্রিয় করুন' : 'পাসওয়ার্ড রিসেট অনুরোধ';
  const bodyCopy = isSetup
    ? 'আপনার ইমেইল ঠিকানা যাচাই করে নিজস্ব পাসওয়ার্ড তৈরি করতে নিচের ৬-সংখ্যার OTP কোডটি ব্যবহার করুন।'
    : 'আপনার পাসওয়ার্ড রিসেট করতে নিচের ৬-সংখ্যার OTP কোডটি ব্যবহার করুন। আপনি যদি এই অনুরোধ না করে থাকেন, তবে ইমেইলটি উপেক্ষা করুন।';
  const greeting = options.recipientName?.trim()
    ? `প্রিয় ${escapeHtml(options.recipientName.trim())},`
    : 'প্রিয় ব্যবহারকারী,';

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
      <div style="font-size: 18px; font-weight: 700; color: #064526; margin-bottom: 12px;">একাডেমিয়া</div>
      <h2 style="font-size: 20px; font-weight: 700; color: #0e1b2a; margin: 0 0 12px;">${heading}</h2>
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin: 0 0 8px;">${greeting}</p>
      <p style="font-size: 14px; color: #334155; line-height: 1.6; margin: 0 0 20px;">${bodyCopy}</p>
      <div style="background: #f1f7f3; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
        <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #064526; font-family: monospace;">${escapeHtml(options.otpCode)}</span>
      </div>
      <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin: 0;">
        এই কোডটি আগামী ১০ মিনিট কার্যকর থাকবে এবং শুধুমাত্র একবার ব্যবহারযোগ্য। নিরাপত্তার স্বার্থে কোডটি কারো সাথে শেয়ার করবেন না।
      </p>
    </div>
  `.trim();

  const text = [
    heading,
    '',
    options.recipientName?.trim() ? `প্রিয় ${options.recipientName.trim()},` : 'প্রিয় ব্যবহারকারী,',
    bodyCopy,
    '',
    `OTP কোড: ${options.otpCode}`,
    '',
    'এই কোডটি ১০ মিনিট কার্যকর থাকবে এবং শুধুমাত্র একবার ব্যবহারযোগ্য।',
  ].join('\n');

  return { subject, html, text };
}

function parseFromHeader(rawFrom: string): { name: string; email: string } {
  const match = rawFrom.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^"|"$/g, '') || 'Academia',
      email: match[2].trim(),
    };
  }
  return { name: 'Academia', email: rawFrom.trim() };
}

async function sendViaResend(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY!.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    'Academia <onboarding@resend.dev>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [options.to],
      subject: options.subject,
      html: options.html,
      text: options.text,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(
      errText ? 'Resend ইমেইল পাঠাতে ব্যর্থ হয়েছে। API key ও sender domain যাচাই করুন।' : 'Resend ইমেইল সেবা থেকে ত্রুটি এসেছে।'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 502;
    err.code = 'EMAIL_SEND_FAILED';
    throw err;
  }
}

async function sendViaBrevo(options: {
  to: string;
  recipientName?: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY!.trim();
  const rawFrom =
    process.env.EMAIL_FROM?.trim() ||
    process.env.BREVO_SENDER_EMAIL?.trim() ||
    process.env.SMTP_FROM?.trim();

  if (!rawFrom) {
    const err = new Error(
      'Brevo দিয়ে ইমেইল পাঠাতে EMAIL_FROM (যাচাইকৃত প্রেরক ইমেইল) সেটিংস থেকে যুক্ত করুন।'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 503;
    err.code = 'EMAIL_SENDER_NOT_CONFIGURED';
    throw err;
  }

  const sender = parseFromHeader(rawFrom);
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: options.to, name: options.recipientName || options.to }],
      subject: options.subject,
      htmlContent: options.html,
      textContent: options.text,
    }),
  });

  if (!res.ok) {
    const err = new Error(
      'Brevo ইমেইল পাঠাতে ব্যর্থ হয়েছে। API key ও যাচাইকৃত sender ইমেইল পরীক্ষা করুন।'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 502;
    err.code = 'EMAIL_SEND_FAILED';
    throw err;
  }
}

async function sendViaSmtp(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    `Academia <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  });
}

export async function sendOtpEmail(options: {
  to: string;
  otpCode: string;
  purpose: OtpPurpose;
  recipientName?: string;
}): Promise<void> {
  const status = getEmailProviderStatus();
  if (!status.configured) {
    const err = new Error(
      'কাস্টম OTP ইমেইল সেবা এখনো কনফিগার করা নেই। Brevo (BREVO_API_KEY), Resend (RESEND_API_KEY) অথবা SMTP তথ্য Settings → Secrets-এ যুক্ত করুন। এখনই Firebase ইমেইল যাচাই ও পাসওয়ার্ড রিসেট ব্যবহার করতে পারেন।'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 503;
    err.code = 'EMAIL_PROVIDER_NOT_CONFIGURED';
    throw err;
  }

  const msg = buildOtpMessage(options);

  if (status.provider === 'resend') {
    await sendViaResend({ to: options.to, ...msg });
    return;
  }
  if (status.provider === 'brevo') {
    await sendViaBrevo({ to: options.to, recipientName: options.recipientName, ...msg });
    return;
  }
  await sendViaSmtp({ to: options.to, ...msg });
}
