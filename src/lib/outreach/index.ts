import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import nodemailer from 'nodemailer';
import { getAppConfig } from '../config';
import {
  addToSuppressionList,
  getEmailById,
  getLeadById,
  getPrototypeByLeadId,
  isSuppressed,
  listEmails,
  listEmailsByLeadId,
  logActivity,
  updateLead,
  upsertEmail,
} from '../db';
import type { EmailComplianceChecks, EmailRecord, Lead, Prototype, ReplyStatus } from '../types';

export function addBusinessDays(start: Date, businessDays: number): Date {
  const result = new Date(start.getTime());
  let added = 0;
  while (added < businessDays) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }
  return result;
}

export function createUnsubscribeToken(email: string): string {
  const cfg = getAppConfig();
  return crypto
    .createHmac('sha256', cfg.unsubscribeSecret)
    .update(email.trim().toLowerCase())
    .digest('hex')
    .slice(0, 24);
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  const expected = createUnsubscribeToken(email);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token.padEnd(expected.length).slice(0, expected.length))) && token === expected;
}

export function buildUnsubscribeUrl(email: string | null): string {
  const cfg = getAppConfig();
  if (!email) return `${cfg.appBaseUrl}/unsubscribe`;
  const token = createUnsubscribeToken(email);
  return `${cfg.appBaseUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
}

export function countCoreEmailWords(body: string): number {
  const coreOnly = body.split('\n---\n')[0] || body;
  const words = coreOnly
    .replace(/https?:\/\/\S+/g, 'PREVIEWURL')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length;
}

export function lintEmailCompliance(lead: Lead, subject: string, body: string, previewUrl: string): EmailComplianceChecks {
  const wordCount = countCoreEmailWords(body);
  const wordCountInRange = wordCount >= 60 && wordCount <= 175;
  const hasBusinessName = body.toLowerCase().includes(lead.businessName.toLowerCase());
  const hasLocation =
    body.toLowerCase().includes(lead.city.toLowerCase()) ||
    Boolean(lead.area && body.toLowerCase().includes(lead.area.toLowerCase()));
  const hasPreviewUrl = body.includes(previewUrl);
  const hasOptOutFooter = /unsubscribe|opt[- ]?out|prefer not to hear/i.test(body);
  const hasSenderIdentity = /sactanx/i.test(body);
  const noFalseRequestClaim = !/(as you requested|following your request|per your inquiry|as we discussed)/i.test(body);
  const recipientVerifiedValid = Boolean(lead.email && lead.emailVerificationStatus === 'VALID');
  const notSuppressed = !isSuppressed(lead.email);

  const warnings: string[] = [];
  if (!wordCountInRange) warnings.push(`Core body is ${wordCount} words (recommended 60–170 words).`);
  if (!hasBusinessName) warnings.push('Body does not mention the exact business name.');
  if (!hasLocation) warnings.push('Body does not mention the business location.');
  if (!hasPreviewUrl) warnings.push('Unique website preview URL is missing from email body.');
  if (!hasOptOutFooter) warnings.push('Opt-out / unsubscribe notice is missing.');
  if (!hasSenderIdentity) warnings.push('SactanX sender identification is missing.');
  if (!noFalseRequestClaim) warnings.push('Avoid wording that implies the owner requested the prototype.');
  if (!recipientVerifiedValid) {
    warnings.push(
      lead.email
        ? `Email verification status is ${lead.emailVerificationStatus} — only VALID emails are eligible for sending.`
        : 'No verified business email on file yet.'
    );
  }
  if (!notSuppressed) warnings.push('Recipient email is on the unsubscribe suppression list.');
  if (!subject.trim()) warnings.push('Email subject line is empty.');

  const allPassed =
    wordCountInRange &&
    hasBusinessName &&
    hasLocation &&
    hasPreviewUrl &&
    hasOptOutFooter &&
    hasSenderIdentity &&
    noFalseRequestClaim &&
    recipientVerifiedValid &&
    notSuppressed;

  return {
    wordCountInRange,
    wordCount,
    hasBusinessName,
    hasLocation,
    hasPreviewUrl,
    hasOptOutFooter,
    hasSenderIdentity,
    noFalseRequestClaim,
    recipientVerifiedValid,
    notSuppressed,
    allPassed,
    warnings,
  };
}

function buildInitialEmailCopy(lead: Lead, previewUrl: string): { subject: string; body: string } {
  const cfg = getAppConfig();
  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${lead.businessName} team,`;
  const location = lead.area ? `${lead.area}, ${lead.city}` : `${lead.city}, ${lead.country}`;
  const unsubUrl = buildUnsubscribeUrl(lead.email);

  const subject = `Built a live website preview for ${lead.businessName}`;
  const body = `${greeting}

I came across ${lead.businessName} while researching ${lead.industry} businesses in ${location}. Most buyers and sellers check Google before ever making a call — and when I noticed you didn't have an official website live yet, I didn't want to just send another sales pitch.

Instead, our team at SactanX went ahead and built a custom, mobile-ready website preview specifically for ${lead.businessName} so you can see how your agency can capture direct enquiries online:

${previewUrl}

Click the link above for a 20-second look (works cleanly on mobile too).

We are SactanX (${cfg.agencyWebsite}) — a full-service digital agency specializing in Website Development, App Development, Social Media Marketing, Digital Marketing, SEO, and UI/UX Design to help local businesses turn search traffic into booked clients.

If you like this direction, simply reply "Interested" and I'll walk you through launching it on your own domain.

Best regards,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Sent by SactanX Digital Agency (${cfg.agencyWebsite}). Prefer not to hear from us? Unsubscribe instantly: ${unsubUrl}`;

  return { subject, body };
}

