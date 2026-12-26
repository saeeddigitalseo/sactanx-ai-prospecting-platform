import fs from 'node:fs';
import path from 'node:path';
import { runContactDiscoveryAndVerification } from '../src/lib/contacts';
import { getDashboardMetrics, getGeneratedSitesDir, listLeads, listPrototypes } from '../src/lib/db';
import { runWebsiteDetection } from '../src/lib/detection';
import { runDiscoveryCampaign } from '../src/lib/discovery';
import { generateWebsitePrototype } from '../src/lib/generator';
import { generatePersonalizedEmail } from '../src/lib/outreach';
import { runBusinessResearch } from '../src/lib/research';

const PUBLIC_PREVIEW_BASE = (process.env.PUBLIC_PREVIEW_BASE_URL || 'https://sactanx-eu-previews.netlify.app').replace(/\/$/, '');

const EUROPE_REAL_ESTATE_CITIES = [
  { country: 'United Kingdom', city: 'London', target: 15 },
  { country: 'United Kingdom', city: 'Manchester', target: 12 },
  { country: 'Ireland', city: 'Dublin', target: 12 },
  { country: 'Germany', city: 'Berlin', target: 14 },
  { country: 'Germany', city: 'Munich', target: 12 },
  { country: 'Netherlands', city: 'Amsterdam', target: 12 },
  { country: 'Spain', city: 'Madrid', target: 12 },
  { country: 'Spain', city: 'Barcelona', target: 12 },
  { country: 'Italy', city: 'Milan', target: 12 },
  { country: 'France', city: 'Paris', target: 12 },
  { country: 'Austria', city: 'Vienna', target: 12 },
  { country: 'Belgium', city: 'Brussels', target: 12 },
];

async function runPool<T>(items: T[], limit: number, fn: (item: T, idx: number) => Promise<void>) {
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
}

