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
  console.log('=== LIVE EUROPEAN SERVER HTTP & API VERIFICATION (http://localhost:3000) ===\n');

  await checkUrl('/', 200, 'SactanX');
  console.log('[PASS] GET / -> 200 OK (SactanX Dashboard HTML)');

  const dash = await checkUrl('/api/dashboard', 200);
  const dashJson = JSON.parse(dash.text);
  assert.ok(dashJson.metrics.websitesGenerated >= 5, 'Expected >= 5 generated prototypes');
  assert.ok(dashJson.leads.length >= 6, 'Expected >= 6 leads');
  console.log(`[PASS] GET /api/dashboard -> 200 OK (${dashJson.leads.length} leads, ${dashJson.prototypes.length} prototypes, ${dashJson.emails.length} emails)`);

  const expectedSites: Array<{ slug: string; pages: string[]; titleMatch: string }> = [
    {
      slug: 'kensington-oak-estates',
      pages: ['index.html', 'about.html', 'properties.html', 'buy.html', 'sell.html', 'rent.html', 'contact.html'],
      titleMatch: 'Kensington Oak Estates',
    },
    {
      slug: 'trattoria-bella-riva',
      pages: ['index.html', 'about.html', 'menu.html', 'gallery.html', 'reservations.html', 'contact.html'],
      titleMatch: 'Trattoria Bella Riva',
    },
    {
      slug: 'zahnstudio-mitte-dental',
      pages: ['index.html', 'about.html', 'treatments.html', 'doctors.html', 'appointments.html', 'contact.html'],
      titleMatch: 'Zahnstudio Mitte Dental',
    },
    {
      slug: 'van-dijk-precision-motors',
      pages: ['index.html', 'about.html', 'services.html', 'packages.html', 'booking.html', 'contact.html'],
      titleMatch: 'Van Dijk Precision Motors',
    },
    {
      slug: 'moreno-asociados-tax-advisory',
      pages: ['index.html', 'about.html', 'practice-areas.html', 'process.html', 'consultation.html', 'contact.html'],
      titleMatch: 'Moreno &amp; Asociados Tax Advisory',
    },
  ];

  for (const site of expectedSites) {
    const rootRes = await checkUrl(`/preview/${site.slug}/`, 200, site.titleMatch);
    assert.equal(rootRes.headers.get('x-robots-tag'), 'noindex, nofollow', 'Missing X-Robots-Tag noindex guard');
    for (const pg of site.pages) {
      await checkUrl(`/preview/${site.slug}/${pg}`, 200, 'SactanX Concept Preview');
    }
    await checkUrl(`/preview/${site.slug}/styles.css`, 200, '@media');
    await checkUrl(`/preview/${site.slug}/app.js`, 200, 'data-demo-form');
    await checkUrl(`/preview/${site.slug}/robots.txt`, 200, 'Disallow: /');
    console.log(`[PASS] /preview/${site.slug}/ -> All ${site.pages.length} pages + CSS + JS + robots.txt + X-Robots-Tag OK`);
  }

  const enqRes = await fetch(`${BASE}/api/prototypes/kensington-oak-estates/demo-enquiry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alex Carter',
      contact: '+44 20 7946 0000',
      serviceInterest: 'Buy Property',
      message: 'Verification test enquiry for a 2-bedroom apartment in South Kensington',
    }),
  });
  assert.equal(enqRes.status, 200);
  const enqJson = await enqRes.json();
  assert.equal(enqJson.ok, true);
  console.log(`[PASS] POST /api/prototypes/kensington-oak-estates/demo-enquiry -> 200 OK (id=${enqJson.enquiry.id})`);

  const zipRes = await fetch(`${BASE}/api/prototypes/kensington-oak-estates/export`);
  assert.equal(zipRes.status, 200);
  assert.equal(zipRes.headers.get('content-type'), 'application/zip');
  const zipBuf = await zipRes.arrayBuffer();
  assert.ok(zipBuf.byteLength > 2000, 'ZIP export must contain valid compressed site files');
  console.log(`[PASS] GET /api/prototypes/kensington-oak-estates/export -> 200 OK (${zipBuf.byteLength} bytes application/zip)`);

  const fileRes = await checkUrl('/api/prototypes/kensington-oak-estates/files?file=index.html', 200, 'Kensington Oak Estates');
  const fileJson = JSON.parse(fileRes.text);
  assert.ok(fileJson.files.includes('properties.html'), 'File list must include properties.html');
  console.log(`[PASS] GET /api/prototypes/kensington-oak-estates/files -> 200 OK (${fileJson.files.length} editable files)`);

  await checkUrl('/unsubscribe', 200, 'Email Opt-Out Preference');
  console.log('[PASS] GET /unsubscribe -> 200 OK');

  console.log('\nALL LIVE EUROPEAN HTTP, PREVIEW, API, ZIP EXPORT & COMPLIANCE ENDPOINTS VERIFIED!');
}

main().catch((err) => {
  console.error('LIVE SERVER CHECK FAILED:', err);
  process.exit(1);
});