function buildFollowUp1Copy(lead: Lead, previewUrl: string): { subject: string; body: string } {
  const cfg = getAppConfig();
  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${lead.businessName} team,`;
  const unsubUrl = buildUnsubscribeUrl(lead.email);

  return {
    subject: `Re: A website idea for ${lead.businessName}`,
    body: `${greeting}

Just following up on the website concept we created for ${lead.businessName}:

${previewUrl}

I'd love to know what you think. If you find it useful, we can discuss turning it into a fully functional business website.

Would you be interested?

Best,
${cfg.senderName}
SactanX
${cfg.senderEmail}

---
Prefer no further follow-ups? Opt out here: ${unsubUrl}`,
  };
}

function buildFollowUp2Copy(lead: Lead, previewUrl: string): { subject: string; body: string } {
  const cfg = getAppConfig();
  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${lead.businessName} team,`;
  const unsubUrl = buildUnsubscribeUrl(lead.email);

  return {
    subject: `Closing the loop — website concept for ${lead.businessName}`,
    body: `${greeting}

I wanted to send one last quick note regarding the concept website our team at SactanX put together for ${lead.businessName} (${previewUrl}).

No pressure at all — if building an official website isn't a priority right now, I won't follow up again. If you'd like to explore it anytime, just reply to this email.

Wishing you continued success,
${cfg.senderName}
SactanX
${cfg.senderEmail}

---
Opt out of future messages: ${unsubUrl}`,
  };
}

/**
 * Generates a personalized initial cold email draft for a lead with an existing prototype.
 * ALWAYS enters AWAITING_APPROVAL (never auto-sent).
 */
