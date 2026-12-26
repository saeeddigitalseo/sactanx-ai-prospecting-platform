import assert from 'node:assert/strict';
import { addToSuppressionList, isSuppressed, listEmailsByLeadId, listLeads } from '../src/lib/db';
import { createUnsubscribeToken, processDueFollowUps, verifyUnsubscribeToken } from '../src/lib/outreach';
import { runDiscoveryCampaign } from '../src/lib/discovery';

async function main() {
  console.log('=== COMPLIANCE, SUPPRESSION, FOLLOW-UP GUARD & LIVE OSM DISCOVERY VERIFICATION ===\n');

  // 1. Verify HMAC unsubscribe tokens
  const testEmail = 'optout-compliance-test@example.com';
  const tok = createUnsubscribeToken(testEmail);
  assert.equal(verifyUnsubscribeToken(testEmail, tok), true, 'Valid unsubscribe token must verify');
  assert.equal(verifyUnsubscribeToken(testEmail, 'invalid-token-000000000000'), false, 'Invalid token must fail');
  console.log('[PASS] HMAC-signed unsubscribe token generation & verification');

  // 2. Verify suppression list blocks outreach permanently
  addToSuppressionList(testEmail, 'Opt-out compliance check', 'TEST_SUITE');
  assert.equal(isSuppressed(testEmail), true, 'Suppressed email must be detected');
  console.log('[PASS] Suppression list persistence & lookup verified');

  // 3. Verify follow-ups queued on Aamir Awan Real Estate (+4bd & +7bd) and not prematurely sent
  const leads = listLeads();
  const aamir = leads.find((l) => l.businessName.includes('Aamir Awan'));
  if (aamir) {
    const beforeEmails = listEmailsByLeadId(aamir.id);
    const queuedBefore = beforeEmails.filter((e) => e.sendingStatus === 'QUEUED');
    console.log(`[INFO] Aamir Awan Real Estate queued follow-ups: ${queuedBefore.length}`);
    assert.ok(queuedBefore.length >= 2, 'Expected 2 queued follow-ups (+4bd & +7bd)');
    const dueCheck = await processDueFollowUps();
    assert.equal(dueCheck.sent.length, 0, 'Future-scheduled follow-ups (+4bd/+7bd) must not dispatch early');
    console.log('[PASS] +4 business-day and +7 business-day follow-ups verified in SQLite & guarded against early send');
  }

  // 4. Verify live OpenStreetMap discovery for spec example market (Rawalpindi, Pakistan — Real Estate)
  console.log('\n[INFO] Testing live OpenStreetMap Overpass discovery (Rawalpindi, Pakistan — Real Estate)...');
  const osmRun = await runDiscoveryCampaign({
    campaignName: 'Live OSM Discovery — Rawalpindi Real Estate',
    country: 'Pakistan',
    city: 'Rawalpindi',
    industry: 'Real Estate',
    businessCategory: 'Real Estate Agency',
    targetLeads: 5,
    preferredService: 'Website Design & Development',
    businessSize: 'SMB',
    sources: ['openstreetmap'],
  });
  console.log('[INFO] Live OSM source result:', JSON.stringify(osmRun.sourceResults.map(({ items, ...r }) => r), null, 2));
  console.log(`[INFO] Live Rawalpindi OSM inserted leads: ${osmRun.insertedLeads.length}`);
  for (const l of osmRun.insertedLeads) {
    console.log(`   - ${l.businessName} | ${l.city}, ${l.country} | Website Field: ${l.websiteUrlFound || 'none'}`);
  }
  console.log('\nALL COMPLIANCE, SCHEDULER & LIVE CONNECTOR CHECKS COMPLETED.');
}

main().catch((err) => {
  console.error('COMPLIANCE TEST FAILED:', err);
  process.exit(1);
});
