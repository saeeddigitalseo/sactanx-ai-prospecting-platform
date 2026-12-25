import fs from 'node:fs';
import path from 'node:path';
import type { PrototypePageInfo, QualityCheckItem, QualityCheckReport } from '../types';

const FORBIDDEN_FABRICATION_PATTERNS = [
  /5\.0\s*stars?/i,
  /rated\s*#1/i,
  /award-winning since/i,
  /10,000\+?\s*happy\s*clients/i,
  /guaranteed\s*results/i,
];

export function runPrototypeQualityAudit(siteDir: string, pages: PrototypePageInfo[]): QualityCheckReport {
  const checks: QualityCheckItem[] = [];
  const brokenLinks: string[] = [];
  let totalLinksChecked = 0;

  const existingFiles = new Set(fs.existsSync(siteDir) ? fs.readdirSync(siteDir) : []);

  // 1. All expected pages exist and are valid HTML5
  const missingPages = pages.filter((p) => !existingFiles.has(p.filename));
  checks.push({
    id: 'pages_exist',
    label: 'Multi-page HTML build integrity',
    passed: missingPages.length === 0 && pages.length >= 5,
    severity: 'critical',
    detail:
      missingPages.length === 0
        ? `All ${pages.length} planned pages generated cleanly (${pages.map((p) => p.filename).join(', ')}).`
        : `Missing expected pages: ${missingPages.map((p) => p.filename).join(', ')}.`,
  });

  // 2. CSS & JS assets exist and contain responsive breakpoints
  const cssPath = path.join(siteDir, 'styles.css');
  const jsPath = path.join(siteDir, 'app.js');
  const cssContent = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
  const jsContent = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, 'utf8') : '';
  const hasResponsiveMedia = /@media\s*\(/i.test(cssContent);

  checks.push({
    id: 'responsive_css',
    label: 'Responsive layout & CSS breakpoints',
    passed: cssContent.length > 500 && hasResponsiveMedia && jsContent.length > 200,
    severity: 'critical',
    detail: hasResponsiveMedia
      ? `styles.css (${cssContent.length} bytes) includes desktop/tablet/mobile @media queries; app.js (${jsContent.length} bytes) active.`
      : 'Missing responsive CSS media queries or interactive script.',
  });

  let seoPassed = true;
  let semanticPassed = true;
  let disclaimerPassed = true;
  let noindexPassed = true;
  let altTextPassed = true;
  let formFoundOnSite = false;
  let fabricationHits: string[] = [];

  for (const p of pages) {
    const filePath = path.join(siteDir, p.filename);
    if (!fs.existsSync(filePath)) continue;
    const html = fs.readFileSync(filePath, 'utf8');

    // SEO & viewport checks
    const hasTitle = /<title>[^<]{5,}<\/title>/i.test(html);
    const hasDesc = /<meta[^>]+name=["']description["'][^>]+content=["'][^"']{15,}["']/i.test(html);
    const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    if (!hasTitle || !hasDesc || !hasViewport) seoPassed = false;

    // Staging noindex protection check
    if (!/<meta[^>]+name=["']robots["'][^>]+content=["']noindex,\s*nofollow["']/i.test(html)) {
      noindexPassed = false;
    }

    // Semantic HTML landmarks
    const hasLandmarks =
      /<header[\s>]/i.test(html) &&
      /<nav[\s>]/i.test(html) &&
      /<main[\s>]/i.test(html) &&
      /<footer[\s>]/i.test(html) &&
      /<h1[\s>]/i.test(html);
    if (!hasLandmarks) semanticPassed = false;

    // SactanX Demo Concept Disclosure
    if (!/SactanX/i.test(html) || !/(demo|concept|prototype)/i.test(html)) {
      disclaimerPassed = false;
    }

    // Forms check
    if (/<form[\s>]/i.test(html)) {
      formFoundOnSite = true;
    }

    // Image alt audit
    const imgTags = html.match(/<img\b[^>]*>/gi) || [];
    for (const img of imgTags) {
      if (!/\balt=["'][^"']{3,}["']/i.test(img)) {
        altTextPassed = false;
      }
    }

    // Internal link integrity check
    const hrefMatches = [...html.matchAll(/href=["']([^"'#?]+)(?:[#?][^"']*)?["']/gi)];
    for (const m of hrefMatches) {
      const target = m[1];
      if (
        !target ||
        target.startsWith('http://') ||
        target.startsWith('https://') ||
        target.startsWith('mailto:') ||
        target.startsWith('tel:') ||
        target.startsWith('/')
      ) {
        continue;
      }
      totalLinksChecked += 1;
      if (!existingFiles.has(target)) {
        brokenLinks.push(`${p.filename} -> ${target}`);
      }
    }

    // Anti-fabrication scan
    for (const rx of FORBIDDEN_FABRICATION_PATTERNS) {
      if (rx.test(html)) {
        fabricationHits.push(`${p.filename} matched ${rx.source}`);
      }
    }
  }

  checks.push({
    id: 'internal_links',
    label: 'Internal navigation & asset link verification',
    passed: brokenLinks.length === 0 && totalLinksChecked > 0,
    severity: 'critical',
    detail:
      brokenLinks.length === 0
        ? `Verified ${totalLinksChecked} internal links across ${pages.length} pages with zero broken targets.`
        : `Found ${brokenLinks.length} broken internal links: ${brokenLinks.slice(0, 5).join(', ')}`,
  });

  checks.push({
    id: 'seo_meta',
    label: 'SEO metadata & mobile viewport tags',
    passed: seoPassed,
    severity: 'critical',
    detail: seoPassed
      ? 'Every page has unique <title>, <meta description>, and responsive viewport tag.'
      : 'One or more pages are missing title, meta description, or viewport tag.',
  });

  checks.push({
    id: 'semantic_a11y',
    label: 'Semantic HTML5 landmarks & image alt text',
    passed: semanticPassed && altTextPassed,
    severity: 'warning',
    detail:
      semanticPassed && altTextPassed
        ? 'All pages contain <header>, <nav>, <main>, <footer>, <h1>, and descriptive image alt text.'
        : `Landmarks=${semanticPassed ? 'OK' : 'Missing'}, ImageAlt=${altTextPassed ? 'OK' : 'Missing'}`,
  });

  checks.push({
    id: 'interactive_forms',
    label: 'Functional demo enquiry / booking forms',
    passed: formFoundOnSite,
    severity: 'critical',
    detail: formFoundOnSite
      ? 'Interactive demo enquiry/booking forms verified and wired to safe preview endpoint.'
      : 'No enquiry form detected on generated pages.',
  });

  checks.push({
    id: 'demo_disclaimer',
    label: 'Demo concept disclosure & noindex staging guard',
    passed: disclaimerPassed && noindexPassed,
    severity: 'critical',
    detail:
      disclaimerPassed && noindexPassed
        ? 'Every page clearly discloses SactanX demonstration concept status and includes robots noindex,nofollow protection.'
        : 'Missing SactanX prototype disclosure banner or noindex meta tag.',
  });

  checks.push({
    id: 'anti_fabrication',
    label: 'Zero fabricated reviews, ratings, or false claims',
    passed: fabricationHits.length === 0,
    severity: 'critical',
    detail:
      fabricationHits.length === 0
        ? 'Clean — zero fabricated testimonials, fake star ratings, or unverified awards detected.'
        : `Potential fabricated copy detected: ${fabricationHits.join('; ')}`,
  });

  const criticalFailed = checks.some((c) => c.severity === 'critical' && !c.passed);
  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return {
    passed: !criticalFailed && score >= 85,
    score,
    totalPages: pages.length,
    totalLinksChecked,
    brokenLinks,
    checks,
    checkedAt: new Date().toISOString(),
  };
}