export async function generatePersonalizedEmail(lead: Lead, prototype?: Prototype | null): Promise<EmailRecord> {
  const proto = prototype || getPrototypeByLeadId(lead.id);
  if (!proto) {
    throw new Error(`Cannot generate outreach email for "${lead.businessName}" before a website prototype exists.`);
  }

  const previewUrl = proto.stagingUrl || proto.localPreviewUrl;
  const base = buildInitialEmailCopy(lead, previewUrl);
  const subject = base.subject;
  let body = base.body;

  // Optional Gemini personalization pass while strictly enforcing compliance constraints
  const cfg = getAppConfig();
  if (cfg.geminiApiKey) {
    try {
      const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${lead.businessName} team,`;
      const location = lead.area ? `${lead.area}, ${lead.city}` : `${lead.city}, ${lead.country}`;
      const prompt = `Refine this short, warm, human-sounding B2B cold email for SactanX.
STRICT REQUIREMENTS:
- Start with "${greeting}".
- Mention "${lead.businessName}", "${lead.industry}", and "${location}" naturally in the first two sentences.
- Include this EXACT URL on its own line: ${previewUrl}
- Keep total word count strictly between 70 and 100 words (before the signature).
- One simple, non-pushy CTA question.
- Never imply the recipient asked for this website.
- End with:
Best regards,
${cfg.senderName}
SactanX
${cfg.senderEmail}
${cfg.agencyWebsite}
Return plain text only (no markdown code fences, no subject line).`;

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cfg.geminiModel
      )}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4 } }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const aiText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (aiText) {
          const withFooter = `${aiText}\n\n---\nSent by SactanX Digital Agency (${cfg.agencyWebsite}). Prefer not to hear from us? Unsubscribe instantly: ${buildUnsubscribeUrl(
            lead.email
          )}`;
          const check = lintEmailCompliance(lead, subject, withFooter, previewUrl);
          if (check.wordCountInRange && check.hasBusinessName && check.hasLocation && check.hasPreviewUrl && check.noFalseRequestClaim) {
            body = withFooter;
          }
        }
      }
    } catch {
      // Keep clean verified template
    }
  }

  const compliance = lintEmailCompliance(lead, subject, body, previewUrl);
  const existingInitial = listEmailsByLeadId(lead.id).find((e) => e.sequenceStep === 1);

  const saved = upsertEmail({
    id: existingInitial?.id,
    leadId: lead.id,
    prototypeId: proto.id,
    sequenceStep: 1,
    toEmail: lead.email,
    subject,
    body,
    previewUrl,
    wordCount: compliance.wordCount,
    complianceChecks: compliance,
    approvalStatus: 'AWAITING_APPROVAL',
    sendingStatus: 'DRAFT',
    replyStatus: existingInitial?.replyStatus || 'NONE',
    scheduledFor: null,
    sentAt: existingInitial?.sentAt || null,
    repliedAt: existingInitial?.repliedAt || null,
    deliveryLog: existingInitial?.deliveryLog || {},
  });

  updateLead(lead.id, { outreachStatus: 'AWAITING_APPROVAL' });
  logActivity(lead.id, 'EMAIL_DRAFTED', `Generated personalized email draft (${compliance.wordCount} words) for ${lead.businessName} — awaiting human approval`, {
    emailId: saved.id,
    wordCount: compliance.wordCount,
    compliancePassed: compliance.allPassed,
  });

  return saved;
}

export function editDraftEmail(emailId: string, subject: string, body: string): EmailRecord {
  const existing = getEmailById(emailId);
  if (!existing) throw new Error('Email record not found');
  const lead = getLeadById(existing.leadId);
  if (!lead) throw new Error('Lead not found');

  const compliance = lintEmailCompliance(lead, subject, body, existing.previewUrl);
  const updated = upsertEmail({
    ...existing,
    subject: subject.trim(),
    body: body.trim(),
    wordCount: compliance.wordCount,
    complianceChecks: compliance,
  });
  logActivity(lead.id, 'EMAIL_EDITED', `Edited outreach email for ${lead.businessName} (${compliance.wordCount} words)`, {
    emailId,
  });
  return updated;
}

async function deliverEmailTransport(email: EmailRecord): Promise<{
  sendingStatus: 'SENT_LIVE' | 'SENT_SAFE_PREVIEW' | 'FAILED';
  deliveryLog: Record<string, unknown>;
}> {
  const cfg = getAppConfig();
  const to = email.toEmail!;

  if (cfg.outreachDeliveryMode === 'live' && cfg.resendApiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${cfg.senderName} <${cfg.senderEmail}>`,
          to: [to],
          subject: email.subject,
          text: email.body,
          headers: {
            'List-Unsubscribe': `<${buildUnsubscribeUrl(to)}>`,
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        return { sendingStatus: 'SENT_LIVE', deliveryLog: { provider: 'Resend', response: data, sentAt: new Date().toISOString() } };
      }
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'Resend', error: data } };
    } catch (err) {
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'Resend', error: err instanceof Error ? err.message : String(err) } };
    }
  }

  if (cfg.outreachDeliveryMode === 'live' && cfg.smtpHost && cfg.smtpUser && cfg.smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: { user: cfg.smtpUser, pass: cfg.smtpPass },
      });
      const info = await transporter.sendMail({
        from: `"${cfg.senderName}" <${cfg.smtpFrom}>`,
        to,
        subject: email.subject,
        text: email.body,
        headers: { 'List-Unsubscribe': `<${buildUnsubscribeUrl(to)}>` },
      });
      return {
        sendingStatus: 'SENT_LIVE',
        deliveryLog: { provider: 'SMTP', messageId: info.messageId, accepted: info.accepted, sentAt: new Date().toISOString() },
      };
    } catch (err) {
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'SMTP', error: err instanceof Error ? err.message : String(err) } };
    }
  }

  // Connected Gmail CLI delivery (when user explicitly clicks APPROVE & SEND and OUTREACH_DELIVERY_MODE=gmail)
  if (process.env.OUTREACH_DELIVERY_MODE === 'gmail') {
    const tmpFile = path.join(os.tmpdir(), `sactanx-send-${email.id}.txt`);
    try {
      fs.writeFileSync(tmpFile, email.body, 'utf8');
      const safeSubject = email.subject
        .replace(/"/g, "'")
        .replace(/%/g, ' percent')
        .replace(/&/g, ' and ')
        .replace(/[|<>]/g, '-')
        .trim();
      const res = spawnSync(
        'gmail',
        ['mutate', 'send', '--to', to, '--subject', safeSubject, '--body-file', tmpFile],
        { encoding: 'utf8', shell: true, timeout: 25000 }
      );
      const output = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
      if (res.status === 0) {
        return {
          sendingStatus: 'SENT_LIVE',
          deliveryLog: { provider: 'Gmail CLI', response: output, sentAt: new Date().toISOString() },
        };
      }
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'Gmail CLI', error: output } };
    } catch (err) {
      return {
        sendingStatus: 'FAILED',
        deliveryLog: { provider: 'Gmail CLI', error: err instanceof Error ? err.message : String(err) },
      };
    } finally {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore cleanup error
      }
    }
  }

  // Safe Preview Mode (default until live SMTP/Resend/Gmail & SPF/DKIM/DMARC are configured)
  return {
    sendingStatus: 'SENT_SAFE_PREVIEW',
    deliveryLog: {
      provider: 'SactanX Safe Preview Dispatched Log',
      mode: 'safe_preview',
      note: 'Email passed human approval & compliance checks. Logged cleanly without external SMTP transmission (set OUTREACH_DELIVERY_MODE=live + RESEND_API_KEY or SMTP_* for live sending).',
      from: `${cfg.senderName} <${cfg.senderEmail}>`,
      to,
      subject: email.subject,
      listUnsubscribeHeader: buildUnsubscribeUrl(to),
      dispatchedAt: new Date().toISOString(),
    },
  };
}

