const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');

let transporter = null;

function getTransporter() {
  if (!transporter) {
    const host = process.env.SMTP_HOST || 'smtp.hostinger.com';
    const port = Number(process.env.SMTP_PORT || 465);
    const secure = process.env.SMTP_SECURE === 'false' ? false : true;
    const user = process.env.SMTP_USER || 'aditi@surfsyncinfotech.in';
    const pass = process.env.SMTP_PASS || 'Aditi@surfsync2024';

    transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
  }
  return transporter;
}

/**
 * Send quotation email with optional PDF attachment
 */
async function sendQuotationEmail({ to, subject, body, pdfUrl, pdfFilename }) {
  if (!to) {
    throw new Error('Recipient email is required');
  }
  if (!subject) {
    throw new Error('Email subject is required');
  }

  const from = process.env.SMTP_FROM || `"SurfSync Infotech Pvt. Ltd." <${process.env.SMTP_USER || 'aditi@surfsyncinfotech.in'}>`;
  const mailOptions = {
    from,
    to,
    subject,
    text: body,
    html: `<div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #2d3748; white-space: pre-wrap;">${body}</div>`,
    attachments: [],
  };

  // If a quotation PDF is attached, attach it directly from the local disk
  if (pdfUrl) {
    const relativePart = pdfUrl.replace(/^\/uploads\//, '');
    const absolutePath = path.resolve(__dirname, '../../uploads', relativePart);
    if (fs.existsSync(absolutePath)) {
      mailOptions.attachments.push({
        filename: pdfFilename || path.basename(absolutePath),
        path: absolutePath,
      });
    }
  }

  const transport = getTransporter();
  const info = await transport.sendMail(mailOptions);
  return info;
}

function money(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(n || 0));
}

/**
 * Send Company Onboarding & Initial Invoice Email
 * Dispatched immediately upon company creation
 */
async function sendCompanyOnboardingEmail({
  to,
  companyName,
  adminName,
  adminEmail,
  adminPassword,
  planName = 'Starter Plan',
  durationMonths = 1,
  invoiceNumber,
  subtotal = 0,
  gstAmount = 0,
  totalAmount = 0,
  dueDate,
  loginUrl,
}) {
  if (!to) throw new Error('Recipient email is required');

  const from = process.env.SMTP_FROM || `"PatronPing Billing" <${process.env.SMTP_USER || 'aditi@surfsyncinfotech.in'}>`;
  const subject = `Welcome to PatronPing – Account Credentials & Invoice ${invoiceNumber}`;

  const html = `
    <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 640px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden; color: #1E293B;">
      <div style="background-color: #0F172A; padding: 24px 32px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">PatronPing</h1>
        <p style="margin: 4px 0 0 0; font-size: 13px; color: #94A3B8;">Official Sales CRM & Meta Cloud WhatsApp Hub</p>
      </div>

      <div style="padding: 32px;">
        <h2 style="font-size: 18px; font-weight: 800; color: #0F172A; margin: 0 0 12px 0;">
          Welcome aboard, ${companyName}!
        </h2>
        <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 20px 0;">
          Your PatronPing organization workspace has been provisioned successfully with the <strong>${planName}</strong> (${durationMonths} ${durationMonths === 1 ? 'Month' : 'Months'}).
          Below are your Company Admin Portal login credentials and generated Tax Invoice details.
        </p>

        <!-- Credentials Box -->
        <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 18px 20px; margin-bottom: 24px;">
          <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #07A96A; margin: 0 0 10px 0;">
            Company Admin Credentials
          </h3>
          <table style="width: 100%; font-size: 13.5px; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; color: #64748B; width: 140px;">Admin Name:</td>
              <td style="padding: 4px 0; font-weight: 700; color: #0F172A;">${adminName}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748B;">Login Email:</td>
              <td style="padding: 4px 0; font-weight: 700; color: #0F172A;">${adminEmail}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748B;">Admin Password:</td>
              <td style="padding: 4px 0; font-weight: 700; color: #0F172A; font-family: monospace; font-size: 14px;">${adminPassword}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748B;">Login URL:</td>
              <td style="padding: 4px 0;"><a href="${loginUrl}" style="color: #07A96A; font-weight: 700; text-decoration: underline;">${loginUrl}</a></td>
            </tr>
          </table>
        </div>

        <!-- Invoice Breakdown Box -->
        <div style="background-color: #FFFDF5; border: 1px solid #FDE68A; border-radius: 8px; padding: 18px 20px; margin-bottom: 24px;">
          <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #D97706; margin: 0 0 10px 0;">
            Generated Tax Invoice Summary (${invoiceNumber})
          </h3>
          <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; color: #78350F;">Plan & Duration:</td>
              <td style="padding: 4px 0; font-weight: 700; text-align: right; color: #0F172A;">${planName} · ${durationMonths} Months</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #78350F;">Subtotal (Net):</td>
              <td style="padding: 4px 0; font-weight: 700; text-align: right; color: #0F172A;">${money(subtotal)}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #78350F;">GST (18%):</td>
              <td style="padding: 4px 0; font-weight: 700; text-align: right; color: #0F172A;">${money(gstAmount)}</td>
            </tr>
            <tr style="border-top: 1px solid #FDE68A;">
              <td style="padding: 8px 0 4px; font-weight: 800; font-size: 15px; color: #78350F;">Total Payable:</td>
              <td style="padding: 8px 0 4px; font-weight: 900; font-size: 16px; text-align: right; color: #07A96A;">${money(totalAmount)}</td>
            </tr>
            <tr>
              <td style="padding: 2px 0; color: #78350F; font-size: 12px;">Payment Due Date:</td>
              <td style="padding: 2px 0; font-weight: 700; font-size: 12px; text-align: right; color: #0F172A;">${dueDate}</td>
            </tr>
          </table>
        </div>

        <div style="text-align: center; margin: 28px 0 10px;">
          <a href="${loginUrl}" style="display: inline-block; padding: 12px 28px; background-color: #07A96A; color: #FFFFFF; font-weight: 800; font-size: 14px; text-decoration: none; border-radius: 8px; box-shadow: 0 2px 4px rgba(7, 169, 106, 0.2);">
            Sign In to Company Portal →
          </a>
        </div>
      </div>

      <div style="background-color: #F8FAFC; border-top: 1px solid #E2E8F0; padding: 16px 32px; font-size: 11.5px; color: #94A3B8; text-align: center;">
        PatronPing is an official Meta Cloud WABA Service Provider & AI Sales CRM operated by SurfSync Infotech Pvt. Ltd.<br/>
        For any billing inquiries, reply to this email or contact support@patronping.com.
      </div>
    </div>
  `;

  const transport = getTransporter();
  return transport.sendMail({ from, to, subject, html });
}

