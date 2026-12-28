import nodemailer, { Transporter } from 'nodemailer';
import { prisma } from '../config/db';
import {
  propertyPublishedTemplate,
  adminPropertyPublishedTemplate,
  passwordResetRequestTemplate,
  passwordChangedTemplate,
  testDiagnosticTemplate,
} from '../templates/emailTemplates';

export type EmailTransportProvider = 'brevo_https' | 'resend_https' | 'smtp' | 'none';

export interface EmailServiceDiagnostics {
  configured: boolean;
  provider: EmailTransportProvider;
  host: string;
  port: number;
  secure: boolean;
  fromConfigured: boolean;
  userConfigured: boolean;
  adminEmailConfigured: boolean;
  httpsProviderConfigured: boolean;
  frontendUrl: string;
}

export interface SendEmailResult {
  sent: boolean;
  skippedDuplicate?: boolean;
  messageId?: string;
  error?: string;
  logId?: string;
}

function getFrontendBaseUrl(): string {
  const raw = (process.env.FRONTEND_URL || '').split(',')[0].trim();
  if (raw) return raw.replace(/\/$/, '');
  return process.env.NODE_ENV === 'production'
    ? 'https://homerental-8s7o.vercel.app'
    : 'http://localhost:5173';
}

function isRealValue(v?: string): boolean {
  if (!v) return false;
  const trimmed = v.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return !lower.startsWith('your_') && !lower.includes('example_placeholder');
}

function isSmtpConfigured(): boolean {
  return Boolean(
    isRealValue(process.env.EMAIL_HOST) &&
      isRealValue(process.env.EMAIL_USER) &&
      isRealValue(process.env.EMAIL_PASSWORD)
  );
}

export function getActiveEmailProvider(): EmailTransportProvider {
  if (isRealValue(process.env.RESEND_API_KEY)) return 'resend_https';
  if (isRealValue(process.env.BREVO_API_KEY)) return 'brevo_https';
  if (isSmtpConfigured()) return 'smtp';
  return 'none';
}

export function isEmailConfigured(): boolean {
  return getActiveEmailProvider() !== 'none';
}

export function getEmailServiceDiagnostics(): EmailServiceDiagnostics {
  const provider = getActiveEmailProvider();
  const host = process.env.EMAIL_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.EMAIL_PORT || 587);
  const secure = port === 465;

  return {
    configured: provider !== 'none',
    provider,
    host,
    port,
    secure,
    fromConfigured: isRealValue(process.env.EMAIL_FROM || process.env.EMAIL_USER),
    userConfigured: isRealValue(process.env.EMAIL_USER),
    adminEmailConfigured: isRealValue(process.env.ADMIN_EMAIL),
    httpsProviderConfigured: provider === 'brevo_https' || provider === 'resend_https',
    frontendUrl: getFrontendBaseUrl(),
  };
}

let cachedTransporter: Transporter | null = null;
let cachedConfigKey = '';

function getTransporter(): Transporter | null {
  if (!isSmtpConfigured()) return null;

  const host = process.env.EMAIL_HOST!.trim();
  const port = Number(process.env.EMAIL_PORT || 587);
  const user = process.env.EMAIL_USER!.trim();
  const pass = process.env.EMAIL_PASSWORD!.trim();
  const configKey = `${host}:${port}:${user}:${pass.length}`;

  if (!cachedTransporter || cachedConfigKey !== configKey) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      family: 4, // Force IPv4 DNS resolution on cloud containers without IPv6 egress
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    } as any);
    cachedConfigKey = configKey;
  }

  return cachedTransporter;
}

function parseFromIdentity(): { name: string; email: string; formatted: string } {
  const rawFrom = isRealValue(process.env.EMAIL_FROM) ? process.env.EMAIL_FROM!.trim() : '';
  const userEmail = isRealValue(process.env.EMAIL_USER) ? process.env.EMAIL_USER!.trim() : '';

  if (rawFrom) {
    const match = rawFrom.match(/^(?:"?([^"<]+)"?\s*)?<([^>]+)>$/);
    if (match) {
      return {
        name: (match[1] || 'HomeFinder').trim(),
        email: match[2].trim(),
        formatted: rawFrom,
      };
    }
    if (rawFrom.includes('@')) {
      return { name: 'HomeFinder', email: rawFrom, formatted: `"HomeFinder" <${rawFrom}>` };
    }
  }

  if (userEmail) {
    return { name: 'HomeFinder', email: userEmail, formatted: `"HomeFinder" <${userEmail}>` };
  }

  return {
    name: 'HomeFinder',
    email: 'noreply@homefinder.local',
    formatted: 'HomeFinder <noreply@homefinder.local>',
  };
}