async function main() {
  process.env.PUBLIC_PREVIEW_BASE_URL = PUBLIC_PREVIEW_BASE;
  const TARGET_REAL_ESTATE_LEADS = 100;

  console.log('==============================================================================');
  console.log('SACTANX — CATEGORY #1: 100 EUROPEAN REAL ESTATE BUSINESSES (PHASED PIPELINE)');
  console.log('==============================================================================\n');

  // ---------------------------------------------------------------------------
  // PHASE 1: DISCOVER 100 REAL EUROPEAN REAL ESTATE BUSINESSES (NO WEBSITES YET)
  // ---------------------------------------------------------------------------
  console.log('[STAGE 1] Discovering 100 real European Real Estate businesses (no websites generated yet)...\n');
  for (const market of EUROPE_REAL_ESTATE_CITIES) {
    const current = listLeads().length;
    const remaining = TARGET_REAL_ESTATE_LEADS - current;
    if (remaining <= 0) break;

    const ask = Math.min(market.target, remaining);
    const run = await runDiscoveryCampaign({
      campaignName: `Europe Real Estate 100 — ${market.city}, ${market.country}`,
      country: market.country,
      city: market.city,
      industry: 'Real Estate',
      businessCategory: 'Real Estate Agency',
      targetLeads: ask,
      preferredService: 'Website Design & Development',
      businessSize: 'SMB',
      sources: ['openstreetmap'],
    });
    const sr = run.sourceResults[0];
    console.log(
      `  • ${market.city}, ${market.country}: +${run.insertedLeads.length} leads (dups=${run.duplicatesSkipped}) | total=${listLeads().length}/${TARGET_REAL_ESTATE_LEADS} [${sr?.status}]`
    );
    await new Promise((r) => setTimeout(r, 1100));
  }

  const allLeads = listLeads();
  console.log(`\n[STAGE 1 COMPLETE] Total European Real Estate businesses discovered: ${allLeads.length}\n`);

  // ---------------------------------------------------------------------------
  // PHASE 2: STRICT WEBSITE VERIFICATION + CONTACT/MX CHECK ON ALL 100 LEADS
  // ---------------------------------------------------------------------------
  console.log('[STAGE 2] Running 6-Step Website Verification (EU TLD DNS + HTTP + Directory Filter) & Live DNS MX on all leads...\n');
  let verifiedDone = 0;
  let noWebsiteTotal = 0;
  let hasWebsiteTotal = 0;
  let validEmailTotal = 0;

  await runPool(allLeads, 10, async (lead) => {
    const det = await runWebsiteDetection(lead);
    const contact = await runContactDiscoveryAndVerification(det.lead);
    verifiedDone += 1;
    if (det.websiteStatus === 'NO_WEBSITE_FOUND') noWebsiteTotal += 1;
    else hasWebsiteTotal += 1;
    if (contact.verification.status === 'VALID') validEmailTotal += 1;

    if (verifiedDone % 20 === 0 || verifiedDone === allLeads.length) {
      console.log(
        `  [VERIFY ${verifiedDone}/${allLeads.length}] NO_WEBSITE_FOUND=${noWebsiteTotal} | HAS_WEBSITE=${hasWebsiteTotal} | VALID_EMAILS=${validEmailTotal}`
      );
    }
  });

  const qualifiedLeads = listLeads().filter((l) => l.websiteStatus === 'NO_WEBSITE_FOUND');
  console.log(`\n[STAGE 2 COMPLETE] Verified ${allLeads.length} European Real Estate agencies:`);
  console.log(`  - Qualified (NO_WEBSITE_FOUND): ${qualifiedLeads.length}`);
  console.log(`  - Filtered out (Website exists/outdated/broken): ${hasWebsiteTotal}`);
  console.log(`  - Verified public VALID emails found across 100 leads: ${validEmailTotal}\n`);

  // ---------------------------------------------------------------------------
  // PHASE 3: RESEARCH + CUSTOM LUXURY REAL ESTATE WEBSITE GENERATION + QA AUDIT
  // ---------------------------------------------------------------------------
  console.log(`[STAGE 3] Researching & building bespoke 7-page Real Estate websites for all ${qualifiedLeads.length} NO_WEBSITE_FOUND agencies...\n`);
  let builtCount = 0;
  let qaPassedCount = 0;

  await runPool(qualifiedLeads, 6, async (lead) => {
    const res = await runBusinessResearch(lead);
    const proto = await generateWebsitePrototype(res.lead);
    await generatePersonalizedEmail(proto.lead, proto.prototype);
    builtCount += 1;
    if (proto.prototype.qualityCheckStatus === 'PASSED') qaPassedCount += 1;
    if (builtCount % 15 === 0 || builtCount === qualifiedLeads.length) {
      console.log(`  [BUILD ${builtCount}/${qualifiedLeads.length}] Prototypes generated & QA passed: ${qaPassedCount}/${builtCount}`);
    }
  });

  // Build root staging directory index + robots.txt + Netlify _headers (noindex protection!)
  const sitesRoot = getGeneratedSitesDir();
  const protos = listPrototypes();
  const leadsMap = new Map(listLeads().map((l) => [l.id, l]));

  fs.writeFileSync(path.join(sitesRoot, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
  fs.writeFileSync(path.join(sitesRoot, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n', 'utf8');

  const cardsHtml = protos
    .map((p) => {
      const l = leadsMap.get(p.leadId);
      return `<a class="card" href="./${p.slug}/index.html">
        <span class="tag">${l?.city || ''}, ${l?.country || ''} • QA ${p.qualityCheckScore}/100</span>
        <h3>${l?.businessName || p.slug}</h3>
        <p>${p.pages.length} pages • ${l?.email ? `Email: ${l.email} (${l.emailVerificationStatus})` : 'Email pending enrichment'}</p>
      </a>`;
    })
    .join('\n');

  fs.writeFileSync(
    path.join(sitesRoot, 'index.html'),
    `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>SactanX — European Real Estate Concept Previews</title>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    body { margin:0; font-family:'Poppins',sans-serif; background:#1E232B; color:#fff; padding:2.5rem 1.25rem; }
    .wrap { max-width:1180px; margin:0 auto; }
    .badge { display:inline-block; background:#FF6A00; color:#fff; font-size:11px; font-weight:700; padding:4px 10px; border-radius:4px; text-transform:uppercase; letter-spacing:0.08em; }
    h1 { margin:0.75rem 0 0.4rem; font-size:1.85rem; }
    p.sub { color:#9AA5B4; margin:0 0 2rem; font-size:0.95rem; }
    .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(290px,1fr)); gap:1rem; }
    .card { display:block; background:#252B35; border:1px solid #343D4C; border-radius:8px; padding:1.15rem; color:inherit; text-decoration:none; transition:border-color 0.15s ease; }
    .card:hover { border-color:#FF6A00; }
    .tag { font-size:11px; color:#FF8A33; font-weight:600; text-transform:uppercase; }
    .card h3 { margin:0.4rem 0 0.3rem; font-size:1rem; }
    .card p { margin:0; font-size:0.8rem; color:#9AA5B4; }
  </style>
</head>
<body>
  <div class="wrap">
    <span class="badge">SactanX Staging Hub</span>
    <h1>European Real Estate Website Concepts (${protos.length} Live Previews)</h1>
    <p class="sub">Prepared by <a href="https://sactanx.com" style="color:#FF6A00;">SactanX Digital Agency</a> — Unsolicited concept previews for demonstration only.</p>
    <div class="grid">${cardsHtml}</div>
  </div>
</body>
</html>`,
    'utf8'
  );

  // Final summary breakdown
  const metrics = getDashboardMetrics();
  const readyToSend = listLeads().filter(
    (l) => l.websiteStatus === 'NO_WEBSITE_FOUND' && l.emailVerificationStatus === 'VALID'
  );
  const byCountry: Record<string, { total: number; noWebsite: number; validEmails: number }> = {};
  for (const l of listLeads()) {
    byCountry[l.country] = byCountry[l.country] || { total: 0, noWebsite: 0, validEmails: 0 };
    byCountry[l.country].total += 1;
    if (l.websiteStatus === 'NO_WEBSITE_FOUND') byCountry[l.country].noWebsite += 1;
    if (l.websiteStatus === 'NO_WEBSITE_FOUND' && l.emailVerificationStatus === 'VALID') byCountry[l.country].validEmails += 1;
  }

  console.log('\n==============================================================================');
  console.log('EUROPEAN REAL ESTATE 100 — FINAL EXECUTION SUMMARY');
  console.log('==============================================================================');
  console.log('Country Breakdown:', JSON.stringify(byCountry, null, 2));
  console.log('Dashboard KPIs:', JSON.stringify(metrics, null, 2));
  console.log(`\nQualified NO_WEBSITE_FOUND leads with VERIFIED VALID public emails (${readyToSend.length}):`);
  for (const r of readyToSend) {
    const p = protos.find((pr) => pr.leadId === r.id);
    console.log(`  - ${r.businessName} (${r.city}, ${r.country}) | ${r.email} | ${p?.stagingUrl || p?.localPreviewUrl}`);
  }
}

main().catch((err) => {
  console.error('EUROPE REAL ESTATE 100 FAILED:', err);
  process.exit(1);
});
