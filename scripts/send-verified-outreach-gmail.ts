import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  getPrototypeByLeadId,
  isSuppressed,
  listEmails,
  listEmailsByLeadId,
  listLeads,
  logActivity,
  updateLead,
  upsertEmail,
} from '../src/lib/db';
import { addBusinessDays, buildUnsubscribeUrl, lintEmailCompliance } from '../src/lib/outreach';
import { getAppConfig } from '../src/lib/config';
import type { Lead } from '../src/lib/types';

const SCRATCH_DIR = path.join(os.tmpdir(), 'sactanx-gmail-dispatch');
const MAX_PER_WAVE = Number(process.env.OUTREACH_WAVE_LIMIT || '300');
const DELAY_MS = Number(process.env.OUTREACH_DELAY_MS || '1800');
const MODE = (process.env.GMAIL_ACTION || 'send') as 'send' | 'create-draft';

function sanitizeWindowsSubject(raw: string): string {
  return raw
    .replace(/"/g, "'")
    .replace(/%/g, ' percent')
    .replace(/&/g, ' and ')
    .replace(/[|<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function runGmailCli(args: string[]) {
  const quoted = args.map((a) => {
    const clean = String(a).replace(/"/g, "'");
    return /\s/.test(clean) ? `"${clean}"` : clean;
  });
  return spawnSync(`gmail ${quoted.join(' ')}`, { encoding: 'utf8', shell: true, timeout: 25000 });
}

function buildFollowUp(lead: Lead, previewUrl: string, step: 2 | 3) {
  const cfg = getAppConfig();
  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${lead.businessName} team,`;
  const unsubUrl = buildUnsubscribeUrl(lead.email);
  if (step === 2) {
    return {
      subject: `Re: Custom website demo for ${lead.businessName}`,
      body: `${greeting}

Just checking in — did you get a chance to view the custom website demo we built for ${lead.businessName}?

${previewUrl}

We'd be happy to customize it with your exact details and launch it live on your official domain. Simply reply "Interested" if you'd like to discuss.

Best regards,
${cfg.senderName}
SactanX Digital Agency (${cfg.agencyWebsite})
${cfg.senderEmail}

---
Prefer no further follow-ups? Reply "Unsubscribe" or opt out here: ${unsubUrl}`,
    };
  }
  return {
    subject: `Closing the loop — website demo for ${lead.businessName}`,
    body: `${greeting}

One last quick note on the custom demo website our team at SactanX (${cfg.agencyWebsite}) built for ${lead.businessName}: ${previewUrl}

No pressure at all — if launching a website isn't a priority right now, I won't follow up again. Whenever you're ready, just reply to this email.

Wishing you continued success,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail}

---
Reply "Unsubscribe" or opt out of future messages: ${unsubUrl}`,
  };
}

const GLOBAL_FRANCHISE_RX =
  /\b(century\s*21|re\/?max|engel\s*&?\s*v[oö]lkers|keller\s*williams|sotheby|savills|knight\s*frank|jackson-stops|foxtons|orpi|lafor[eê]t|guy\s*hoquet|foncia|st[eé]phane\s*plaza|tecnocasa|iad\s|safti|mcdonald|starbucks|subway|burger\s*king|kfc|domino|pizza\s*hut|aldi|lidl|carrefour|shell|totalenergies)\b/i;

async function main() {
  process.env.PUBLIC_PREVIEW_BASE_URL = process.env.PUBLIC_PREVIEW_BASE_URL || 'https://sactanx-eu-previews.netlify.app';
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });

  const leadsById = new Map(listLeads().map((l) => [l.id, l]));
  const alreadySentEmails = new Set<string>();
  for (const e of listEmails()) {
    if (e.sendingStatus === 'SENT_LIVE' && e.toEmail) {
      alreadySentEmails.add(e.toEmail.trim().toLowerCase());
    }
  }

  const seenEmails = new Set<string>(alreadySentEmails);
  const candidateEmails = listEmails().filter((e) => {
    if (e.sequenceStep !== 1) return false;
    if (e.sendingStatus !== 'DRAFT') return false;
    const lead = leadsById.get(e.leadId);
    if (!lead) return false;
    if (lead.websiteStatus !== 'NO_WEBSITE_FOUND') return false;
    if (lead.emailVerificationStatus !== 'VALID') return false;
    if (!lead.email || isSuppressed(lead.email)) return false;
    if (GLOBAL_FRANCHISE_RX.test(lead.businessName)) return false;
    if (['DISQUALIFIED', 'REJECTED', 'UNSUBSCRIBED', 'EMAIL_SENT', 'FOLLOW_UP_1_SENT', 'FOLLOW_UP_2_SENT'].includes(lead.outreachStatus)) {
      return false;
    }
    const normEmail = lead.email.trim().toLowerCase();
    if (seenEmails.has(normEmail)) return false;
    seenEmails.add(normEmail);
    return true;
  });

  // Prioritize independent businesses using webmail/ISP domains (highest certainty of truly having no standalone website)
  const FREE_OR_ISP_RX =
    /@(gmail|hotmail|outlook|yahoo|aol|orange|wanadoo|sfr|free|t-online|gmx|web|freenet|telefonica|libero|aon|inode|bluewin|wp|onet|interia|o2|seznam|btinternet|sky|ziggo|kpnmail|telenet|skynet|alice|tin|sapo|arcor)\./i;
  candidateEmails.sort((a, b) => {
    const la = leadsById.get(a.leadId)?.email || '';
    const lb = leadsById.get(b.leadId)?.email || '';
    return (FREE_OR_ISP_RX.test(lb) ? 1 : 0) - (FREE_OR_ISP_RX.test(la) ? 1 : 0);
  });

  console.log('===============================================================================');
  console.log(`SACTANX LIVE GMAIL OUTREACH DISPATCHER (mode=${MODE}, waveLimit=${MAX_PER_WAVE})`);
  console.log(`Eligible strictly verified unsent leads: ${candidateEmails.length} (already sent skipped: ${alreadySentEmails.size})`);
  console.log('===============================================================================\n');

  let sentCount = 0;
  let skippedBrokenPreview = 0;
  let failedCount = 0;
  let policyBlockedMessage: string | null = null;

  for (const emailRec of candidateEmails) {
    if (sentCount >= MAX_PER_WAVE) break;
    const lead = leadsById.get(emailRec.leadId)!;
    const proto = getPrototypeByLeadId(lead.id);
    const previewUrl = proto?.stagingUrl || emailRec.previewUrl;

    // 1. Pre-flight check: Confirm live public Netlify preview URL returns HTTP 200 BEFORE emailing
    if (!previewUrl.startsWith('https://')) {
      console.log(`  [SKIP] ${lead.businessName}: preview URL is not public HTTPS (${previewUrl})`);
      skippedBrokenPreview += 1;
      continue;
    }
    let previewOk = false;
    let lastPreviewErr = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const check = await fetch(previewUrl, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
        if (check.status === 200) {
          previewOk = true;
          break;
        }
        lastPreviewErr = `HTTP ${check.status}`;
      } catch (err) {
        lastPreviewErr = err instanceof Error ? err.message : String(err);
      }
    }
    if (!previewOk) {
      console.log(`  [SKIP] ${lead.businessName}: live Netlify URL failed (${lastPreviewErr}) (${previewUrl})`);
      skippedBrokenPreview += 1;
      continue;
    }

    // 2. Ensure zero localhost unsubscribe links ever go out
    const publicUnsub = buildUnsubscribeUrl(lead.email);
    let bodyText = emailRec.body.includes(previewUrl)
      ? emailRec.body
      : emailRec.body.replace(emailRec.previewUrl, previewUrl);
    bodyText = bodyText.replace(/http:\/\/localhost:3000\/unsubscribe\S*/gi, publicUnsub);

    const safeSubject = sanitizeWindowsSubject(emailRec.subject);

    // 3. Write UTF-8 body file cleanly to temp directory
    const bodyFile = path.join(SCRATCH_DIR, `sactanx-outreach-${lead.slug}.txt`);
    fs.writeFileSync(bodyFile, bodyText, 'utf8');

    // 4. Execute bare `gmail mutate send` (or `create-draft`) with proper quoting so subject is NEVER truncated
    const res = runGmailCli(['mutate', MODE, '--to', lead.email!, '--subject', safeSubject, '--body-file', bodyFile]);
    const out = `${res.stdout || ''}\n${res.stderr || ''}`.trim();

    try {
      fs.unlinkSync(bodyFile);
    } catch {
      // ignore cleanup error
    }

    if (res.status !== 0) {
      console.error(`  [ERROR] ${lead.businessName} (${lead.email}): ${out}`);
      if (/security policy|unattended|needs authentication|violates|daily user sending quota|quota exceeded|rate limit|429/i.test(out)) {
        policyBlockedMessage = out;
        break;
      }
      failedCount += 1;
      continue;
    }

    const now = new Date();
    const updatedCompliance = lintEmailCompliance(lead, safeSubject, bodyText, previewUrl);

    upsertEmail({
      ...emailRec,
      toEmail: lead.email,
      subject: safeSubject,
      body: bodyText,
      previewUrl,
      complianceChecks: updatedCompliance,
      approvalStatus: MODE === 'send' ? 'APPROVED' : 'AWAITING_APPROVAL',
      sendingStatus: MODE === 'send' ? 'SENT_LIVE' : 'DRAFT',
      sentAt: MODE === 'send' ? now.toISOString() : null,
      deliveryLog: {
        provider: 'Gmail CLI (saeedseowla@gmail.com)',
        action: MODE,
        response: out,
        preparedAt: now.toISOString(),
      },
    });

    if (MODE === 'send') {
      const existingAll = listEmailsByLeadId(lead.id);
      const fu1Date = addBusinessDays(now, 4);
      const fu2Date = addBusinessDays(fu1Date, 7);

      if (!existingAll.some((x) => x.sequenceStep === 2)) {
        const fu1 = buildFollowUp(lead, previewUrl, 2);
        upsertEmail({
          leadId: lead.id,
          prototypeId: emailRec.prototypeId,
          sequenceStep: 2,
          toEmail: lead.email,
          subject: fu1.subject,
          body: fu1.body,
          previewUrl,
          wordCount: fu1.body.split(/\s+/).length,
          complianceChecks: lintEmailCompliance(lead, fu1.subject, fu1.body, previewUrl),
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
        const fu2 = buildFollowUp(lead, previewUrl, 3);
        upsertEmail({
          leadId: lead.id,
          prototypeId: emailRec.prototypeId,
          sequenceStep: 3,
          toEmail: lead.email,
          subject: fu2.subject,
          body: fu2.body,
          previewUrl,
          wordCount: fu2.body.split(/\s+/).length,
          complianceChecks: lintEmailCompliance(lead, fu2.subject, fu2.body, previewUrl),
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
      logActivity(
        lead.id,
        'EMAIL_SENT_LIVE_GMAIL',
        `Sent personalized outreach email via Gmail to ${lead.businessName} (${lead.email}) with live link ${previewUrl}`,
        { to: lead.email, subject: safeSubject, previewUrl }
      );
    }

    sentCount += 1;
    console.log(
      `  [${MODE === 'send' ? 'SENT LIVE' : 'DRAFTED'}] #${sentCount} [${lead.industry}] ${lead.businessName} (${lead.city}, ${lead.country}) -> ${lead.email} | Subject: "${safeSubject}"`
    );

    if (DELAY_MS > 0) {
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
  }

  console.log('\n===============================================================================');
  console.log(
    `OUTREACH WAVE COMPLETE: sent=${sentCount}, skippedPreview=${skippedBrokenPreview}, failed=${failedCount}, remainingEligible=${Math.max(
      0,
      candidateEmails.length - sentCount - skippedBrokenPreview
    )}`
  );
  if (policyBlockedMessage) {
    console.log('STOPPED BY POLICY/QUOTA:', policyBlockedMessage);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error('OUTREACH DISPATCH FAILED:', err);
  process.exit(1);
});
