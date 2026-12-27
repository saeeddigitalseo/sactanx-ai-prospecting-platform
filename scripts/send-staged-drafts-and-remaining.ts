import { spawnSync } from 'node:child_process';
import {
  getLeadById,
  listEmails,
  listEmailsByLeadId,
  logActivity,
  updateLead,
  upsertEmail,
} from '../src/lib/db';
import { addBusinessDays, buildUnsubscribeUrl, lintEmailCompliance } from '../src/lib/outreach';
import { getAppConfig } from '../src/lib/config';
import type { Lead } from '../src/lib/types';

function buildFollowUp(lead: Lead, previewUrl: string, step: 2 | 3) {
  const cfg = getAppConfig();
  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${lead.businessName} team,`;
  const unsubUrl = buildUnsubscribeUrl(lead.email);
  if (step === 2) {
    return {
      subject: `Re: Built a live website preview for ${lead.businessName}`,
      body: `${greeting}

Just checking in — did you get a chance to view the interactive website preview we built for ${lead.businessName}?

${previewUrl}

We'd be happy to customize it with your real listings and launch it on your official domain. Simply reply "Interested" if you'd like to discuss.

Best regards,
${cfg.senderName}
SactanX Digital Agency (${cfg.agencyWebsite})
${cfg.senderEmail}

---
Prefer no further follow-ups? Unsubscribe here: ${unsubUrl}`,
    };
  }
  return {
    subject: `Closing the loop — website preview for ${lead.businessName}`,
    body: `${greeting}

One last quick note on the custom website preview our team at SactanX (${cfg.agencyWebsite}) built for ${lead.businessName}: ${previewUrl}

No pressure at all — if launching a new website isn't a priority right now, I won't follow up again. Whenever you're ready, just reply to this email.

Wishing you continued success,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail}

---
Unsubscribe from future messages: ${unsubUrl}`,
  };
}

async function main() {
  const staged = listEmails().filter(
    (e) =>
      e.sequenceStep === 1 &&
      e.sendingStatus === 'DRAFT' &&
      e.deliveryLog &&
      e.deliveryLog.action === 'create-draft' &&
      typeof e.deliveryLog.response === 'string'
  );

  console.log(`Found ${staged.length} freshly created SactanX Gmail drafts to send via send-draft...\n`);
  let sentFromDraft = 0;

  for (const emailRec of staged) {
    const rawResp = String(emailRec.deliveryLog.response);
    const match = rawResp.match(/\br-?\d+\b/);
    if (!match) {
      console.log(`  [WARN] Could not extract draft ID for ${emailRec.toEmail}: ${rawResp}`);
      continue;
    }
    const draftId = match[0];
    const lead = getLeadById(emailRec.leadId);
    if (!lead) continue;

    const res = spawnSync('gmail', ['mutate', 'send-draft', draftId], {
      encoding: 'utf8',
      shell: true,
      timeout: 25000,
    });
    const out = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
    if (res.status !== 0) {
      console.error(`  [ERROR] send-draft ${draftId} (${lead.businessName}): ${out}`);
      continue;
    }

    const now = new Date();
    upsertEmail({
      ...emailRec,
      approvalStatus: 'APPROVED',
      sendingStatus: 'SENT_LIVE',
      sentAt: now.toISOString(),
      deliveryLog: {
        provider: 'Gmail CLI (send-draft)',
        draftId,
        response: out,
        dispatchedAt: now.toISOString(),
      },
    });

    const existingAll = listEmailsByLeadId(lead.id);
    const fu1Date = addBusinessDays(now, 4);
    const fu2Date = addBusinessDays(fu1Date, 7);
    if (!existingAll.some((x) => x.sequenceStep === 2)) {
      const fu1 = buildFollowUp(lead, emailRec.previewUrl, 2);
      upsertEmail({
        leadId: lead.id,
        prototypeId: emailRec.prototypeId,
        sequenceStep: 2,
        toEmail: lead.email,
        subject: fu1.subject,
        body: fu1.body,
        previewUrl: emailRec.previewUrl,
        wordCount: fu1.body.split(/\s+/).length,
        complianceChecks: lintEmailCompliance(lead, fu1.subject, fu1.body, emailRec.previewUrl),
        approvalStatus: 'APPROVED',
        sendingStatus: 'QUEUED',
        replyStatus: 'NONE',
        scheduledFor: fu1Date.toISOString(),
        sentAt: null,
        repliedAt: null,
        deliveryLog: { rule: 'Follow-Up #1 (+4 business days)' },
      });
    }
    if (!existingAll.some((x) => x.sequenceStep === 3)) {
      const fu2 = buildFollowUp(lead, emailRec.previewUrl, 3);
      upsertEmail({
        leadId: lead.id,
        prototypeId: emailRec.prototypeId,
        sequenceStep: 3,
        toEmail: lead.email,
        subject: fu2.subject,
        body: fu2.body,
        previewUrl: emailRec.previewUrl,
        wordCount: fu2.body.split(/\s+/).length,
        complianceChecks: lintEmailCompliance(lead, fu2.subject, fu2.body, emailRec.previewUrl),
        approvalStatus: 'APPROVED',
        sendingStatus: 'QUEUED',
        replyStatus: 'NONE',
        scheduledFor: fu2Date.toISOString(),
        sentAt: null,
        repliedAt: null,
        deliveryLog: { rule: 'Follow-Up #2 (+7 business days after FU#1)' },
      });
    }

    updateLead(lead.id, { outreachStatus: 'EMAIL_SENT' });
    logActivity(lead.id, 'EMAIL_SENT_LIVE_GMAIL', `Sent staged Gmail draft ${draftId} to ${lead.businessName} (${lead.email})`, {
      draftId,
      to: lead.email,
    });
    sentFromDraft += 1;
    console.log(`  [SENT DRAFT] #${sentFromDraft} ${lead.businessName} (${lead.city}) -> ${lead.email} | draft=${draftId}`);
    await new Promise((r) => setTimeout(r, 1400));
  }

  console.log(`\nFinished sending ${sentFromDraft}/${staged.length} staged Gmail drafts.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