function formatSmtpFailureMessage(rawMsg: string): string {
  const lower = rawMsg.toLowerCase();
  if (lower.includes('timeout') || lower.includes('etimedout')) {
    return `${rawMsg}. Render Free Web Services block outbound SMTP ports 25, 465, and 587; set BREVO_API_KEY or RESEND_API_KEY in Render env vars to send over HTTPS port 443, or upgrade to a paid Render instance.`;
  }
  return rawMsg;
}

async function sendViaBrevoHttps(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ messageId?: string }> {
  const apiKey = process.env.BREVO_API_KEY!.trim();
  const sender = parseFromIdentity();

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { name: sender.name, email: sender.email },
      to: [{ email: params.to }],
      subject: params.subject,
      htmlContent: params.html,
      textContent: params.text,
    }),
  });

  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.message || `Brevo HTTPS API error (HTTP ${res.status})`);
  }
  return { messageId: body?.messageId };
}

const PUBLIC_CONSUMER_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
]);

function resolveResendSender(): { from: string; replyTo?: string; isOnboarding: boolean } {
  const explicitResendFrom = isRealValue(process.env.RESEND_FROM_EMAIL)
    ? process.env.RESEND_FROM_EMAIL!.trim()
    : '';
  const fallbackIdentity = parseFromIdentity();

  if (explicitResendFrom) {
    return {
      from: explicitResendFrom.includes('@') ? explicitResendFrom : `HomeFinder <onboarding@resend.dev>`,
      replyTo: fallbackIdentity.email.includes('@') && !fallbackIdentity.email.endsWith('.local')
        ? fallbackIdentity.email
        : undefined,
      isOnboarding: explicitResendFrom.toLowerCase().includes('onboarding@resend.dev'),
    };
  }

  const domain = (fallbackIdentity.email.split('@')[1] || '').toLowerCase();
  if (domain && !domain.endsWith('.local') && !PUBLIC_CONSUMER_DOMAINS.has(domain)) {
    return {
      from: fallbackIdentity.formatted,
      isOnboarding: domain === 'resend.dev',
    };
  }

  // Consumer domains (e.g. gmail.com) are rejected by Resend unless custom domain is verified;
  // fall back safely to Resend's onboarding sender with reply_to pointing to the configured contact email.
  return {
    from: 'HomeFinder <onboarding@resend.dev>',
    replyTo:
      fallbackIdentity.email.includes('@') && !fallbackIdentity.email.endsWith('.local')
        ? fallbackIdentity.email
        : undefined,
    isOnboarding: true,
  };
}

async function sendViaResendHttps(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ messageId?: string }> {
  const apiKey = process.env.RESEND_API_KEY!.trim();
  const sender = resolveResendSender();

  const payload: Record<string, any> = {
    from: sender.from,
    to: [params.to],
    subject: params.subject,
    html: params.html,
    text: params.text,
  };
  if (sender.replyTo) {
    payload.reply_to = sender.replyTo;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.message || `Resend HTTPS API error (HTTP ${res.status})`);
  }
  return { messageId: body?.id };
}