/**
 * Human Approval Gate -> APPROVE & SEND
 * Strictly enforces: valid verified email, not suppressed, and schedules 4-business-day & 7-business-day follow-ups.
 */
export async function approveAndSendEmail(emailId: string): Promise<{
  email: EmailRecord;
  followUpsScheduled: EmailRecord[];
}> {
  const email = getEmailById(emailId);
  if (!email) throw new Error('Email draft not found');
  const lead = getLeadById(email.leadId);
  if (!lead) throw new Error('Lead not found');

  if (!lead.email) {
    throw new Error(`Cannot send email: "${lead.businessName}" has no verified email address.`);
  }
  if (isSuppressed(lead.email)) {
    throw new Error(`Sending blocked: "${lead.email}" is on the unsubscribe suppression list.`);
  }
  if (lead.emailVerificationStatus !== 'VALID') {
    throw new Error(
      `Sending blocked: email "${lead.email}" has verification status "${lead.emailVerificationStatus}". Only VALID emails are eligible for outreach.`
    );
  }

  const rechecked = lintEmailCompliance(lead, email.subject, email.body, email.previewUrl);
  if (!rechecked.noFalseRequestClaim || !rechecked.hasOptOutFooter) {
    throw new Error(`Compliance guard blocked sending: ${rechecked.warnings.join(' ')}`);
  }

  const delivery = await deliverEmailTransport({ ...email, toEmail: lead.email });
  const now = new Date();
  const sentAt = delivery.sendingStatus === 'FAILED' ? null : now.toISOString();

  const updatedEmail = upsertEmail({
    ...email,
    toEmail: lead.email,
    complianceChecks: rechecked,
    approvalStatus: 'APPROVED',
    sendingStatus: delivery.sendingStatus,
    sentAt,
    deliveryLog: delivery.deliveryLog,
  });

  const followUpsScheduled: EmailRecord[] = [];
  if (email.sequenceStep === 1 && delivery.sendingStatus !== 'FAILED') {
    const existingAll = listEmailsByLeadId(lead.id);
    const fu1Date = addBusinessDays(now, 4);
    const fu2Date = addBusinessDays(fu1Date, 7);

    if (!existingAll.some((e) => e.sequenceStep === 2)) {
      const fu1 = buildFollowUp1Copy(lead, email.previewUrl);
      const fu1Checks = lintEmailCompliance(lead, fu1.subject, fu1.body, email.previewUrl);
      followUpsScheduled.push(
        upsertEmail({
          leadId: lead.id,
          prototypeId: email.prototypeId,
          sequenceStep: 2,
          toEmail: lead.email,
          subject: fu1.subject,
          body: fu1.body,
          previewUrl: email.previewUrl,
          wordCount: fu1Checks.wordCount,
          complianceChecks: fu1Checks,
          approvalStatus: 'APPROVED',
          sendingStatus: 'QUEUED',
          replyStatus: 'NONE',
          scheduledFor: fu1Date.toISOString(),
          sentAt: null,
          repliedAt: null,
          deliveryLog: { rule: 'Follow-Up #1 scheduled +4 business days after initial send' },
        })
      );
    }

    if (!existingAll.some((e) => e.sequenceStep === 3)) {
      const fu2 = buildFollowUp2Copy(lead, email.previewUrl);
      const fu2Checks = lintEmailCompliance(lead, fu2.subject, fu2.body, email.previewUrl);
      followUpsScheduled.push(
        upsertEmail({
          leadId: lead.id,
          prototypeId: email.prototypeId,
          sequenceStep: 3,
          toEmail: lead.email,
          subject: fu2.subject,
          body: fu2.body,
          previewUrl: email.previewUrl,
          wordCount: fu2Checks.wordCount,
          complianceChecks: fu2Checks,
          approvalStatus: 'APPROVED',
          sendingStatus: 'QUEUED',
          replyStatus: 'NONE',
          scheduledFor: fu2Date.toISOString(),
          sentAt: null,
          repliedAt: null,
          deliveryLog: { rule: 'Follow-Up #2 scheduled +7 business days after Follow-Up #1' },
        })
      );
    }

    updateLead(lead.id, { outreachStatus: 'EMAIL_SENT' });
    logActivity(
      lead.id,
      'EMAIL_SENT',
      `Approved & sent initial email to ${lead.businessName} (${lead.email}) via ${delivery.sendingStatus}. Scheduled Follow-Up #1 (+4 bus. days) & #2 (+7 bus. days).`,
      { emailId: updatedEmail.id, mode: delivery.sendingStatus }
    );
  }

  return { email: updatedEmail, followUpsScheduled };
}

