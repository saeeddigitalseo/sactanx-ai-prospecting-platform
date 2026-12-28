import { spawnSync } from 'node:child_process';
import { addToSuppressionList, listEmailsByLeadId, listLeads, logActivity, updateLead, upsertEmail } from '../src/lib/db';

function readBouncesFromGmail(): string {
  const query = 'in:inbox (from:mailer-daemon OR from:postmaster OR "Delivery Status Notification" OR "Returned mail") newer_than:4d';
  const res = spawnSync(`gmail readonly read "${query.replace(/"/g, "'")}" --max 50`, {
    encoding: 'utf8',
    shell: true,
    timeout: 45000,
    maxBuffer: 10 * 1024 * 1024,
  });
  return `${res.stdout || ''}\n${res.stderr || ''}`;
}

function main() {
  // Use simple safe query without inner quotes for Windows cmd.exe
  const res = spawnSync('gmail readonly read "in:inbox from:mailer-daemon newer_than:4d" --max 60', {
    encoding: 'utf8',
    shell: true,
    timeout: 45000,
    maxBuffer: 10 * 1024 * 1024,
  });
  const res2 = spawnSync('gmail readonly read "in:inbox from:postmaster newer_than:4d" --max 25', {
    encoding: 'utf8',
    shell: true,
    timeout: 30000,
    maxBuffer: 10 * 1024 * 1024,
  });
  const combined = `${res.stdout || ''}\n${res2.stdout || ''}`;

  const leads = listLeads();
  const leadByEmail = new Map<string, (typeof leads)[number]>();
  for (const l of leads) {
    if (l.email) leadByEmail.set(l.email.trim().toLowerCase(), l);
  }

  const foundEmails = new Set<string>();
  const matches = combined.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  for (const m of matches) {
    const norm = m.trim().toLowerCase();
    if (leadByEmail.has(norm)) {
      foundEmails.add(norm);
    }
  }

  let suppressedLeads = 0;
  let cancelledFollowUps = 0;

  for (const email of foundEmails) {
    const lead = leadByEmail.get(email)!;
    addToSuppressionList(email, 'Hard bounce detected in Gmail inbox (550 / delivery failure)', 'BOUNCED');
    updateLead(lead.id, {
      emailVerificationStatus: 'INVALID',
      outreachStatus: 'DISQUALIFIED',
    });

    const leadEmails = listEmailsByLeadId(lead.id);
    for (const em of leadEmails) {
      if (em.sendingStatus === 'QUEUED' || em.sendingStatus === 'DRAFT') {
        upsertEmail({
          ...em,
          sendingStatus: 'BLOCKED_SUPPRESSED',
          deliveryLog: { ...em.deliveryLog, cancelledReason: 'Auto-suppressed after hard bounce detected in Gmail' },
        });
        cancelledFollowUps += 1;
      }
    }
    logActivity(lead.id, 'BOUNCE_SUPPRESSED', `Suppressed bounced email ${email} and cancelled queued follow-ups`, { email });
    suppressedLeads += 1;
  }

  // Count remaining clean queued follow-ups
  let remainingFu1 = 0;
  let remainingFu2 = 0;
  for (const l of leads) {
    for (const em of listEmailsByLeadId(l.id)) {
      if (em.sendingStatus === 'QUEUED' && em.sequenceStep === 2) remainingFu1 += 1;
      if (em.sendingStatus === 'QUEUED' && em.sequenceStep === 3) remainingFu2 += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        bouncedEmailsDetected: foundEmails.size,
        suppressedLeads,
        cancelledFollowUps,
        cleanFollowUp1Queued: remainingFu1,
        cleanFollowUp2Queued: remainingFu2,
        bouncedList: [...foundEmails],
      },
      null,
      2
    )
  );
}

main();