export async function verifySmtpConnection(): Promise<{
  configured: boolean;
  verified: boolean;
  provider: EmailTransportProvider;
  host: string;
  port: number;
  message: string;
}> {
  const diag = getEmailServiceDiagnostics();

  if (diag.provider === 'brevo_https') {
    try {
      const res = await fetch('https://api.brevo.com/v3/account', {
        headers: { accept: 'application/json', 'api-key': process.env.BREVO_API_KEY!.trim() },
      });
      if (res.ok) {
        return {
          configured: true,
          verified: true,
          provider: 'brevo_https',
          host: 'api.brevo.com',
          port: 443,
          message: 'Brevo HTTPS email API verified (port 443).',
        };
      }
      const errBody: any = await res.json().catch(() => ({}));
      return {
        configured: true,
        verified: false,
        provider: 'brevo_https',
        host: 'api.brevo.com',
        port: 443,
        message: errBody?.message || `Brevo API verification failed (HTTP ${res.status}).`,
      };
    } catch (err: any) {
      return {
        configured: true,
        verified: false,
        provider: 'brevo_https',
        host: 'api.brevo.com',
        port: 443,
        message: err?.message || 'Failed to reach Brevo HTTPS API.',
      };
    }
  }

  if (diag.provider === 'resend_https') {
    const sender = resolveResendSender();
    try {
      const res = await fetch('https://api.resend.com/domains', {
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        },
      });

      if (res.status === 401) {
        return {
          configured: true,
          verified: false,
          provider: 'resend_https',
          host: 'api.resend.com',
          port: 443,
          message: 'Resend API key is invalid or unauthorized.',
        };
      }

      if (res.ok || res.status === 403) {
        return {
          configured: true,
          verified: true,
          provider: 'resend_https',
          host: 'api.resend.com',
          port: 443,
          message: sender.isOnboarding
            ? 'Resend HTTPS API active (port 443) using onboarding@resend.dev; set RESEND_FROM_EMAIL to a verified domain to email all users.'
            : `Resend HTTPS API verified (port 443) sending from ${sender.from}.`,
        };
      }

      const errBody: any = await res.json().catch(() => ({}));
      return {
        configured: true,
        verified: false,
        provider: 'resend_https',
        host: 'api.resend.com',
        port: 443,
        message: errBody?.message || `Resend API check returned HTTP ${res.status}.`,
      };
    } catch (err: any) {
      return {
        configured: true,
        verified: false,
        provider: 'resend_https',
        host: 'api.resend.com',
        port: 443,
        message: err?.message || 'Failed to reach Resend HTTPS API.',
      };
    }
  }

  if (!diag.configured) {
    return {
      configured: false,
      verified: false,
      provider: 'none',
      host: diag.host,
      port: diag.port,
      message:
        'Email delivery not configured (set BREVO_API_KEY / RESEND_API_KEY for Render Free Tier HTTPS delivery, or EMAIL_HOST/EMAIL_USER/EMAIL_PASSWORD for SMTP).',
    };
  }

  const transporter = getTransporter();
  if (!transporter) {
    return {
      configured: false,
      verified: false,
      provider: 'smtp',
      host: diag.host,
      port: diag.port,
      message: 'Failed to create SMTP transporter.',
    };
  }

  try {
    await transporter.verify();
    return {
      configured: true,
      verified: true,
      provider: 'smtp',
      host: diag.host,
      port: diag.port,
      message: `SMTP connection verified (${diag.host}:${diag.port}).`,
    };
  } catch (err: any) {
    return {
      configured: true,
      verified: false,
      provider: 'smtp',
      host: diag.host,
      port: diag.port,
      message: formatSmtpFailureMessage(err?.message || 'SMTP verification failed'),
    };
  }
}