/**
 * Reject a lead during human review — cancels all draft/queued emails.
 */
export function rejectLeadOutreach(leadId: string, reason = 'Rejected during human approval review') {
  const lead = getLeadById(leadId);
  if (!lead) throw new Error('Lead not found');

  const emails = listEmailsByLeadId(leadId);
  for (const e of emails) {
    if (e.sendingStatus === 'DRAFT' || e.sendingStatus === 'QUEUED') {
      upsertEmail({
        ...e,
        approvalStatus: 'REJECTED',
        sendingStatus: 'CANCELLED',
        deliveryLog: { ...e.deliveryLog, rejectedReason: reason },
      });
    }
  }

  const updated = updateLead(leadId, { outreachStatus: 'REJECTED' })!;
  logActivity(leadId, 'LEAD_REJECTED', `Rejected lead ${lead.businessName} (${reason})`, { reason });
  return updated;
}

/**
 * Record reply, interest, meeting, conversion, objection, or unsubscribe.
 * Immediately stops all pending follow-ups.
 */
export function recordOutreachOutcome(leadId: string, outcome: Exclude<ReplyStatus, 'NONE'>) {
  const lead = getLeadById(leadId);
  if (!lead) throw new Error('Lead not found');

  const now = new Date().toISOString();
  const emails = listEmailsByLeadId(leadId);

  // Stop all pending follow-ups immediately!
  for (const e of emails) {
    if (e.sendingStatus === 'QUEUED' || e.sendingStatus === 'DRAFT') {
      upsertEmail({
        ...e,
        sendingStatus: 'CANCELLED',
        deliveryLog: { ...e.deliveryLog, cancelledReason: `Auto-stopped because lead status changed to ${outcome}` },
      });
    } else if (e.sequenceStep === 1) {
      upsertEmail({
        ...e,
        replyStatus: outcome,
        repliedAt: now,
      });
    }
  }

  if ((outcome === 'UNSUBSCRIBED' || outcome === 'OBJECTED') && lead.email) {
    addToSuppressionList(lead.email, `Lead ${outcome.toLowerCase()} during outreach`, outcome);
  }

  const mappedLeadStatus =
    outcome === 'UNSUBSCRIBED' || outcome === 'OBJECTED'
      ? 'UNSUBSCRIBED'
      : outcome === 'CONVERTED'
        ? 'CONVERTED'
        : outcome === 'MEETING_BOOKED'
          ? 'MEETING_BOOKED'
          : outcome === 'INTERESTED'
            ? 'INTERESTED'
            : 'REPLIED';

  const updated = updateLead(leadId, { outreachStatus: mappedLeadStatus })!;
  logActivity(
    leadId,
    `OUTREACH_${outcome}`,
    `Recorded ${outcome} for ${lead.businessName}. All pending follow-up emails automatically stopped.`,
    { outcome }
  );
  return updated;
}

