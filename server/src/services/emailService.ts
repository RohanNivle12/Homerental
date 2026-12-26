import nodemailer, { Transporter } from 'nodemailer';
import { prisma } from '../config/db';
import {
  propertyPublishedTemplate,
  adminPropertyPublishedTemplate,
  passwordResetRequestTemplate,
  passwordChangedTemplate,
  testDiagnosticTemplate,
} from '../templates/emailTemplates';

export interface EmailServiceDiagnostics {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  fromConfigured: boolean;
  userConfigured: boolean;
  adminEmailConfigured: boolean;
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

export function isEmailConfigured(): boolean {
  return Boolean(
    isRealValue(process.env.EMAIL_HOST) &&
      isRealValue(process.env.EMAIL_USER) &&
      isRealValue(process.env.EMAIL_PASSWORD)
  );
}

export function getEmailServiceDiagnostics(): EmailServiceDiagnostics {
  const host = process.env.EMAIL_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.EMAIL_PORT || 587);
  const secure = port === 465;

  return {
    configured: isEmailConfigured(),
    host,
    port,
    secure,
    fromConfigured: isRealValue(process.env.EMAIL_FROM || process.env.EMAIL_USER),
    userConfigured: isRealValue(process.env.EMAIL_USER),
    adminEmailConfigured: isRealValue(process.env.ADMIN_EMAIL),
    frontendUrl: getFrontendBaseUrl(),
  };
}

let cachedTransporter: Transporter | null = null;
let cachedConfigKey = '';

function getTransporter(): Transporter | null {
  if (!isEmailConfigured()) return null;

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
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    cachedConfigKey = configKey;
  }

  return cachedTransporter;
}

function getFromAddress(): string {
  const fromEnv = process.env.EMAIL_FROM?.trim();
  const userEnv = process.env.EMAIL_USER?.trim();
  if (fromEnv && isRealValue(fromEnv)) return fromEnv;
  if (userEnv && isRealValue(userEnv)) return `"HomeFinder" <${userEnv}>`;
  return 'HomeFinder <noreply@homefinder.local>';
}

export async function verifySmtpConnection(): Promise<{
  configured: boolean;
  verified: boolean;
  host: string;
  port: number;
  message: string;
}> {
  const diag = getEmailServiceDiagnostics();
  if (!diag.configured) {
    return {
      configured: false,
      verified: false,
      host: diag.host,
      port: diag.port,
      message: 'SMTP credentials (EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD) are not configured.',
    };
  }

  const transporter = getTransporter();
  if (!transporter) {
    return {
      configured: false,
      verified: false,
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
      host: diag.host,
      port: diag.port,
      message: `SMTP connection verified (${diag.host}:${diag.port}).`,
    };
  } catch (err: any) {
    return {
      configured: true,
      verified: false,
      host: diag.host,
      port: diag.port,
      message: err?.message || 'SMTP verification failed.',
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

  // Deduplication safeguard for property publication notices (prevents edits/retries from resending)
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

  const transporter = getTransporter();
  if (!transporter) {
    const errMsg = 'SMTP is not configured (EMAIL_HOST/EMAIL_USER/EMAIL_PASSWORD missing).';
    await prisma.emailLog.update({
      where: { id: logEntry.id },
      data: { status: 'FAILED', errorMessage: errMsg },
    });
    console.warn(`[EmailService] Skipped sending "${params.templateKey}" to ${recipientEmail}: ${errMsg}`);
    return { sent: false, error: errMsg, logId: logEntry.id };
  }

  try {
    const info = await transporter.sendMail({
      from: getFromAddress(),
      to: recipientEmail,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });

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
    const safeError = error?.message || 'Unknown SMTP send error';
    await prisma.emailLog.update({
      where: { id: logEntry.id },
      data: {
        status: 'FAILED',
        errorMessage: safeError.slice(0, 1000),
      },
    });
    console.error(`[EmailService] Failed sending "${params.templateKey}" to ${recipientEmail}: ${safeError}`);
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

  // Optionally notify Admin if ADMIN_EMAIL is configured and differs from owner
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

/** Testing helper: allows resetting cached transporter between tests */
export function _resetEmailTransporterForTest(): void {
  cachedTransporter = null;
  cachedConfigKey = '';
}
