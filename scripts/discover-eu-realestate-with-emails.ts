import fs from 'node:fs';
import path from 'node:path';
import { runContactDiscoveryAndVerification } from '../src/lib/contacts';
import { createCampaign, getDashboardMetrics, getGeneratedSitesDir, insertLead, listLeads, listPrototypes, logActivity } from '../src/lib/db';
import { runWebsiteDetection } from '../src/lib/detection';
import { generateWebsitePrototype } from '../src/lib/generator';
import { generatePersonalizedEmail } from '../src/lib/outreach';
import { runBusinessResearch } from '../src/lib/research';

const PUBLIC_PREVIEW_BASE = (process.env.PUBLIC_PREVIEW_BASE_URL || 'https://sactanx-eu-previews.netlify.app').replace(/\/$/, '');

// Bounding boxes covering major European regions to query real estate offices with public email tags and no listed website
const EU_REGIONS: Array<{ label: string; country: string; fallbackCity: string; bbox: string }> = [
  { label: 'Germany (Berlin / Munich / NRW)', country: 'Germany', fallbackCity: 'Berlin', bbox: '47.5,6.0,53.6,14.5' },
  { label: 'United Kingdom & Ireland', country: 'United Kingdom', fallbackCity: 'London', bbox: '50.2,-6.5,55.8,1.7' },
  { label: 'France & Benelux', country: 'France', fallbackCity: 'Paris', bbox: '45.0,-1.5,52.6,6.8' },
  { label: 'Spain & Italy', country: 'Spain', fallbackCity: 'Madrid', bbox: '38.5,-4.5,46.0,13.5' },
];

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
      if (res.ok) return (await res.json()) as { elements?: Array<{ id: number; type: string; tags?: Record<string, string> }> };
    } catch {
      // Try next mirror
    }
  }
  return { elements: [] };
}

async function main() {
  process.env.PUBLIC_PREVIEW_BASE_URL = PUBLIC_PREVIEW_BASE;
  console.log('=== ENRICHING EUROPEAN REAL ESTATE WITH PUBLIC OSM EMAIL RECORDS (NO WEBSITE TAG) ===\n');

  const campaign = createCampaign({
    name: 'Europe Real Estate — Public Email No-Website Prospects',
    country: 'Europe',
    city: 'Multi-City EU',
    industry: 'Real Estate',
    businessCategory: 'Real Estate Agency',
    targetLeads: 40,
    preferredService: 'Website Design & Development',
    businessSize: 'SMB',
    sources: ['openstreetmap'],
  });

  const existingKeys = new Set(listLeads().map((l) => l.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const insertedIds: string[] = [];

  for (const reg of EU_REGIONS) {
    const q = `[out:json][timeout:20];(
      node["office"="estate_agent"]["name"]["email"][!"website"][!"contact:website"](${reg.bbox});
      node["office"="estate_agent"]["name"]["contact:email"][!"website"][!"contact:website"](${reg.bbox});
      way["office"="estate_agent"]["name"]["email"][!"website"][!"contact:website"](${reg.bbox});
      way["office"="estate_agent"]["name"]["contact:email"][!"website"][!"contact:website"](${reg.bbox});
    );out center 20;`;
    console.log(`[OSM EU EMAIL SCAN] ${reg.label}...`);
    const data = await queryOverpass(q);
    const now = new Date().toISOString();
    let addedHere = 0;

    for (const el of data.elements || []) {
      const tags = el.tags || {};
      const name = tags.name?.trim();
      const email = (tags.email || tags['contact:email'] || '').trim();
      if (!name || !email || !email.includes('@')) continue;
      const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const city = tags['addr:city'] || reg.fallbackCity;
      const country =
        tags['addr:country'] === 'DE'
          ? 'Germany'
          : tags['addr:country'] === 'FR'
            ? 'France'
            : tags['addr:country'] === 'NL'
              ? 'Netherlands'
              : tags['addr:country'] === 'ES'
                ? 'Spain'
                : tags['addr:country'] === 'IT'
                  ? 'Italy'
                  : tags['addr:country'] === 'GB' || tags['addr:country'] === 'UK'
                    ? 'United Kingdom'
                    : tags['addr:country'] === 'IE'
                      ? 'Ireland'
                      : tags['addr:country'] === 'AT'
                        ? 'Austria'
                        : tags['addr:country'] === 'BE'
                          ? 'Belgium'
                          : tags['addr:country'] === 'CH'
                            ? 'Switzerland'
                            : reg.country;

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
          email: { source: `OpenStreetMap Public Email Tag (${el.type}/${el.id})`, collectedAt: now, verified: false },
          ...(phone ? { phone: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true } } : {}),
          ...(address ? { address: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true } } : {}),
        },
      });
      insertedIds.push(lead.id);
      addedHere += 1;
      logActivity(lead.id, 'LEAD_DISCOVERED', `Discovered ${lead.businessName} (${lead.city}, ${lead.country}) with public OSM email`, {
        campaignId: campaign.id,
      });
      if (addedHere >= 10) break;
    }
    console.log(`  -> Added ${addedHere} leads with public email tags`);
    await new Promise((r) => setTimeout(r, 1200));
  }

  console.log(`\nRunning strict 6-Step Detection + Live DNS MX + Research + Prototype + Email Draft on ${insertedIds.length} email-bearing EU Real Estate leads...\n`);
  let qualifiedWithValidEmail = 0;
  let gatedOut = 0;

  for (const id of insertedIds) {
    const lead = listLeads().find((l) => l.id === id);
    if (!lead) continue;
    const det = await runWebsiteDetection(lead);
    const contact = await runContactDiscoveryAndVerification(det.lead);
    if (det.websiteStatus !== 'NO_WEBSITE_FOUND') {
      gatedOut += 1;
      console.log(`  [GATED] ${lead.businessName} (${lead.city}) -> ${det.websiteStatus} (${det.websiteUrlFound})`);
      continue;
    }
    const res = await runBusinessResearch(contact.lead);
    const proto = await generateWebsitePrototype(res.lead);
    await generatePersonalizedEmail(proto.lead, proto.prototype);
    if (contact.verification.status === 'VALID') {
      qualifiedWithValidEmail += 1;
      console.log(`  [READY] ${lead.businessName} (${lead.city}, ${lead.country}) | ${contact.lead.email} | QA ${proto.prototype.qualityCheckScore}/100 | ${proto.prototype.stagingUrl}`);
    }
  }

  // Rebuild staging index.html so all newly generated prototypes are listed on https://sactanx-eu-previews.netlify.app/
  const sitesRoot = getGeneratedSitesDir();
  const protos = listPrototypes();
  const leadsMap = new Map(listLeads().map((l) => [l.id, l]));
  const cardsHtml = protos
    .map((p) => {
      const l = leadsMap.get(p.leadId);
      const badge = l?.emailVerificationStatus === 'VALID' ? ' • VALID EMAIL' : '';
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

  console.log('\n=== ENRICHMENT SUMMARY ===');
  console.log(`Added: ${insertedIds.length} | Gated (live website found on email domain/DNS): ${gatedOut} | Qualified NO_WEBSITE + VALID EMAIL: ${qualifiedWithValidEmail}`);
  console.log('Updated KPIs:', JSON.stringify(getDashboardMetrics(), null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