/**
 * Syncs any unsent AWAITING_APPROVAL draft email for a lead when its verified email
 * or live staging preview URL changes, preventing stale URLs or stale compliance flags.
 */
export function syncDraftEmailForLead(leadId: string): EmailRecord | null {
  const lead = getLeadById(leadId);
  if (!lead) return null;
  const proto = getPrototypeByLeadId(leadId);
  const existingDraft = listEmailsByLeadId(leadId).find(
    (e) => e.sequenceStep === 1 && e.approvalStatus === 'AWAITING_APPROVAL' && e.sendingStatus === 'DRAFT'
  );
  if (!existingDraft) return null;

  const latestPreviewUrl = proto?.stagingUrl || proto?.localPreviewUrl || existingDraft.previewUrl;
  let updatedBody = existingDraft.body;

  if (existingDraft.previewUrl && latestPreviewUrl !== existingDraft.previewUrl) {
    updatedBody = updatedBody.split(existingDraft.previewUrl).join(latestPreviewUrl);
  }

  // Refresh signed unsubscribe link if email changed
  const newUnsubUrl = buildUnsubscribeUrl(lead.email);
  updatedBody = updatedBody.replace(/Unsubscribe instantly:\s*https?:\/\/\S+/i, `Unsubscribe instantly: ${newUnsubUrl}`);

  const compliance = lintEmailCompliance(lead, existingDraft.subject, updatedBody, latestPreviewUrl);
  return upsertEmail({
    ...existingDraft,
    toEmail: lead.email,
    previewUrl: latestPreviewUrl,
    body: updatedBody,
    wordCount: compliance.wordCount,
    complianceChecks: compliance,
  });
}