/**
 * Send Subscription Expiry Reminder Email (7 days before expiry)
 */
async function sendSubscriptionPreExpiryReminder({ to, companyName, planName, expiryDate, invoicesUrl }) {
  if (!to) throw new Error('Recipient email is required');

  const from = process.env.SMTP_FROM || `"PatronPing Billing" <${process.env.SMTP_USER || 'aditi@surfsyncinfotech.in'}>`;
  const subject = `Upcoming Subscription Expiry Reminder – ${companyName}`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden; color: #1E293B;">
      <div style="background-color: #0F172A; padding: 20px 28px; color: #FFFFFF;">
        <h2 style="margin: 0; font-size: 18px; font-weight: 800;">PatronPing Subscription Reminder</h2>
      </div>
      <div style="padding: 28px;">
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          Dear <strong>${companyName}</strong> Team,
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          This is a friendly reminder that your current subscription for <strong>${planName}</strong> is approaching its expiry date on <strong>${expiryDate}</strong> (in 7 days).
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          To ensure continuous access to your Sales CRM, WhatsApp campaigns, and automated voice agents without interruption, please review and settle your upcoming invoice.
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <a href="${invoicesUrl}" style="display: inline-block; padding: 12px 24px; background-color: #07A96A; color: #FFFFFF; font-weight: 700; font-size: 13.5px; text-decoration: none; border-radius: 8px;">
            View Invoices & Renew →
          </a>
        </div>
      </div>
    </div>
  `;

  const transport = getTransporter();
  return transport.sendMail({ from, to, subject, html });
}

/**
 * Send Post-Trial Expiry Follow-up Email (Day 5, 7, 15, 30)
 */
async function sendTrialFollowupEmail({ to, companyName, reminderNumber, daysAfterExpiry, plansUrl }) {
  if (!to) throw new Error('Recipient email is required');

  const from = process.env.SMTP_FROM || `"PatronPing Customer Success" <${process.env.SMTP_USER || 'aditi@surfsyncinfotech.in'}>`;
  const subject = `Your PatronPing Trial Expired – Reactivate Your AI Sales Suite (Follow-up #${reminderNumber})`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden; color: #1E293B;">
      <div style="background-color: #0F172A; padding: 20px 28px; color: #FFFFFF;">
        <h2 style="margin: 0; font-size: 18px; font-weight: 800;">PatronPing Trial Update</h2>
      </div>
      <div style="padding: 28px;">
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          Hello ${companyName},
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          It has been <strong>${daysAfterExpiry} days</strong> since your PatronPing free trial concluded.
          Your sales team, configured WhatsApp templates, and customer leads are safely preserved and waiting for you.
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          Upgrade to our <strong>Starter Plan</strong> (₹3,999/mo) or <strong>Growth Plan</strong> (₹11,999 for 4 months) to immediately restore full access for your sales reps and resume automated outreach.
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <a href="${plansUrl}" style="display: inline-block; padding: 12px 24px; background-color: #07A96A; color: #FFFFFF; font-weight: 700; font-size: 13.5px; text-decoration: none; border-radius: 8px;">
            Choose a Plan & Reactivate →
          </a>
        </div>
      </div>
    </div>
  `;

  const transport = getTransporter();
  return transport.sendMail({ from, to, subject, html });
}

module.exports = {
  getTransporter,
  sendQuotationEmail,
  sendCompanyOnboardingEmail,
  sendSubscriptionPreExpiryReminder,
  sendTrialFollowupEmail,
};
