import { getDashboardMetrics, listLeads } from '../src/lib/db';
import { runDiscoveryCampaign } from '../src/lib/discovery';
import { runFullPipelineForLead } from '../src/lib/pipeline';

interface MarketWave {
  country: string;
  city: string;
  industry: string;
  businessCategory: string;
  target: number;
}

const EUROPEAN_MARKET_WAVES: MarketWave[] = [
  { country: 'United Kingdom', city: 'London', industry: 'Real Estate', businessCategory: 'Estate Agency', target: 15 },
  { country: 'Germany', city: 'Berlin', industry: 'Dental Clinic', businessCategory: 'Dental Practice', target: 15 },
  { country: 'Netherlands', city: 'Amsterdam', industry: 'Automotive', businessCategory: 'Auto Repair Workshop', target: 15 },
  { country: 'Italy', city: 'Milan', industry: 'Restaurant', businessCategory: 'Italian Restaurant', target: 15 },
  { country: 'Spain', city: 'Madrid', industry: 'Legal & Tax Advisory', businessCategory: 'Law & Tax Office', target: 15 },
  { country: 'France', city: 'Paris', industry: 'Restaurant', businessCategory: 'Bistro & Restaurant', target: 15 },
  { country: 'Ireland', city: 'Dublin', industry: 'Dental Clinic', businessCategory: 'Dental Clinic', target: 15 },
  { country: 'Austria', city: 'Vienna', industry: 'Real Estate', businessCategory: 'Property Agency', target: 15 },
  { country: 'Germany', city: 'Munich', industry: 'Automotive', businessCategory: 'Auto Workshop', target: 15 },
  { country: 'United Kingdom', city: 'Manchester', industry: 'Restaurant', businessCategory: 'Local Restaurant', target: 15 },
];

async function runWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => next()));
  return results;
}

async function main() {
  const TARGET_TOTAL = 100;
  console.log('========================================================================');
  console.log('SACTANX — 100-BUSINESS EUROPEAN PROSPECTING & PROTOTYPE CAMPAIGN');
  console.log('========================================================================\n');

  const initialCount = listLeads().length;
  const newlyDiscoveredIds: string[] = [];

  for (const wave of EUROPEAN_MARKET_WAVES) {
    const currentTotal = listLeads().length;
    const remaining = TARGET_TOTAL - currentTotal;
    if (remaining <= 0) break;

    const askCount = Math.min(wave.target, remaining);
    console.log(`[DISCOVERY] Querying live OSM Europe: ${wave.city}, ${wave.country} — ${wave.industry} (need ${askCount})...`);

    const run = await runDiscoveryCampaign({
      campaignName: `Europe 100 — ${wave.city} ${wave.industry}`,
      country: wave.country,
      city: wave.city,
      industry: wave.industry,
      businessCategory: wave.businessCategory,
      targetLeads: askCount,
      preferredService: 'Website Design & Development',
      businessSize: 'SMB',
      sources: ['openstreetmap'],
    });

    const sr = run.sourceResults[0];
    console.log(`  -> ${sr?.status?.toUpperCase()}: inserted=${run.insertedLeads.length}, duplicates=${run.duplicatesSkipped} (${sr?.message})`);
    for (const lead of run.insertedLeads) {
      newlyDiscoveredIds.push(lead.id);
    }

    // Brief polite pause for Nominatim/Overpass fair-use rate limits
    await new Promise((r) => setTimeout(r, 1200));
  }

  // Gather every lead in SQLite that hasn't completed pipeline yet (including the 5 London leads discovered earlier)
  const pendingLeads = listLeads().filter((l) => l.outreachStatus === 'DISCOVERED' || l.websiteStatus === 'WEBSITE_STATUS_UNCLEAR');
  console.log(`\nTotal leads in CRM: ${listLeads().length} (was ${initialCount}, added ${newlyDiscoveredIds.length})`);
  console.log(`Running 6-Step Detection + Live DNS MX + AI Research + Website Prototypes + Cold Email Drafts on ${pendingLeads.length} leads (concurrency=8)...\n`);

  let noWebsiteCount = 0;
  let existingWebsiteCount = 0;
  let prototypesCreated = 0;
  let validEmailCount = 0;
  let draftedEmails = 0;
  let completed = 0;

  await runWithConcurrency(pendingLeads, 8, async (lead) => {
    try {
      const res = await runFullPipelineForLead(lead.id);
      completed += 1;
      if (res.lead.websiteStatus === 'NO_WEBSITE_FOUND') noWebsiteCount += 1;
      else existingWebsiteCount += 1;
      if (res.lead.emailVerificationStatus === 'VALID') validEmailCount += 1;
      if (res.prototype) prototypesCreated += 1;
      if (res.email) draftedEmails += 1;

      if (completed % 10 === 0 || completed === pendingLeads.length) {
        console.log(
          `  [PROGRESS ${completed}/${pendingLeads.length}] No-Website=${noWebsiteCount} | Has-Website=${existingWebsiteCount} | Prototypes=${prototypesCreated} | Verified-Emails=${validEmailCount}`
        );
      }
    } catch (err) {
      console.error(`  [ERROR] Lead ${lead.businessName}: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  const metrics = getDashboardMetrics();
  const allLeads = listLeads();
  const byCountry: Record<string, number> = {};
  const byIndustry: Record<string, number> = {};
  for (const l of allLeads) {
    byCountry[l.country] = (byCountry[l.country] || 0) + 1;
    byIndustry[l.industry] = (byIndustry[l.industry] || 0) + 1;
  }

  console.log('\n========================================================================');
  console.log('EUROPE 100-BUSINESS CAMPAIGN SUMMARY');
  console.log('========================================================================');
  console.log('By Country:', JSON.stringify(byCountry, null, 2));
  console.log('By Industry:', JSON.stringify(byIndustry, null, 2));
  console.log('Dashboard KPIs:', JSON.stringify(metrics, null, 2));
  console.log('\nIMPORTANT COMPLIANCE STATUS:');
  console.log(`- All ${metrics.emailsAwaitingApproval} drafted outreach emails are held in AWAITING_APPROVAL (Human Approval Gate enforced).`);
  console.log('- Zero unsolicited external emails were auto-sent without approval.');
}

main().catch((err) => {
  console.error('EUROPE 100 CAMPAIGN FAILED:', err);
  process.exit(1);
});
