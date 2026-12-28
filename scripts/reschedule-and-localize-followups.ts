import { getLeadById, listEmails, logActivity, upsertEmail } from '../src/lib/db';
import {
  buildFollowUp1Copy,
  buildFollowUp2Copy,
  lintEmailCompliance,
  type OutreachLang,
} from '../src/lib/outreach';

/**
 * Reschedules all active QUEUED follow-ups past Europe's Christmas/New Year shutdown:
 * - Follow-Up #1 (step 2): Monday, Jan 4, 2027, staggered across 08:00–13:00 UTC (09:00–14:00 CET)
 * - Follow-Up #2 (step 3): Wednesday, Jan 13, 2027 (+7 business days), staggered across 08:00–13:00 UTC
 * Localizes every subject + body into the prospect's native European language (DE/FR/IT/ES/PT/NL/PL/EN).
 */
async function main() {
  const queued = listEmails().filter((e) => e.sendingStatus === 'QUEUED' && e.sequenceStep >= 2);
  console.log(`Found ${queued.length} queued follow-up emails to localize and reschedule.`);

  const langCounts: Record<string, number> = {};
  const step1BaseMs = Date.parse('2027-01-04T08:00:00.000Z'); // Monday, Jan 4, 2027 09:00 CET
  const step2BaseMs = Date.parse('2027-01-13T08:00:00.000Z'); // Wednesday, Jan 13, 2027 (+7 business days)

  let updatedStep2 = 0;
  let updatedStep3 = 0;
  let compliancePassed = 0;
  const samples: Partial<Record<OutreachLang, { business: string; subject: string; scheduledFor: string }>> = {};

  // Group by leadId so each lead gets consistent stagger index
  const leadOrder = new Map<string, number>();
  let nextIdx = 0;

  for (const email of queued) {
    const lead = getLeadById(email.leadId);
    if (!lead) continue;

    if (!leadOrder.has(lead.id)) {
      leadOrder.set(lead.id, nextIdx++);
    }
    const idx = leadOrder.get(lead.id)!;
    // Stagger 1 minute per lead across the 5-hour CET morning/midday window (308 mins ≈ 5h 08m)
    const offsetMs = idx * 60 * 1000;

    const localized =
      email.sequenceStep === 2
        ? buildFollowUp1Copy(lead, email.previewUrl)
        : buildFollowUp2Copy(lead, email.previewUrl);

    const scheduledFor = new Date(
      (email.sequenceStep === 2 ? step1BaseMs : step2BaseMs) + offsetMs
    ).toISOString();

    const compliance = lintEmailCompliance(lead, localized.subject, localized.body, email.previewUrl);
    if (compliance.allPassed) compliancePassed += 1;

    upsertEmail({
      ...email,
      subject: localized.subject,
      body: localized.body,
      wordCount: compliance.wordCount,
      complianceChecks: compliance,
      scheduledFor,
      deliveryLog: {
        ...email.deliveryLog,
        language: localized.lang,
        rescheduledForEuropeReopening: true,
        rescheduledAt: new Date().toISOString(),
        rescheduledNote:
          email.sequenceStep === 2
            ? 'Rescheduled to Mon Jan 4, 2027 (post-New-Year European reopening) + localized'
            : 'Rescheduled to Wed Jan 13, 2027 (+7 business days after Jan 4) + localized',
      },
    });

    if (email.sequenceStep === 2) {
      updatedStep2 += 1;
      langCounts[localized.lang] = (langCounts[localized.lang] || 0) + 1;
      if (!samples[localized.lang]) {
        samples[localized.lang] = {
          business: `${lead.businessName} (${lead.city}, ${lead.country})`,
          subject: localized.subject,
          scheduledFor,
        };
      }
      logActivity(
        lead.id,
        'FOLLOW_UP_LOCALIZED',
        `Rescheduled Follow-Up #1 to ${scheduledFor.slice(0, 10)} & localized to [${localized.lang.toUpperCase()}]`,
        { lang: localized.lang, emailId: email.id }
      );
    } else {
      updatedStep3 += 1;
    }
  }

  console.log('Done!');
  console.log({
    updatedStep2,
    updatedStep3,
    totalUpdated: updatedStep2 + updatedStep3,
    compliancePassed,
    languageBreakdownPerLead: langCounts,
  });
  console.log('Sample localized Step-2 follow-ups:', JSON.stringify(samples, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
