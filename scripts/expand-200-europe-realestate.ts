import fs from 'node:fs';
import path from 'node:path';
import { runContactDiscoveryAndVerification } from '../src/lib/contacts';
import {
  createCampaign,
  getDashboardMetrics,
  getGeneratedSitesDir,
  insertLead,
  listLeads,
  listPrototypes,
  logActivity,
  updateLead,
} from '../src/lib/db';
import { runWebsiteDetection } from '../src/lib/detection';
import { generateWebsitePrototype } from '../src/lib/generator';
import { generatePersonalizedEmail } from '../src/lib/outreach';
import { runBusinessResearch } from '../src/lib/research';
import type { Lead } from '../src/lib/types';

const PUBLIC_PREVIEW_BASE = 'https://sactanx-eu-previews.netlify.app';

// Broad European regions specifically querying real estate agencies WITHOUT website tags (email-bearing first, then general)
const EU_WAVES: Array<{ label: string; country: string; fallbackCity: string; bbox: string; limit: number }> = [
  { label: 'UK South & Midlands', country: 'United Kingdom', fallbackCity: 'Birmingham', bbox: '50.5,-3.2,53.2,1.5', limit: 30 },
  { label: 'UK North & Scotland', country: 'United Kingdom', fallbackCity: 'Edinburgh', bbox: '53.2,-4.8,56.2,-0.8', limit: 25 },
  { label: 'Germany North & West', country: 'Germany', fallbackCity: 'Hamburg', bbox: '50.5,6.0,54.0,11.8', limit: 30 },
  { label: 'Germany South & Austria', country: 'Germany', fallbackCity: 'Stuttgart', bbox: '47.2,7.8,50.5,16.5', limit: 30 },
  { label: 'France North & Paris', country: 'France', fallbackCity: 'Lyon', bbox: '45.5,-1.5,50.8,7.5', limit: 30 },
  { label: 'France South', country: 'France', fallbackCity: 'Marseille', bbox: '42.6,-1.0,45.6,7.4', limit: 25 },
  { label: 'Spain & Portugal', country: 'Spain', fallbackCity: 'Valencia', bbox: '36.5,-9.3,43.5,3.3', limit: 35 },
  { label: 'Italy North & Central', country: 'Italy', fallbackCity: 'Rome', bbox: '41.5,7.2,46.2,14.2', limit: 35 },
  { label: 'Netherlands & Belgium', country: 'Netherlands', fallbackCity: 'Rotterdam', bbox: '50.2,2.8,53.2,7.0', limit: 30 },
  { label: 'Poland & Czechia', country: 'Poland', fallbackCity: 'Warsaw', bbox: '49.2,13.5,54.2,21.5', limit: 25 },
  { label: 'Ireland & Switzerland', country: 'Switzerland', fallbackCity: 'Zurich', bbox: '46.0,6.0,47.8,10.2', limit: 20 },
];

const COUNTRY_CODE_MAP: Record<string, string> = {
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  IE: 'Ireland',
  DE: 'Germany',
  AT: 'Austria',
  CH: 'Switzerland',
  NL: 'Netherlands',
  BE: 'Belgium',
  FR: 'France',
  ES: 'Spain',
  PT: 'Portugal',
  IT: 'Italy',
  PL: 'Poland',
  CZ: 'Czech Republic',
  SE: 'Sweden',
  DK: 'Denmark',
};

async function queryOverpass(query: string) {
  const mirrors = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  for (const m of mirrors) {
    try {
      const res = await fetch(m, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'SactanX-Prospecting-Platform/1.0 (https://sactanx.com)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(18000),
      });
      if (res.ok) {
        return (await res.json()) as { elements?: Array<{ id: number; type: string; tags?: Record<string, string> }> };
      }
    } catch {
      // failover to next mirror
    }
  }
  return { elements: [] };
}

async function runPool<T>(items: T[], concurrency: number, fn: (item: T, i: number) => Promise<void>) {
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const cur = idx++;
      await fn(items[cur], cur);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
}

function isLikelyNonRealEstateNoise(tags: Record<string, string>, name: string): boolean {
  if (tags.amenity && /bar|pub|restaurant|cafe|fast_food|nightclub/i.test(tags.amenity)) return true;
  if (/^(the joint|chez le )/i.test(name.trim())) return true;
  return false;
}

