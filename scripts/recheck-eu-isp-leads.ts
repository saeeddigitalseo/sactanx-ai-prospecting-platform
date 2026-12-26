import fs from 'node:fs';
import path from 'node:path';
import { runContactDiscoveryAndVerification } from '../src/lib/contacts';
import { getGeneratedSitesDir, listLeads, listPrototypes } from '../src/lib/db';
import { runWebsiteDetection } from '../src/lib/detection';
import { generateWebsitePrototype } from '../src/lib/generator';
import { generatePersonalizedEmail } from '../src/lib/outreach';
import { runBusinessResearch } from '../src/lib/research';

async function main() {
  process.env.PUBLIC_PREVIEW_BASE_URL = 'https://sactanx-eu-previews.netlify.app';
  const ispDomains = ['sfr.fr', 't-online.de', 'libero.it', 'wanadoo.fr', 'orange.fr'];
  const toRecheck = listLeads().filter(
    (l) => l.websiteUrlFound && ispDomains.some((d) => l.websiteUrlFound!.includes(d))
  );
  console.log('Re-checking EU ISP-webmail leads:', toRecheck.length);

  for (const lead of toRecheck) {
    const cleanLead = { ...lead, websiteUrlFound: null };
    const det = await runWebsiteDetection(cleanLead);
    const contact = await runContactDiscoveryAndVerification(det.lead);
    if (det.websiteStatus === 'NO_WEBSITE_FOUND') {
      const res = await runBusinessResearch(contact.lead);
      const proto = await generateWebsitePrototype(res.lead);
      await generatePersonalizedEmail(proto.lead, proto.prototype);
      console.log('  [QUALIFIED]', lead.businessName, '|', contact.lead.email, '|', proto.prototype.stagingUrl);
    }
  }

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

  const ready = listLeads().filter((l) => l.websiteStatus === 'NO_WEBSITE_FOUND' && l.emailVerificationStatus === 'VALID');
  console.log(`\nTotal live prototypes ready for Netlify deploy: ${protos.length}`);
  console.log(`Total NO_WEBSITE_FOUND with VERIFIED VALID EMAIL: ${ready.length}`);
  for (const r of ready) {
    const p = protos.find((x) => x.leadId === r.id);
    console.log(`  * ${r.businessName} (${r.city}, ${r.country}) | ${r.email} | ${p?.stagingUrl}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