/**
 * Trigger due follow-ups manually, by specific email ID, or via cron scheduler.
 * Strictly skips & cancels any lead that replied, objected, unsubscribed, or was suppressed.
 */
export async function processDueFollowUps(forceSendEmailId?: string): Promise<{
  sent: EmailRecord[];
  cancelledCount: number;
}> {
  const sent: EmailRecord[] = [];
  let cancelledCount = 0;
  const now = new Date();

  const candidates: EmailRecord[] = forceSendEmailId
    ? (() => {
        const single = getEmailById(forceSendEmailId);
        return single && single.sendingStatus === 'QUEUED' ? [single] : [];
      })()
    : listEmails().filter((e) => e.sendingStatus === 'QUEUED' && e.sequenceStep >= 2);

  for (const target of candidates) {
    const lead = getLeadById(target.leadId);
    const blockedStatus =
      !lead ||
      ['REPLIED', 'INTERESTED', 'MEETING_BOOKED', 'CONVERTED', 'UNSUBSCRIBED', 'REJECTED'].includes(lead.outreachStatus);

    if (blockedStatus || !lead.email || isSuppressed(lead.email) || lead.emailVerificationStatus !== 'VALID') {
      upsertEmail({
        ...target,
        sendingStatus: isSuppressed(lead?.email) ? 'BLOCKED_SUPPRESSED' : 'CANCELLED',
        deliveryLog: {
          ...target.deliveryLog,
          cancelledReason: blockedStatus
            ? `Stopped automatically: lead status is ${lead?.outreachStatus || 'MISSING'}`
            : 'Stopped automatically: email suppressed or no longer VALID',
        },
      });
      cancelledCount += 1;
      continue;
    }

    // If not forced, only dispatch once scheduledFor timestamp has arrived
    if (!forceSendEmailId && target.scheduledFor && new Date(target.scheduledFor) > now) {
      continue;
    }

    const delivery = await deliverEmailTransport({ ...target, toEmail: lead.email });
    const updated = upsertEmail({
      ...target,
      toEmail: lead.email,
      sendingStatus: delivery.sendingStatus,
      sentAt: delivery.sendingStatus === 'FAILED' ? null : now.toISOString(),
      deliveryLog: delivery.deliveryLog,
    });
    if (delivery.sendingStatus !== 'FAILED') {
      updateLead(lead.id, {
        outreachStatus: target.sequenceStep === 2 ? 'FOLLOW_UP_1_SENT' : 'FOLLOW_UP_2_SENT',
      });
      logActivity(
        lead.id,
        'FOLLOW_UP_SENT',
        `Sent Follow-Up #${target.sequenceStep - 1} to ${lead.businessName} (${lead.email}) via ${delivery.sendingStatus}`,
        { emailId: target.id }
      );
      sent.push(updated);
    }
  }

  return { sent, cancelledCount };
}