async function main() {
  process.env.PUBLIC_PREVIEW_BASE_URL = PUBLIC_PREVIEW_BASE;
  console.log('===============================================================================');
  console.log('SACTANX — EXPANDING +200 EUROPEAN REAL ESTATE LEADS (STRICT VERIFICATION MODE)');
  console.log('===============================================================================\n');

  // STEP A: Re-verify existing NO_WEBSITE_FOUND + VALID email leads with our upgraded 4-variant (https/www/http) detector!
  const existingEmailCandidates = listLeads().filter(
    (l) => l.websiteStatus === 'NO_WEBSITE_FOUND' && l.emailVerificationStatus === 'VALID'
  );
  console.log(`[STEP A] Strictly re-verifying ${existingEmailCandidates.length} existing VALID-email leads across https/www/http...`);
  let prunedExisting = 0;
  for (const lead of existingEmailCandidates) {
    if (/^(the joint|chez le )/i.test(lead.businessName.trim())) {
      updateLead(lead.id, { outreachStatus: 'DISQUALIFIED', websiteStatus: 'WEBSITE_STATUS_UNCLEAR' });
      prunedExisting += 1;
      console.log(`  [PRUNED NOISE] ${lead.businessName} (${lead.city})`);
      continue;
    }
    const det = await runWebsiteDetection(lead);
    if (det.websiteStatus !== 'NO_WEBSITE_FOUND') {
      prunedExisting += 1;
      console.log(`  [PRUNED — SITE ACTUALLY EXISTS] ${lead.businessName} -> ${det.websiteStatus} (${det.websiteUrlFound})`);
    }
  }
  console.log(`  Done Step A: pruned ${prunedExisting} false-positive / noisy leads.\n`);

  // STEP B: Discover +200 MORE real European Real Estate businesses (prioritizing email-bearing records with NO website tag!)
  const campaign = createCampaign({
    name: 'Europe Real Estate — +200 Expansion Wave',
    country: 'Europe',
    city: 'Pan-European',
    industry: 'Real Estate',
    businessCategory: 'Real Estate Agency',
    targetLeads: 200,
    preferredService: 'Website Design & Development',
    businessSize: 'SMB',
    sources: ['openstreetmap'],
  });

  const TARGET_NEW = 200;
  const seenKeys = new Set(listLeads().map((l) => l.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const newLeadIds: string[] = [];

  console.log('[STEP B1] Pass 1 — Discovering European Real Estate agencies WITH public email tags & NO website tag...');
  for (const wave of EU_WAVES) {
    if (newLeadIds.length >= TARGET_NEW) break;
    const q = `[out:json][timeout:20];(
      node["office"="estate_agent"]["name"]["email"][!"website"][!"contact:website"](${wave.bbox});
      node["office"="estate_agent"]["name"]["contact:email"][!"website"][!"contact:website"](${wave.bbox});
      way["office"="estate_agent"]["name"]["email"][!"website"][!"contact:website"](${wave.bbox});
      way["office"="estate_agent"]["name"]["contact:email"][!"website"][!"contact:website"](${wave.bbox});
    );out center 35;`;
    const data = await queryOverpass(q);
    const now = new Date().toISOString();
    let added = 0;

    for (const el of data.elements || []) {
      if (newLeadIds.length >= TARGET_NEW) break;
      const tags = el.tags || {};
      const name = tags.name?.trim();
      const email = (tags.email || tags['contact:email'] || '').trim();
      if (!name || !email || !email.includes('@')) continue;
      if (isLikelyNonRealEstateNoise(tags, name)) continue;
      const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key.length < 3 || seenKeys.has(key)) continue;
      seenKeys.add(key);

      const country = COUNTRY_CODE_MAP[(tags['addr:country'] || '').toUpperCase()] || wave.country;
      const city = tags['addr:city'] || wave.fallbackCity;
      const phone = tags.phone || tags['contact:phone'] || null;
      const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:postcode'], city, country].filter(Boolean).join(', ');

      const lead = insertLead({
        campaignId: campaign.id,
        businessName: name,
        industry: 'Real Estate',
        businessCategory: 'Real Estate Agency',
        country,
        city,
        area: tags['addr:suburb'] || tags['addr:neighbourhood'] || null,
        address: address || `${city}, ${country}`,
        phone,
        whatsappPhone: phone ? phone.replace(/[^\d+]/g, '') : null,
        gbpUrl: `https://maps.google.com/?q=${encodeURIComponent(`${name} ${city} ${country}`)}`,
        facebookUrl: tags['contact:facebook']?.startsWith('http') ? tags['contact:facebook'] : null,
        instagramUrl: tags['contact:instagram']?.startsWith('http') ? tags['contact:instagram'] : null,
        email,
        emailSource: `OpenStreetMap Public Listing (${el.type}/${el.id})`,
        websiteUrlFound: null,
        recommendedService: 'Website Design & Development',
        dataProvenance: {
          businessName: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true },
          email: { source: `OpenStreetMap Public Email (${el.type}/${el.id})`, collectedAt: now, verified: false },
          ...(phone ? { phone: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true } } : {}),
          ...(address ? { address: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true } } : {}),
        },
      });
      newLeadIds.push(lead.id);
      added += 1;
      if (added >= wave.limit) break;
    }
    console.log(`  • ${wave.label} (email pass): +${added} | new total=${newLeadIds.length}/${TARGET_NEW}`);
    await new Promise((r) => setTimeout(r, 900));
  }

  // Pass 2: If fewer than 200 added from email-bearing pass, top up to exactly +200 with no-website-tag EU estate agents
  if (newLeadIds.length < TARGET_NEW) {
    console.log(`\n[STEP B2] Pass 2 — Topping up remaining ${TARGET_NEW - newLeadIds.length} European Real Estate agencies (no website tag)...`);
    for (const wave of EU_WAVES) {
      if (newLeadIds.length >= TARGET_NEW) break;
      const need = Math.min(25, TARGET_NEW - newLeadIds.length);
      const q = `[out:json][timeout:20];(
        node["office"="estate_agent"]["name"][!"website"][!"contact:website"](${wave.bbox});
      );out center ${need + 15};`;
      const data = await queryOverpass(q);
      const now = new Date().toISOString();
      let added = 0;

      for (const el of data.elements || []) {
        if (newLeadIds.length >= TARGET_NEW) break;
        const tags = el.tags || {};
        const name = tags.name?.trim();
        if (!name || isLikelyNonRealEstateNoise(tags, name)) continue;
        const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (key.length < 3 || seenKeys.has(key)) continue;
        seenKeys.add(key);

        const country = COUNTRY_CODE_MAP[(tags['addr:country'] || '').toUpperCase()] || wave.country;
        const city = tags['addr:city'] || wave.fallbackCity;
        const phone = tags.phone || tags['contact:phone'] || null;
        const email = (tags.email || tags['contact:email'] || '').trim() || null;
        const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:postcode'], city, country].filter(Boolean).join(', ');

        const lead = insertLead({
          campaignId: campaign.id,
          businessName: name,
          industry: 'Real Estate',
          businessCategory: 'Real Estate Agency',
          country,
          city,
          area: tags['addr:suburb'] || tags['addr:neighbourhood'] || null,
          address: address || `${city}, ${country}`,
          phone,
          whatsappPhone: phone ? phone.replace(/[^\d+]/g, '') : null,
          gbpUrl: `https://maps.google.com/?q=${encodeURIComponent(`${name} ${city} ${country}`)}`,
          facebookUrl: tags['contact:facebook']?.startsWith('http') ? tags['contact:facebook'] : null,
          instagramUrl: tags['contact:instagram']?.startsWith('http') ? tags['contact:instagram'] : null,
          email,
          emailSource: email ? `OpenStreetMap Public Listing (${el.type}/${el.id})` : null,
          websiteUrlFound: null,
          recommendedService: 'Website Design & Development',
          dataProvenance: {
            businessName: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true },
            ...(phone ? { phone: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true } } : {}),
            ...(address ? { address: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true } } : {}),
          },
        });
        newLeadIds.push(lead.id);
        added += 1;
        if (added >= need) break;
      }
      console.log(`  • ${wave.label} (top-up): +${added} | new total=${newLeadIds.length}/${TARGET_NEW}`);
      await new Promise((r) => setTimeout(r, 900));
    }
  }

  // STEP C: Strictly verify ALL new leads FIRST (4-variant HTTPS/HTTP/www + EU TLD DNS + MX verification)
  const newLeadMap = new Map(listLeads().map((l) => [l.id, l]));
  const newLeads = newLeadIds.map((id) => newLeadMap.get(id)!).filter(Boolean);
  console.log(`\n[STEP C] Strictly verifying all ${newLeads.length} newly discovered European Real Estate agencies (concurrency=12)...`);

  let checked = 0;
  let qualifiedNew: Lead[] = [];
  let gatedNew = 0;
  let validEmailNew = 0;

  await runPool(newLeads, 12, async (lead) => {
    const det = await runWebsiteDetection(lead);
    const contact = await runContactDiscoveryAndVerification(det.lead);
    checked += 1;
    if (det.websiteStatus === 'NO_WEBSITE_FOUND') {
      qualifiedNew.push(contact.lead);
      if (contact.verification.status === 'VALID') validEmailNew += 1;
    } else {
      gatedNew += 1;
    }
    if (checked % 40 === 0 || checked === newLeads.length) {
      console.log(
        `  [VERIFY ${checked}/${newLeads.length}] NO_WEBSITE=${qualifiedNew.length} | HAS_WEBSITE=${gatedNew} | VALID_EMAIL_NO_SITE=${validEmailNew}`
      );
    }
  });

  // STEP D: Research + Build bespoke 7-page luxury interactive Real Estate websites + Conversion-Psychology Email Drafts
  console.log(`\n[STEP D] Building bespoke 7-page luxury interactive Real Estate prototypes for ${qualifiedNew.length} verified NO_WEBSITE_FOUND agencies...`);
  let built = 0;
  await runPool(qualifiedNew, 8, async (lead) => {
    const res = await runBusinessResearch(lead);
    const proto = await generateWebsitePrototype(res.lead);
    await generatePersonalizedEmail(proto.lead, proto.prototype);
    built += 1;
    if (built % 25 === 0 || built === qualifiedNew.length) {
      console.log(`  [BUILD ${built}/${qualifiedNew.length}] Luxury prototypes built & psychology emails drafted.`);
    }
  });

  // STEP E: Rebuild clean staging hub index.html + robots.txt + _headers + netlify.toml
  const sitesRoot = getGeneratedSitesDir();
  const allLeads = listLeads();
  const leadsById = new Map(allLeads.map((l) => [l.id, l]));
  const activeProtos = listPrototypes().filter((p) => leadsById.get(p.leadId)?.websiteStatus === 'NO_WEBSITE_FOUND');

  fs.writeFileSync(path.join(sitesRoot, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
  fs.writeFileSync(path.join(sitesRoot, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n', 'utf8');
  fs.writeFileSync(
    path.join(sitesRoot, 'netlify.toml'),
    `[build]\n  publish = "."\n\n[[headers]]\n  for = "/*"\n  [headers.values]\n    X-Robots-Tag = "noindex, nofollow"\n`,
    'utf8'
  );

  const sortedProtos = [...activeProtos].sort((a, b) => {
    const la = leadsById.get(a.leadId);
    const lb = leadsById.get(b.leadId);
    const sa = la?.emailVerificationStatus === 'VALID' ? 1 : 0;
    const sb = lb?.emailVerificationStatus === 'VALID' ? 1 : 0;
    return sb - sa;
  });

  const cardsHtml = sortedProtos
    .map((p) => {
      const l = leadsById.get(p.leadId);
      const badge = l?.emailVerificationStatus === 'VALID' ? ' • VERIFIED EMAIL' : '';
      return `<a class="card" href="./${p.slug}/index.html">
        <span class="tag">${l?.city || ''}, ${l?.country || ''} • QA ${p.qualityCheckScore}/100${badge}</span>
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
  <title>SactanX — European Real Estate Concept Previews (${activeProtos.length})</title>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    body { margin:0; font-family:'Poppins',sans-serif; background:#1E232B; color:#fff; padding:2.5rem 1.25rem; }
    .wrap { max-width:1200px; margin:0 auto; }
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
    <h1>European Real Estate Website Concepts (${activeProtos.length} Live Previews)</h1>
    <p class="sub">Prepared by <a href="https://sactanx.com" style="color:#FF6A00;">SactanX Digital Agency</a> — Unsolicited demonstration concepts only.</p>
    <div class="grid">${cardsHtml}</div>
  </div>
</body>
</html>`,
    'utf8'
  );

  const readyToEmail = allLeads.filter(
    (l) => l.websiteStatus === 'NO_WEBSITE_FOUND' && l.emailVerificationStatus === 'VALID' && l.outreachStatus !== 'DISQUALIFIED'
  );
  logActivity(null, 'EUROPE_200_COMPLETE', `Added ${newLeadIds.length} European Real Estate leads; ${readyToEmail.length} strictly verified ready for email outreach.`);

  console.log('\n===============================================================================');
  console.log('EUROPE +200 REAL ESTATE EXPANSION COMPLETE');
  console.log('===============================================================================');
  console.log('Overall CRM KPIs:', JSON.stringify(getDashboardMetrics(), null, 2));
  console.log(`\nSTRICTLY DOUBLE-VERIFIED NO_WEBSITE_FOUND + VALID EMAIL LEADS (${readyToEmail.length}):`);
  for (const r of readyToEmail) {
    const p = activeProtos.find((x) => x.leadId === r.id);
    console.log(`  * ${r.businessName} (${r.city}, ${r.country}) | ${r.email} | ${p?.stagingUrl}`);
  }
}

main().catch((err) => {
  console.error('EXPANSION FAILED:', err);
  process.exit(1);
});