export async function sendEmailWithLog(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateKey: string;
  userId?: string;
  propertyId?: string;
  dedupePerProperty?: boolean;
}): Promise<SendEmailResult> {
  const recipientEmail = params.to.trim().toLowerCase();

  if (params.dedupePerProperty && params.propertyId) {
    const existingSent = await prisma.emailLog.findFirst({
      where: {
        templateKey: params.templateKey,
        propertyId: params.propertyId,
        status: 'SENT',
      },
      select: { id: true, messageId: true },
    });

    if (existingSent) {
      return {
        sent: false,
        skippedDuplicate: true,
        messageId: existingSent.messageId || undefined,
        logId: existingSent.id,
      };
    }
  }

  const logEntry = await prisma.emailLog.create({
    data: {
      recipientEmail,
      userId: params.userId || null,
      propertyId: params.propertyId || null,
      templateKey: params.templateKey,
      subject: params.subject,
      status: 'PENDING',
      attemptCount: 1,
    },
  });

  const provider = getActiveEmailProvider();
  if (provider === 'none') {
    const errMsg = 'Email transport is not configured (BREVO_API_KEY, RESEND_API_KEY, or SMTP credentials missing).';
    await prisma.emailLog.update({
      where: { id: logEntry.id },
      data: { status: 'FAILED', errorMessage: errMsg },
    });
    console.warn(`[EmailService] Skipped sending "${params.templateKey}" to ${recipientEmail}: ${errMsg}`);
    return { sent: false, error: errMsg, logId: logEntry.id };
  }

  try {
    let info: { messageId?: string } = {};

    if (provider === 'brevo_https') {
      info = await sendViaBrevoHttps({
        to: recipientEmail,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
    } else if (provider === 'resend_https') {
      info = await sendViaResendHttps({
        to: recipientEmail,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
    } else {
      const transporter = getTransporter();
      if (!transporter) throw new Error('SMTP transporter unavailable.');
      const sender = parseFromIdentity();
      info = await transporter.sendMail({
        from: sender.formatted,
        to: recipientEmail,
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
    }

    await prisma.emailLog.update({
      where: { id: logEntry.id },
      data: {
        status: 'SENT',
        messageId: info.messageId || null,
        sentAt: new Date(),
        errorMessage: null,
      },
    });

    return {
      sent: true,
      messageId: info.messageId,
      logId: logEntry.id,
    };
  } catch (error: any) {
    const rawMsg = error?.message || 'Unknown email delivery error';
    const safeError = provider === 'smtp' ? formatSmtpFailureMessage(rawMsg) : rawMsg;
    await prisma.emailLog.update({
      where: { id: logEntry.id },
      data: {
        status: 'FAILED',
        errorMessage: safeError.slice(0, 1000),
      },
    });
    console.error(`[EmailService] Failed sending "${params.templateKey}" (${provider}) to ${recipientEmail}: ${safeError}`);
    return {
      sent: false,
      error: safeError,
      logId: logEntry.id,
    };
  }
}

export async function sendPropertyPublishedEmail(params: {
  ownerEmail: string;
  ownerName: string;
  userId: string;
  propertyId: string;
  title: string;
  locationText: string;
  monthlyRent: number | string;
  propertyType: string;
  statusLabel: string;
}): Promise<SendEmailResult> {
  const frontendUrl = getFrontendBaseUrl();
  const tpl = propertyPublishedTemplate({
    frontendUrl,
    ownerName: params.ownerName,
    propertyId: params.propertyId,
    title: params.title,
    locationText: params.locationText,
    monthlyRent: params.monthlyRent,
    propertyType: params.propertyType,
    statusLabel: params.statusLabel,
  });

  const ownerResult = await sendEmailWithLog({
    to: params.ownerEmail,
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    templateKey: 'PROPERTY_PUBLISHED',
    userId: params.userId,
    propertyId: params.propertyId,
    dedupePerProperty: true,
  });

  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  if (adminEmail && isRealValue(adminEmail) && adminEmail.toLowerCase() !== params.ownerEmail.toLowerCase()) {
    const adminTpl = adminPropertyPublishedTemplate({
      frontendUrl,
      ownerName: params.ownerName,
      ownerEmail: params.ownerEmail,
      propertyId: params.propertyId,
      title: params.title,
      locationText: params.locationText,
      monthlyRent: params.monthlyRent,
      propertyType: params.propertyType,
      statusLabel: params.statusLabel,
    });

    await sendEmailWithLog({
      to: adminEmail,
      subject: adminTpl.subject,
      html: adminTpl.html,
      text: adminTpl.text,
      templateKey: 'ADMIN_PROPERTY_PUBLISHED',
      propertyId: params.propertyId,
      dedupePerProperty: true,
    });
  }

  return ownerResult;
}

export async function sendPasswordResetEmail(params: {
  userId: string;
  email: string;
  userName: string;
  resetUrl: string;
  expiryMinutes?: number;
}): Promise<SendEmailResult> {
  const frontendUrl = getFrontendBaseUrl();
  const tpl = passwordResetRequestTemplate({
    frontendUrl,
    userName: params.userName,
    resetUrl: params.resetUrl,
    expiryMinutes: params.expiryMinutes ?? 60,
  });

  return sendEmailWithLog({
    to: params.email,
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    templateKey: 'PASSWORD_RESET_REQUEST',
    userId: params.userId,
  });
}

export async function sendPasswordChangedEmail(params: {
  userId: string;
  email: string;
  userName: string;
}): Promise<SendEmailResult> {
  const frontendUrl = getFrontendBaseUrl();
  const changedAtLabel = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const tpl = passwordChangedTemplate({
    frontendUrl,
    userName: params.userName,
    changedAtLabel,
  });

  return sendEmailWithLog({
    to: params.email,
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    templateKey: 'PASSWORD_CHANGED',
    userId: params.userId,
  });
}

export async function sendAdminTestEmail(recipientEmail: string): Promise<SendEmailResult> {
  const frontendUrl = getFrontendBaseUrl();
  const tpl = testDiagnosticTemplate({
    frontendUrl,
    adminEmail: recipientEmail,
  });

  return sendEmailWithLog({
    to: recipientEmail,
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    templateKey: 'ADMIN_SMTP_TEST',
  });
}

export function _resetEmailTransporterForTest(): void {
  cachedTransporter = null;
  cachedConfigKey = '';
}
