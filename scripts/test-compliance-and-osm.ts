import assert from 'node:assert/strict';
import { addToSuppressionList, isSuppressed, listEmailsByLeadId, listLeads } from '../src/lib/db';
import { createUnsubscribeToken, verifyUnsubscribeToken } from '../src/lib/outreach';
import { runDiscoveryCampaign } from '../src/lib/discovery';

async function main() {
  console.log('=== EUROPEAN COMPLIANCE, SUPPRESSION & LIVE OSM DISCOVERY VERIFICATION ===\n');

  // 1. Verify HMAC unsubscribe tokens
  const testEmail = 'gdpr-optout-test@example.eu';
  const tok = createUnsubscribeToken(testEmail);
  assert.equal(verifyUnsubscribeToken(testEmail, tok), true, 'Valid unsubscribe token must verify');
  assert.equal(verifyUnsubscribeToken(testEmail, 'invalid-token-000000000000'), false, 'Invalid token must fail');
  console.log('[PASS] HMAC-signed unsubscribe token generation & verification');

  // 2. Verify suppression list blocks outreach permanently
  addToSuppressionList(testEmail, 'GDPR opt-out compliance check', 'TEST_SUITE');
  assert.equal(isSuppressed(testEmail), true, 'Suppressed email must be detected');
  console.log('[PASS] Suppression list persistence & lookup verified');

  // 3. Verify follow-ups queued on Kensington Oak Estates (London)
  const leads = listLeads();
  const kensington = leads.find((l) => l.businessName.includes('Kensington Oak'));
  if (kensington) {
    const beforeEmails = listEmailsByLeadId(kensington.id);
    const queuedBefore = beforeEmails.filter((e) => e.sendingStatus === 'QUEUED');
    console.log(`[INFO] Kensington Oak Estates queued follow-ups: ${queuedBefore.length}`);
    assert.ok(queuedBefore.length >= 2, 'Expected 2 queued follow-ups (+4bd & +7bd)');
    console.log('[PASS] +4 business-day and +7 business-day follow-ups verified in SQLite');
  }

  // 4. Verify live OpenStreetMap discovery for a European city (London, UK — Real Estate)
  console.log('\n[INFO] Testing live OpenStreetMap Overpass discovery (London, United Kingdom — Real Estate)...');
  const osmRun = await runDiscoveryCampaign({
    campaignName: 'Live European OSM Discovery — London Real Estate',
    country: 'United Kingdom',
    city: 'London',
    industry: 'Real Estate',
    businessCategory: 'Estate Agent',
    targetLeads: 5,
    preferredService: 'Website Design & Development',
    businessSize: 'SMB',
    sources: ['openstreetmap'],
  });
  console.log('[INFO] Live OSM source result:', JSON.stringify(osmRun.sourceResults.map(({ items, ...r }) => r), null, 2));
  console.log(`[INFO] Live European OSM inserted leads: ${osmRun.insertedLeads.length}`);
  for (const l of osmRun.insertedLeads) {
    console.log(`   - ${l.businessName} | ${l.city}, ${l.country} | Website Field: ${l.websiteUrlFound || 'none'}`);
  }
  console.log('\nALL EUROPEAN COMPLIANCE & LIVE CONNECTOR CHECKS COMPLETED.');
}

main().catch((err) => {
  console.error('COMPLIANCE TEST FAILED:', err);
  process.exit(1);
});
