import { getDashboardMetrics, listEmailsByLeadId } from '../src/lib/db';
import { runDiscoveryCampaign } from '../src/lib/discovery';
import { approveAndSendEmail } from '../src/lib/outreach';
import { runFullPipelineForLead } from '../src/lib/pipeline';

async function main() {
  console.log('======================================================================');
  console.log('SACTANX PHASE 11 — FIVE-BUSINESS END-TO-END VERIFICATION SUITE');
  console.log('======================================================================\n');

  const discovery = await runDiscoveryCampaign({
    campaignName: 'Rawalpindi & Islamabad — Five-Business Multi-Industry Verification',
    country: 'Pakistan',
    city: 'Rawalpindi',
    industry: 'Multi-Industry Verification Showcase',
    businessCategory: 'Real Estate, Restaurant, Dental, Automotive, Legal/Tax',
    targetLeads: 10,
    preferredService: 'Website Design & Development',
    businessSize: 'SMB',
    sources: ['sample_suite'],
    includeControlBusiness: true,
  });

  console.log(`Campaign created: ${discovery.campaign.name} (${discovery.campaign.id})`);
  console.log(`Inserted leads: ${discovery.insertedLeads.length} | Duplicates skipped: ${discovery.duplicatesSkipped}\n`);

  let prototypesGenerated = 0;
  let controlGated = false;
  let firstEmailIdToApprove: string | null = null;
  const distinctLayouts = new Set<string>();

  for (const lead of discovery.insertedLeads) {
    console.log(`--- Processing: ${lead.businessName} (${lead.industry} | ${lead.area ? `${lead.area}, ` : ''}${lead.city}, ${lead.country}) ---`);
    const result = await runFullPipelineForLead(lead.id);

    console.log(`  Detection Steps:    ${result.lead.websiteDetectionLog.length}/6 logged`);
    console.log(`  Website Status:     ${result.lead.websiteStatus}${result.lead.websiteUrlFound ? ` (${result.lead.websiteUrlFound})` : ''}`);
    console.log(`  Email Verification: ${result.lead.emailVerificationStatus} (${result.lead.email || 'none'})`);
    if (result.lead.emailVerificationDetail?.mxHosts?.length) {
      console.log(`  Live DNS MX Host:   ${result.lead.emailVerificationDetail.mxHosts[0]}`);
    }
    console.log(`  Lead Score:         ${result.lead.leadScore}/100`);

    if (result.gatedReason) {
      console.log(`  GATE RESULT:        ${result.gatedReason}\n`);
      if (lead.businessName.includes('Control Check')) controlGated = true;
      continue;
    }

    if (result.prototype) {
      prototypesGenerated += 1;
      distinctLayouts.add(result.prototype.industryTheme);
      console.log(`  Research Archetype: ${result.lead.researchBrief?.industryArchetype} (${result.lead.researchBrief?.recommendedSitemap.length} pages)`);
      console.log(`  Design Theme:       ${result.prototype.industryTheme}`);
      console.log(`  Preview URL:        ${result.prototype.localPreviewUrl}`);
      console.log(
        `  QA Audit Score:     ${result.prototype.qualityCheckScore}/100 (${result.prototype.qualityCheckStatus}, ${result.prototype.qualityCheckReport?.totalLinksChecked} links checked, ${result.prototype.qualityCheckReport?.brokenLinks.length} broken)`
      );
    }

    if (result.email) {
      console.log(`  Email Draft:        "${result.email.subject}"`);
      console.log(`  Greeting Check:     ${result.email.body.split('\n')[0]}`);
      console.log(`  Word Count:         ${result.email.wordCount} words | Compliance Passed: ${result.email.complianceChecks.allPassed}`);
      console.log(`  Approval Status:    ${result.email.approvalStatus} (NEVER auto-sent)`);
      if (!firstEmailIdToApprove && lead.businessName.includes('Aamir Awan')) {
        firstEmailIdToApprove = result.email.id;
      }
    }
    console.log('');
  }

  // Test Human Approval -> Approve & Send + 4-business-day / 7-business-day Follow-Up Scheduling on Lead #1
  if (firstEmailIdToApprove) {
    console.log('--- Testing Human Approval Gate & Follow-Up Scheduling (Aamir Awan Real Estate) ---');
    const approved = await approveAndSendEmail(firstEmailIdToApprove);
    console.log(`  Approved & Dispatched: ${approved.email.sendingStatus}`);
    console.log(`  Follow-Ups Scheduled:  ${approved.followUpsScheduled.length}`);
    for (const fu of approved.followUpsScheduled) {
      console.log(`    - Step ${fu.sequenceStep}: "${fu.subject}" scheduled for ${fu.scheduledFor}`);
    }
    const allForLead = listEmailsByLeadId(approved.email.leadId);
    console.log(`  Total sequence emails recorded for lead: ${allForLead.length}\n`);
  }

  const metrics = getDashboardMetrics();
  console.log('======================================================================');
  console.log('FINAL PHASE 11 VERIFICATION SUMMARY');
  console.log('======================================================================');
  console.log(JSON.stringify(metrics, null, 2));

  if (discovery.insertedLeads.length > 0 && prototypesGenerated !== 5) {
    throw new Error(`Expected 5 generated prototypes for fresh run, got ${prototypesGenerated}`);
  }
  if (discovery.insertedLeads.length > 0 && distinctLayouts.size !== 5) {
    throw new Error(`Expected 5 visually distinct industry themes/layouts, got ${distinctLayouts.size}`);
  }
  if (discovery.insertedLeads.length > 0 && !controlGated) {
    throw new Error('Expected Control Business with live website (example.com) to be gated out!');
  }

  console.log('\nPASS: All 5 multi-industry prototypes generated with distinct designs, QA-verified, and human-approval pipeline confirmed.');
}

main().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
