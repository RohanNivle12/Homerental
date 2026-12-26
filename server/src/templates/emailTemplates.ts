export interface EmailTemplateOutput {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amount: number | string): string {
  const numeric = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (!Number.isFinite(numeric)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

function buildEmailLayout(params: {
  frontendUrl: string;
  preheader: string;
  badgeText: string;
  heading: string;
  bodyHtml: string;
}): string {
  const cleanFrontendUrl = params.frontendUrl.replace(/\/$/, '');
  const logoUrl = `${cleanFrontendUrl}/images/homefinder-logo.png`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          <!-- Header -->
          <tr>
            <td style="background-color:#0f172a;padding:24px 28px;border-bottom:4px solid #0d9488;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" style="vertical-align:middle;">
                    <a href="${escapeHtml(cleanFrontendUrl)}" style="text-decoration:none;display:inline-block;background:#ffffff;border-radius:10px;padding:6px 10px;">
                      <img src="${escapeHtml(logoUrl)}" alt="HomeFinder" height="36" style="display:block;height:36px;width:auto;border:0;" />
                    </a>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;background-color:#0d9488;color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;padding:6px 12px;border-radius:999px;">
                      ${escapeHtml(params.badgeText)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Body -->
          <tr>
            <td style="padding:32px 28px 24px 28px;">
              <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;color:#0f172a;font-weight:800;">
                ${escapeHtml(params.heading)}
              </h1>
              ${params.bodyHtml}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;padding:20px 28px;border-top:1px solid #e2e8f0;">
              <p style="margin:0 0 6px 0;font-size:12px;color:#475569;font-weight:600;">
                HomeFinder Rental Platform — Zero-Brokerage Property Discovery Across India
              </p>
              <p style="margin:0;font-size:11px;color:#64748b;line-height:1.5;">
                You received this automated message regarding activity on your HomeFinder account at
                <a href="${escapeHtml(cleanFrontendUrl)}" style="color:#0d9488;text-decoration:none;">${escapeHtml(cleanFrontendUrl)}</a>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function propertyPublishedTemplate(params: {
  frontendUrl: string;
  ownerName: string;
  propertyId: string;
  title: string;
  locationText: string;
  monthlyRent: number | string;
  propertyType: string;
  statusLabel: string;
}): EmailTemplateOutput {
  const cleanUrl = params.frontendUrl.replace(/\/$/, '');
  const manageUrl = `${cleanUrl}/properties/${params.propertyId}`;
  const dashboardUrl = `${cleanUrl}/dashboard/owner`;
  const rentFormatted = `${formatInr(params.monthlyRent)} / month`;
  const subject = `Your HomeFinder property is live: ${params.title}`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
      Hi <strong>${escapeHtml(params.ownerName)}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#334155;">
      Great news! Your rental property has been published and saved to HomeFinder. Tenants across India can now discover your listing in Explore Rentals.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #f59e0b;border-radius:12px;margin-bottom:24px;">
      <tr>
        <td style="padding:18px 20px;">
          <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:10px;">${escapeHtml(params.title)}</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="4" border="0" style="font-size:13px;color:#334155;">
            <tr><td style="width:130px;color:#64748b;font-weight:600;">Location:</td><td style="font-weight:600;color:#0f172a;">${escapeHtml(params.locationText)}</td></tr>
            <tr><td style="color:#64748b;font-weight:600;">Monthly Rent:</td><td style="font-weight:700;color:#0d9488;">${escapeHtml(rentFormatted)}</td></tr>
            <tr><td style="color:#64748b;font-weight:600;">Property Type:</td><td style="font-weight:600;color:#0f172a;">${escapeHtml(params.propertyType.replace(/_/g, ' '))}</td></tr>
            <tr><td style="color:#64748b;font-weight:600;">Listing Status:</td><td><span style="display:inline-block;background:#dcfce7;color:#166534;font-weight:700;font-size:11px;padding:2px 8px;border-radius:6px;">${escapeHtml(params.statusLabel)}</span></td></tr>
          </table>
        </td>
      </tr>
    </table>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:16px;">
      <tr>
        <td style="padding-right:10px;">
          <a href="${escapeHtml(manageUrl)}" style="display:inline-block;background-color:#0d9488;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px;">
            View Live Listing
          </a>
        </td>
        <td>
          <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:10px;">
            Manage Properties
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = buildEmailLayout({
    frontendUrl: cleanUrl,
    preheader: `${params.title} is now ${params.statusLabel} at ${rentFormatted}`,
    badgeText: 'Listing Published',
    heading: 'Your Property Is Now Live on HomeFinder',
    bodyHtml,
  });

  const text = [
    `Hi ${params.ownerName},`,
    '',
    'Your HomeFinder rental property has been published and is live.',
    '',
    `Title: ${params.title}`,
    `Location: ${params.locationText}`,
    `Monthly Rent: ${rentFormatted}`,
    `Property Type: ${params.propertyType.replace(/_/g, ' ')}`,
    `Status: ${params.statusLabel}`,
    '',
    `View Listing: ${manageUrl}`,
    `Owner Dashboard: ${dashboardUrl}`,
  ].join('\n');

  return { subject, html, text };
}

export function adminPropertyPublishedTemplate(params: {
  frontendUrl: string;
  ownerName: string;
  ownerEmail: string;
  propertyId: string;
  title: string;
  locationText: string;
  monthlyRent: number | string;
  propertyType: string;
  statusLabel: string;
}): EmailTemplateOutput {
  const cleanUrl = params.frontendUrl.replace(/\/$/, '');
  const adminUrl = `${cleanUrl}/dashboard/admin?tab=properties`;
  const rentFormatted = `${formatInr(params.monthlyRent)} / month`;
  const subject = `[HomeFinder Admin] New Property Published: ${params.title}`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      A property listing was just published on HomeFinder:
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:20px;">
      <tr>
        <td style="padding:16px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="4" border="0" style="font-size:13px;color:#334155;">
            <tr><td style="width:130px;color:#64748b;font-weight:600;">Property:</td><td style="font-weight:700;color:#0f172a;">${escapeHtml(params.title)}</td></tr>
            <tr><td style="color:#64748b;font-weight:600;">Owner:</td><td>${escapeHtml(params.ownerName)} (${escapeHtml(params.ownerEmail)})</td></tr>
            <tr><td style="color:#64748b;font-weight:600;">Location:</td><td>${escapeHtml(params.locationText)}</td></tr>
            <tr><td style="color:#64748b;font-weight:600;">Monthly Rent:</td><td style="font-weight:700;color:#0d9488;">${escapeHtml(rentFormatted)}</td></tr>
            <tr><td style="color:#64748b;font-weight:600;">Type / Status:</td><td>${escapeHtml(params.propertyType)} • ${escapeHtml(params.statusLabel)}</td></tr>
          </table>
        </td>
      </tr>
    </table>
    <a href="${escapeHtml(adminUrl)}" style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 20px;border-radius:10px;">
      Open Admin Moderation
    </a>
  `;

  const html = buildEmailLayout({
    frontendUrl: cleanUrl,
    preheader: `New listing published by ${params.ownerName}: ${params.title}`,
    badgeText: 'Admin Alert',
    heading: 'New Property Published on HomeFinder',
    bodyHtml,
  });

  const text = [
    'New Property Published on HomeFinder',
    `Property: ${params.title}`,
    `Owner: ${params.ownerName} (${params.ownerEmail})`,
    `Location: ${params.locationText}`,
    `Monthly Rent: ${rentFormatted}`,
    `Type / Status: ${params.propertyType} / ${params.statusLabel}`,
    `Admin Panel: ${adminUrl}`,
  ].join('\n');

  return { subject, html, text };
}

export function passwordResetRequestTemplate(params: {
  frontendUrl: string;
  userName: string;
  resetUrl: string;
  expiryMinutes: number;
}): EmailTemplateOutput {
  const cleanUrl = params.frontendUrl.replace(/\/$/, '');
  const subject = 'Reset Your HomeFinder Password';

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
      Hi <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#334155;">
      We received a request to reset the password for your HomeFinder account. Click the button below to choose a new password.
    </p>
    <p style="margin:0 0 24px 0;">
      <a href="${escapeHtml(params.resetUrl)}" style="display:inline-block;background-color:#0d9488;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:10px;">
        Reset My Password
      </a>
    </p>
    <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px 16px;margin-bottom:18px;font-size:13px;color:#92400e;">
      <strong>Security notice:</strong> This single-use link expires in <strong>${params.expiryMinutes} minutes</strong>. If you did not request a password reset, you can safely ignore this email—your account remains secure.
    </div>
    <p style="margin:0;font-size:12px;color:#64748b;word-break:break-all;">
      If the button does not work, copy and paste this link into your browser:<br />
      <a href="${escapeHtml(params.resetUrl)}" style="color:#0d9488;">${escapeHtml(params.resetUrl)}</a>
    </p>
  `;

  const html = buildEmailLayout({
    frontendUrl: cleanUrl,
    preheader: `Reset your HomeFinder password within ${params.expiryMinutes} minutes`,
    badgeText: 'Password Reset',
    heading: 'Password Reset Request',
    bodyHtml,
  });

  const text = [
    `Hi ${params.userName},`,
    '',
    'We received a request to reset the password for your HomeFinder account.',
    `Use this single-use link within ${params.expiryMinutes} minutes:`,
    params.resetUrl,
    '',
    'If you did not request this reset, you can safely ignore this email.',
  ].join('\n');

  return { subject, html, text };
}

export function passwordChangedTemplate(params: {
  frontendUrl: string;
  userName: string;
  changedAtLabel: string;
}): EmailTemplateOutput {
  const cleanUrl = params.frontendUrl.replace(/\/$/, '');
  const loginUrl = `${cleanUrl}/login`;
  const subject = 'Your HomeFinder Password Was Updated';

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
      Hi <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
      Your HomeFinder account password was successfully changed on <strong>${escapeHtml(params.changedAtLabel)}</strong>.
    </p>
    <div style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:14px 16px;margin-bottom:20px;font-size:13px;color:#166534;">
      Previously signed-in sessions have been invalidated for your security. If you did not perform this change, please contact support immediately.
    </div>
    <a href="${escapeHtml(loginUrl)}" style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px;">
      Sign In to HomeFinder
    </a>
  `;

  const html = buildEmailLayout({
    frontendUrl: cleanUrl,
    preheader: 'Security alert: your HomeFinder password has been updated.',
    badgeText: 'Security Alert',
    heading: 'Password Successfully Changed',
    bodyHtml,
  });

  const text = [
    `Hi ${params.userName},`,
    '',
    `Your HomeFinder password was changed on ${params.changedAtLabel}.`,
    'If you did not perform this change, please reset your password immediately or contact support.',
    `Sign in: ${loginUrl}`,
  ].join('\n');

  return { subject, html, text };
}

export function testDiagnosticTemplate(params: {
  frontendUrl: string;
  adminEmail: string;
}): EmailTemplateOutput {
  const cleanUrl = params.frontendUrl.replace(/\/$/, '');
  const subject = 'HomeFinder SMTP Diagnostic Test Passed';
  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
      Hello Administrator,
    </p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
      This diagnostic email confirms that HomeFinder's Nodemailer SMTP integration is configured and delivering messages cleanly to <strong>${escapeHtml(params.adminEmail)}</strong>.
    </p>
  `;

  const html = buildEmailLayout({
    frontendUrl: cleanUrl,
    preheader: 'HomeFinder SMTP test message delivered successfully.',
    badgeText: 'SMTP Diagnostic',
    heading: 'Email Delivery Verification',
    bodyHtml,
  });

  const text = `HomeFinder SMTP Diagnostic Test Passed. Recipient: ${params.adminEmail}`;
  return { subject, html, text };
}
