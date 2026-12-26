import assert from 'node:assert/strict';

const BASE = 'http://localhost:3000';

async function checkUrl(path: string, expectedStatus = 200, expectedSubstring?: string) {
  const res = await fetch(`${BASE}${path}`, { redirect: 'follow' });
  assert.equal(res.status, expectedStatus, `Expected HTTP ${expectedStatus} for ${path}, got ${res.status}`);
  const text = await res.text();
  if (expectedSubstring) {
    assert.ok(text.includes(expectedSubstring), `Expected "${expectedSubstring}" in response from ${path}`);
  }
  return { status: res.status, headers: res.headers, text };
}

async function main() {
  console.log('=== LIVE SERVER HTTP, PREVIEW, FORM, ZIP & COMPLIANCE VERIFICATION (http://localhost:3000) ===\n');

  await checkUrl('/', 200, 'SactanX');
  console.log('[PASS] GET / -> 200 OK (SactanX Dashboard HTML)');

  const dash = await checkUrl('/api/dashboard', 200);
  const dashJson = JSON.parse(dash.text);
  assert.ok(dashJson.metrics.websitesGenerated >= 5, 'Expected >= 5 generated prototypes');
  assert.ok(dashJson.leads.length >= 6, 'Expected >= 6 leads');
  console.log(`[PASS] GET /api/dashboard -> 200 OK (${dashJson.leads.length} leads, ${dashJson.prototypes.length} prototypes, ${dashJson.emails.length} emails)`);

  const expectedSites: Array<{ slug: string; pages: string[]; titleMatch: string; layoutAttr: string }> = [
    {
      slug: 'aamir-awan-real-estate',
      pages: ['index.html', 'about.html', 'properties.html', 'buy.html', 'sell.html', 'rent.html', 'contact.html'],
      titleMatch: 'Aamir Awan Real Estate',
      layoutAttr: 'data-layout="editorial"',
    },
    {
      slug: 'saffron-tandoor-kitchen',
      pages: ['index.html', 'about.html', 'menu.html', 'gallery.html', 'reservations.html', 'contact.html'],
      titleMatch: 'Saffron &amp; Tandoor Kitchen',
      layoutAttr: 'data-layout="split"',
    },
    {
      slug: 'margalla-smile-dental-clinic',
      pages: ['index.html', 'about.html', 'treatments.html', 'doctors.html', 'appointments.html', 'contact.html'],
      titleMatch: 'Margalla Smile Dental Clinic',
      layoutAttr: 'data-layout="clinical"',
    },
    {
      slug: 'potohar-precision-auto-care',
      pages: ['index.html', 'about.html', 'services.html', 'packages.html', 'booking.html', 'contact.html'],
      titleMatch: 'Potohar Precision Auto Care',
      layoutAttr: 'data-layout="industrial"',
    },
    {
      slug: 'qureshi-co-corporate-tax-advisory',
      pages: ['index.html', 'about.html', 'practice-areas.html', 'process.html', 'consultation.html', 'contact.html'],
      titleMatch: 'Qureshi &amp; Co. Corporate Tax Advisory',
      layoutAttr: 'data-layout="classic"',
    },
  ];

  for (const site of expectedSites) {
    const rootRes = await checkUrl(`/preview/${site.slug}/`, 200, site.titleMatch);
    assert.ok(rootRes.text.includes(site.layoutAttr), `Expected distinct layout attribute ${site.layoutAttr} on ${site.slug}`);
    assert.equal(rootRes.headers.get('x-robots-tag'), 'noindex, nofollow', 'Missing X-Robots-Tag noindex guard');
    for (const pg of site.pages) {
      await checkUrl(`/preview/${site.slug}/${pg}`, 200, 'SactanX Concept Preview');
    }
    await checkUrl(`/preview/${site.slug}/styles.css`, 200, '@media');
    await checkUrl(`/preview/${site.slug}/app.js`, 200, 'data-demo-form');
    await checkUrl(`/preview/${site.slug}/robots.txt`, 200, 'Disallow: /');
    console.log(`[PASS] /preview/${site.slug}/ -> All ${site.pages.length} pages + distinct layout (${site.layoutAttr}) + CSS/JS/robots/noindex OK`);
  }

  const enqRes = await fetch(`${BASE}/api/prototypes/aamir-awan-real-estate/demo-enquiry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Tariq Mahmood',
      contact: '+92 300 5550999',
      serviceInterest: 'Buy Property',
      message: 'Verification test enquiry for a 10 Marla plot in Bahria Safari Valley, Rawalpindi',
    }),
  });
  assert.equal(enqRes.status, 200);
  const enqJson = await enqRes.json();
  assert.equal(enqJson.ok, true);
  console.log(`[PASS] POST /api/prototypes/aamir-awan-real-estate/demo-enquiry -> 200 OK (id=${enqJson.enquiry.id})`);

  const zipRes = await fetch(`${BASE}/api/prototypes/aamir-awan-real-estate/export`);
  assert.equal(zipRes.status, 200);
  assert.equal(zipRes.headers.get('content-type'), 'application/zip');
  const zipBuf = await zipRes.arrayBuffer();
  assert.ok(zipBuf.byteLength > 2000, 'ZIP export must contain valid compressed site files');
  console.log(`[PASS] GET /api/prototypes/aamir-awan-real-estate/export -> 200 OK (${zipBuf.byteLength} bytes application/zip)`);

  const fileRes = await checkUrl('/api/prototypes/aamir-awan-real-estate/files?file=index.html', 200, 'Aamir Awan Real Estate');
  const fileJson = JSON.parse(fileRes.text);
  assert.ok(fileJson.files.includes('properties.html'), 'File list must include properties.html');
  console.log(`[PASS] GET /api/prototypes/aamir-awan-real-estate/files -> 200 OK (${fileJson.files.length} editable files)`);

  const fuRes = await fetch(`${BASE}/api/outreach/process-followups`, { method: 'POST' });
  assert.equal(fuRes.status, 200);
  const fuJson = await fuRes.json();
  assert.equal(fuJson.ok, true);
  console.log(`[PASS] POST /api/outreach/process-followups -> 200 OK (sent=${fuJson.sentCount}, cancelled=${fuJson.cancelledCount})`);

  await checkUrl('/unsubscribe', 200, 'Email Opt-Out Preference');
  console.log('[PASS] GET /unsubscribe -> 200 OK');

  console.log('\nALL LIVE HTTP, DISTINCT PREVIEW, FORM, ZIP, FOLLOW-UP & COMPLIANCE ENDPOINTS VERIFIED!');
}

main().catch((err) => {
  console.error('LIVE SERVER CHECK FAILED:', err);
  process.exit(1);
});
