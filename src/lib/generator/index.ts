import fs from 'node:fs';
import path from 'node:path';
import { getAppConfig } from '../config';
import { ensureUniqueSlug, getGeneratedSitesDir, getPrototypeByLeadId, logActivity, updateLead, upsertPrototype } from '../db';
import { runBusinessResearch } from '../research';
import type { BusinessResearchBrief, Lead, Prototype, PrototypePageInfo, SitemapPagePlan } from '../types';
import { runPrototypeQualityAudit } from './qualityCheck';
import { getIndustryThemeVariant, INDUSTRY_THEMES, type IndustryThemeConfig } from './themes';

function extractOpeningHours(lead: Lead): string {
  const fromProv = lead.dataProvenance?.openingHours?.source;
  if (fromProv && fromProv.trim().length > 2) {
    return fromProv.replace(/^OSM\s*opening_hours:\s*/i, '').trim();
  }
  const match = lead.description?.match(/Hours:\s*([^|•;\n]+)/i);
  if (match?.[1]?.trim()) return match[1].trim();
  return 'Monday – Saturday (Contact desk for appointment times)';
}

function buildMapsUrl(lead: Lead): string {
  if (lead.gbpUrl) return lead.gbpUrl;
  const query = [lead.businessName, lead.address || `${lead.area ? `${lead.area}, ` : ''}${lead.city}, ${lead.country}`]
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface RegionalContext {
  phonePlaceholder: string;
  currency: string;
  sampleNamePlaceholder: string;
  isPakistan: boolean;
  isUk: boolean;
  isEurope: boolean;
}

function getRegionalContext(country: string): RegionalContext {
  const c = country.toLowerCase();
  if (c.includes('pakistan')) {
    return {
      phonePlaceholder: '+92 300 XXXXXXX',
      currency: 'PKR',
      sampleNamePlaceholder: 'e.g. Tariq Mahmood',
      isPakistan: true,
      isUk: false,
      isEurope: false,
    };
  }
  if (c.includes('united kingdom') || c === 'uk' || c.includes('england') || c.includes('scotland')) {
    return {
      phonePlaceholder: '+44 20 XXXX XXXX',
      currency: 'GBP',
      sampleNamePlaceholder: 'e.g. Alex Carter',
      isPakistan: false,
      isUk: true,
      isEurope: true,
    };
  }
  if (/(germany|italy|france|spain|netherlands|ireland|switzerland|belgium|austria|portugal|sweden|poland)/.test(c)) {
    return {
      phonePlaceholder: '+49 / +39 / +31 ...',
      currency: 'EUR',
      sampleNamePlaceholder: 'e.g. Lukas Meyer',
      isPakistan: false,
      isUk: false,
      isEurope: true,
    };
  }
  if (c.includes('uae') || c.includes('emirates') || c.includes('dubai')) {
    return {
      phonePlaceholder: '+971 5X XXX XXXX',
      currency: 'AED',
      sampleNamePlaceholder: 'e.g. Omar Al Mansoori',
      isPakistan: false,
      isUk: false,
      isEurope: false,
    };
  }
  return {
    phonePlaceholder: '+1 (XXX) XXX-XXXX',
    currency: 'Local Currency',
    sampleNamePlaceholder: 'e.g. Jordan Taylor',
    isPakistan: false,
    isUk: false,
    isEurope: false,
  };
}

interface CopyDeck {
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  aboutLead: string;
  ctaBandTitle: string;
  ctaBandBody: string;
}

function buildGroundedCopyDeck(lead: Lead, brief: BusinessResearchBrief): CopyDeck {
  const areaOrCity = lead.area ? `${lead.area}, ${lead.city}` : `${lead.city}, ${lead.country}`;
  switch (brief.industryArchetype) {
    case 'real_estate':
      return {
        heroEyebrow: `${areaOrCity} • Bespoke Property Advisory`,
        heroHeadline: `Unlock the Right Property in ${lead.area || lead.city} — Guided by Local Specialists`,
        heroSubheadline:
          lead.description ||
          `Whether you are buying a standout home, letting a residence, or positioning your property for top market value in ${areaOrCity}, ${lead.businessName} pairs local street-level expertise with fast, transparent representation.`,
        primaryCtaLabel: 'Explore Curated Properties',
        primaryCtaHref: 'properties.html',
        secondaryCtaLabel: 'Book a Free Valuation',
        secondaryCtaHref: 'sell.html',
        aboutLead: `${lead.businessName} represents buyers, sellers, and landlords across ${areaOrCity} with clear advice, responsive communication, and genuine local insight.`,
        ctaBandTitle: `Ready to Make Your Next Property Move in ${lead.area || lead.city}?`,
        ctaBandBody: `Tell ${lead.businessName} what you want to buy, sell, or let — and get a tailored local shortlist directly from our advisory desk.`,
      };
    case 'restaurant':
      return {
        heroEyebrow: `${areaOrCity} • Hospitality & Dining`,
        heroHeadline: `Fresh Flavors & Warm Dining at ${lead.businessName}`,
        heroSubheadline:
          lead.description ||
          `Experience welcoming hospitality and freshly prepared dishes in ${areaOrCity} — crafted for family gatherings, evening dinners, and special occasions.`,
        primaryCtaLabel: 'Reserve a Table',
        primaryCtaHref: 'reservations.html',
        secondaryCtaLabel: 'Explore Sample Menu',
        secondaryCtaHref: 'menu.html',
        aboutLead: `Located in ${areaOrCity}, ${lead.businessName} brings together authentic kitchen craft, attentive hospitality, and a comfortable setting for families and friends.`,
        ctaBandTitle: `Planning Dinner or a Family Gathering in ${lead.area || lead.city}?`,
        ctaBandBody: `Request a table reservation or enquire about group dining directly with our hospitality team.`,
      };
    case 'dental':
      return {
        heroEyebrow: `${areaOrCity} • Dental Care & Orthodontics`,
        heroHeadline: `Calm, Modern Dental Care in ${lead.area || lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} provides patient-centered preventative, cosmetic, and orthodontic dentistry for individuals and families in ${areaOrCity}.`,
        primaryCtaLabel: 'Book Appointment',
        primaryCtaHref: 'appointments.html',
        secondaryCtaLabel: 'Explore Treatments',
        secondaryCtaHref: 'treatments.html',
        aboutLead: `At ${lead.businessName} in ${areaOrCity}, every visit is designed around clear communication, strict clinical hygiene, and comfortable care tailored to your dental health.`,
        ctaBandTitle: `Ready to Schedule Your Dental Visit?`,
        ctaBandBody: `Send an appointment request online or connect with our clinic desk in ${lead.area || lead.city} for convenient timings.`,
      };
    case 'automotive':
      return {
        heroEyebrow: `${areaOrCity} • Diagnostics & Mechanical Care`,
        heroHeadline: `Precision Vehicle Diagnostics & Service in ${lead.area || lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} delivers structured mechanical maintenance, computerized fault diagnostics, and transparent safety inspections for drivers in ${areaOrCity}.`,
        primaryCtaLabel: 'Book Vehicle Inspection',
        primaryCtaHref: 'booking.html',
        secondaryCtaLabel: 'Inspect Capabilities',
        secondaryCtaHref: 'services.html',
        aboutLead: `${lead.businessName} serves vehicle owners in ${areaOrCity} with methodical diagnostic inspections and clear written assessments before any repair begins.`,
        ctaBandTitle: `Need a Diagnostic Scan or Periodic Maintenance?`,
        ctaBandBody: `Schedule an inspection bay slot with ${lead.businessName} for a clear, honest evaluation of your vehicle.`,
      };
    case 'legal_advisory':
      return {
        heroEyebrow: `${areaOrCity} • Corporate Tax & Legal Advisory`,
        heroHeadline: `Structured Corporate Tax & Legal Counsel in ${lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} advises founders, SMEs, and growing enterprises across ${areaOrCity} on company registration, tax compliance, and commercial agreements.`,
        primaryCtaLabel: 'Request Confidential Briefing',
        primaryCtaHref: 'consultation.html',
        secondaryCtaLabel: 'Practice Areas',
        secondaryCtaHref: 'practice-areas.html',
        aboutLead: `Operating from ${areaOrCity}, ${lead.businessName} combines methodical regulatory compliance with concise, business-oriented advisory for founders and management teams.`,
        ctaBandTitle: `Discuss Your Corporate or Tax Compliance Requirements`,
        ctaBandBody: `Submit a confidential consultation request to schedule an initial briefing with ${lead.businessName}.`,
      };
    default:
      return {
        heroEyebrow: `${areaOrCity} • ${lead.businessCategory}`,
        heroHeadline: `Professional ${lead.industry} Solutions in ${lead.area || lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} delivers reliable ${lead.businessCategory.toLowerCase()} services tailored for local clients in ${areaOrCity}.`,
        primaryCtaLabel: 'Request a Quote',
        primaryCtaHref: 'enquiry.html',
        secondaryCtaLabel: 'Our Services',
        secondaryCtaHref: 'services.html',
        aboutLead: `${lead.businessName} is committed to dependable service quality and clear communication for clients across ${areaOrCity}.`,
        ctaBandTitle: `Looking for Trusted ${lead.industry} Support in ${lead.city}?`,
        ctaBandBody: `Get in touch with ${lead.businessName} to discuss your requirements and request a tailored consultation.`,
      };
  }
}

async function maybeEnrichCopyWithGemini(
  lead: Lead,
  brief: BusinessResearchBrief,
  fallback: CopyDeck
): Promise<{ copy: CopyDeck; engine: string }> {
  const cfg = getAppConfig();
  if (!cfg.geminiApiKey) return { copy: fallback, engine: 'sactanx-industry-generator' };

  try {
    const prompt = `Write concise, agency-grade website hero and CTA copy for "${lead.businessName}" (${lead.businessCategory} in ${
      lead.area ? `${lead.area}, ` : ''
    }${lead.city}, ${lead.country}).
STRICT RULES:
- Use ONLY verified facts: ${JSON.stringify(brief.verifiedFactsUsed)}.
- NEVER invent years in business, star ratings, testimonials, awards, or prices.
- Tone: ${brief.brandIdentityDirection.toneOfVoice}.
- Return JSON with keys: heroHeadline (max 10 words), heroSubheadline (max 28 words), aboutLead (max 34 words), ctaBandTitle (max 12 words), ctaBandBody (max 24 words).`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cfg.geminiModel
    )}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45, responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (res.ok) {
      const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        const parsed = JSON.parse(text) as Partial<CopyDeck>;
        return {
          copy: {
            ...fallback,
            heroHeadline: parsed.heroHeadline || fallback.heroHeadline,
            heroSubheadline: parsed.heroSubheadline || fallback.heroSubheadline,
            aboutLead: parsed.aboutLead || fallback.aboutLead,
            ctaBandTitle: parsed.ctaBandTitle || fallback.ctaBandTitle,
            ctaBandBody: parsed.ctaBandBody || fallback.ctaBandBody,
          },
          engine: `gemini-ai (${cfg.geminiModel})`,
        };
      }
    }
  } catch {
    // Keep grounded copy deck on error
  }
  return { copy: fallback, engine: 'sactanx-industry-generator' };
}

function buildStylesCss(theme: IndustryThemeConfig): string {
  const ds = theme.designSystem;
  return `/* SactanX Prototype Design System — ${ds.paletteName} (${ds.archetype} / ${theme.heroLayout}) */
:root {
  --bg-primary: ${ds.bgPrimary};
  --bg-secondary: ${ds.bgSecondary};
  --surface: ${ds.surface};
  --ink-primary: ${ds.inkPrimary};
  --ink-muted: ${ds.inkMuted};
  --accent: ${ds.accent};
  --accent-contrast: ${ds.accentContrast};
  --border: ${ds.border};
  --radius: ${theme.radius};
  --font-display: ${ds.displayFont};
  --font-body: ${ds.bodyFont};
}

*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--bg-primary);
  color: var(--ink-primary);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}

img { max-width: 100%; height: auto; display: block; }
a { color: inherit; text-decoration: none; }

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  background: var(--ink-primary);
  color: #fff;
  padding: 0.75rem 1rem;
  z-index: 999;
}
.skip-link:focus { left: 1rem; top: 1rem; }

.concept-banner {
  background: #1E232B;
  color: #E2E8F0;
  font-size: 12.5px;
  padding: 0.55rem 1rem;
  border-bottom: 2px solid #FF6A00;
}
.concept-banner__inner {
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.concept-badge {
  display: inline-block;
  background: #FF6A00;
  color: #FFFFFF;
  font-weight: 700;
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 0.15rem 0.5rem;
  border-radius: 3px;
  margin-right: 0.5rem;
}

.utility-strip {
  background: var(--ink-primary);
  color: #E2E8F0;
  font-size: 0.8rem;
  padding: 0.45rem 0;
}
.utility-strip__inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}
.utility-strip a { color: #FFFFFF; font-weight: 600; text-decoration: underline; }

.container {
  max-width: 1180px;
  margin: 0 auto;
  padding: 0 1.25rem;
}

.site-header {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 50;
}
.site-header--classic {
  border-bottom: 2px solid var(--ink-primary);
}
.site-header--industrial {
  background: #161A20;
  border-bottom: 1px solid #2A313D;
}
.site-header--industrial .brand-mark__name { color: #FFFFFF; }
.site-header--industrial .brand-mark__loc { color: #94A3B8; }
.site-header--industrial .main-nav a { color: #CBD5E1; }
.site-header--industrial .main-nav a:hover,
.site-header--industrial .main-nav a[aria-current="page"] { background: #232934; color: #F59E0B; }
.site-header--industrial .nav-toggle { color: #FFFFFF; border-color: #3B4454; }

.site-header__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 74px;
  gap: 1.5rem;
}
.brand-mark {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}
.brand-mark__name {
  font-family: var(--font-display);
  font-size: 1.22rem;
  font-weight: 700;
  color: var(--ink-primary);
  letter-spacing: -0.01em;
}
.brand-mark__loc {
  font-size: 0.75rem;
  color: var(--ink-muted);
  font-weight: 500;
}

.main-nav {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.main-nav a {
  padding: 0.45rem 0.75rem;
  border-radius: var(--radius);
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--ink-muted);
  transition: color 0.15s ease, background-color 0.15s ease;
}
.main-nav a:hover,
.main-nav a[aria-current="page"] {
  color: var(--ink-primary);
  background: var(--bg-secondary);
}
.main-nav a[aria-current="page"] {
  font-weight: 600;
  color: var(--accent);
}

.nav-toggle {
  display: none;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--ink-primary);
  border-radius: var(--radius);
  padding: 0.45rem 0.75rem;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.8rem 1.45rem;
  border-radius: var(--radius);
  font-weight: 600;
  font-size: 0.94rem;
  border: 1px solid transparent;
  cursor: pointer;
  transition: opacity 0.15s ease, background-color 0.15s ease, border-color 0.15s ease;
}
.btn-primary {
  background: var(--accent);
  color: var(--accent-contrast);
}
.btn-primary:hover { opacity: 0.92; }
.btn-outline {
  background: transparent;
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}
.btn-outline:hover { background: var(--bg-secondary); }
.btn-outline-light {
  background: transparent;
  color: #FFFFFF;
  border-color: rgba(255, 255, 255, 0.45);
}
.btn-outline-light:hover { background: rgba(255, 255, 255, 0.1); }
.btn-whatsapp {
  background: #1B7A43;
  color: #FFFFFF;
}
.btn-whatsapp:hover { opacity: 0.92; }

/* Distinct Hero Architectures per Industry */
.hero {
  padding: 4rem 0;
  border-bottom: 1px solid var(--border);
}

/* 1. REAL ESTATE — Editorial Architectural Layout + Quick-Intent Pathway Bar */
.hero--editorial {
  padding: 3.25rem 0 0;
  background: var(--bg-primary);
}
.editorial-top {
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 2.5rem;
  align-items: end;
  padding-bottom: 2.25rem;
}
.editorial-banner {
  border-radius: var(--radius);
  overflow: hidden;
  border: 1px solid var(--border);
  margin-bottom: -1px;
}
.editorial-banner img {
  width: 100%;
  aspect-ratio: 21 / 8;
  object-fit: cover;
}
.intent-strip {
  background: var(--ink-primary);
  color: #FFFFFF;
  border-top: 3px solid var(--accent);
}
.intent-strip__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.intent-strip__item {
  padding: 1.35rem 1.25rem;
  border-right: 1px solid rgba(255,255,255,0.12);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  transition: background-color 0.15s ease;
}
.intent-strip__item:last-child { border-right: none; }
.intent-strip__item:hover { background: rgba(255,255,255,0.06); }
.intent-strip__kicker { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: #D9A074; font-weight: 700; }
.intent-strip__title { font-family: var(--font-display); font-size: 1.05rem; font-weight: 600; color: #FFFFFF; }
.intent-strip__desc { font-size: 0.82rem; color: #CBD5E1; }

/* 2. RESTAURANT — Warm Espresso Framed Hospitality Hero + Typographic Menu Preview */
.hero--hospitality {
  background: #201713;
  color: #FBF7F0;
  padding: 4.25rem 0;
}
.hero--hospitality .eyebrow { color: #F59E0B; }
.hero--hospitality .lead-copy { color: #DECFC3; }
.hospitality-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3rem;
  align-items: center;
}
.hospitality-frame {
  padding: 0.75rem;
  background: #2C211C;
  border: 1px solid #4A382F;
  border-radius: var(--radius);
}
.hospitality-frame img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: calc(var(--radius) - 4px);
}
.menu-board {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 2rem;
}
.menu-board__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.5rem 2.5rem;
}
.menu-row {
  padding-bottom: 1rem;
  border-bottom: 1px dashed var(--border);
}
.menu-row__top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
}
.menu-row__name {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 1.05rem;
  color: var(--ink-primary);
}
.menu-row__price {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--accent);
  white-space: nowrap;
}
.menu-row p { margin: 0.3rem 0 0; font-size: 0.88rem; color: var(--ink-muted); }

/* 3. DENTAL CLINIC — Calm Clinical Open Hero + 3-Pillar Standards Bar */
.hero--clinical {
  background: var(--surface);
  padding: 3.75rem 0 3.25rem;
}
.clinical-pillars {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
  margin-top: 2.5rem;
  padding-top: 2rem;
  border-top: 1px solid var(--border);
}
.clinical-pillar {
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  border-radius: var(--radius);
  padding: 1.15rem 1.25rem;
}
.clinical-pillar strong { display: block; font-size: 0.95rem; color: var(--ink-primary); margin-bottom: 0.25rem; }
.clinical-pillar span { font-size: 0.86rem; color: var(--ink-muted); }

/* 4. AUTOMOTIVE — Dark Graphite Technical Hero + 4-Step Workshop Workflow */
.hero--industrial {
  background: #161A20;
  color: #FFFFFF;
  padding: 4.25rem 0;
  border-bottom: 3px solid var(--accent);
}
.hero--industrial .eyebrow { color: #F59E0B; }
.hero--industrial .lead-copy { color: #CBD5E1; }
.industrial-accent-box {
  border-left: 4px solid var(--accent);
  padding-left: 1.5rem;
}
.workflow-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.25rem;
}
.workflow-step {
  background: var(--surface);
  border: 1px solid var(--border);
  border-top: 3px solid var(--accent);
  border-radius: var(--radius);
  padding: 1.35rem;
}
.workflow-step__num {
  font-family: var(--font-display);
  font-size: 1.45rem;
  font-weight: 700;
  color: var(--accent);
  line-height: 1;
  margin-bottom: 0.65rem;
}

/* 5. LEGAL & TAX ADVISORY — Institutional Asymmetric Hero + Numbered Practice Index */
.hero--classic {
  background: var(--bg-primary);
  padding: 4rem 0 3.5rem;
}
.classic-grid {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr;
  gap: 2.75rem;
  align-items: start;
}
.classic-headline-wrap {
  border-left: 3px solid var(--accent);
  padding-left: 1.5rem;
}
.classic-briefing-card {
  background: var(--ink-primary);
  color: #FFFFFF;
  padding: 2rem;
  border-radius: var(--radius);
  border-top: 3px solid var(--accent);
}
.classic-briefing-card p { color: #CBD5E1; font-size: 0.92rem; }
.practice-index {
  border-top: 1px solid var(--ink-primary);
}
.practice-row {
  display: grid;
  grid-template-columns: 72px 1.2fr 2fr;
  gap: 1.5rem;
  padding: 1.5rem 0;
  border-bottom: 1px solid var(--border);
  align-items: baseline;
}
.practice-row__num {
  font-family: var(--font-display);
  font-size: 1.1rem;
  color: var(--accent);
  font-weight: 700;
}

.hero__grid {
  display: grid;
  grid-template-columns: 1.08fr 0.92fr;
  gap: 3rem;
  align-items: center;
}
.eyebrow {
  display: inline-block;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--accent);
  margin-bottom: 0.8rem;
}
h1, h2, h3 {
  font-family: var(--font-display);
  line-height: 1.2;
  margin-top: 0;
  letter-spacing: -0.015em;
}
h1 { font-size: clamp(2rem, 3.8vw, 3.05rem); margin-bottom: 1rem; }
h2 { font-size: clamp(1.5rem, 2.6vw, 2.1rem); margin-bottom: 0.75rem; }
h3 { font-size: 1.18rem; margin-bottom: 0.5rem; }

.lead-copy {
  font-size: 1.06rem;
  color: var(--ink-muted);
  margin-bottom: 1.75rem;
  max-width: 60ch;
}
.hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem;
  align-items: center;
}
.hero__media {
  position: relative;
  border-radius: var(--radius);
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--bg-secondary);
}
.hero__media img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  transition: transform 0.35s ease;
}
.hero__media:hover img {
  transform: scale(1.02);
}
.hero-float-card {
  position: absolute;
  left: 1rem;
  right: 1rem;
  bottom: 1rem;
  background: rgba(26, 34, 43, 0.92);
  color: #FFFFFF;
  padding: 0.9rem 1.1rem;
  border-radius: var(--radius);
  border-left: 3px solid var(--accent);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.84rem;
}
.hero-finder {
  margin-top: 1.75rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1rem;
  box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
}
.hero-finder__tabs {
  display: flex;
  gap: 0.4rem;
  margin-bottom: 0.85rem;
}
.hero-finder__tab {
  padding: 0.4rem 0.85rem;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--bg-primary);
  color: var(--ink-muted);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}
.hero-finder__tab.is-active {
  background: var(--ink-primary);
  color: #FFFFFF;
  border-color: var(--ink-primary);
}
.hero-finder__controls {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: 0.65rem;
  align-items: center;
}
.hero-finder__controls select,
.hero-finder__controls input {
  width: 100%;
  padding: 0.68rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-family: inherit;
  font-size: 0.88rem;
  background: var(--bg-primary);
  color: var(--ink-primary);
}
.trust-strip {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 1.1rem 0;
}
.trust-strip__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
}
.trust-strip__item {
  font-size: 0.84rem;
  color: var(--ink-muted);
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.trust-strip__item strong {
  color: var(--ink-primary);
  font-size: 0.92rem;
}
.card {
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.card:hover {
  transform: translateY(-2px);
  border-color: var(--accent);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
}

.section { padding: 4rem 0; }
.section--alt {
  background: var(--bg-secondary);
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
.section-header {
  max-width: 680px;
  margin-bottom: 2.25rem;
}
.section-header p { color: var(--ink-muted); margin: 0; }

.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;
}
.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.75rem;
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.card--media { padding: 0; overflow: hidden; }
.card--media img {
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  border-bottom: 1px solid var(--border);
}
.card__body { padding: 1.35rem; display: flex; flex-direction: column; gap: 0.45rem; flex: 1; }
.card p { color: var(--ink-muted); margin: 0.25rem 0 0; font-size: 0.94rem; }

.placeholder-tag {
  display: inline-block;
  align-self: flex-start;
  font-size: 0.71rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 0.2rem 0.55rem;
  border-radius: 3px;
  background: var(--bg-secondary);
  color: var(--ink-muted);
  border: 1px solid var(--border);
  margin-bottom: 0.45rem;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1.75rem;
}
.filter-btn {
  padding: 0.5rem 1rem;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--ink-muted);
  border-radius: var(--radius);
  font-weight: 600;
  font-size: 0.88rem;
  cursor: pointer;
}
.filter-btn.is-active,
.filter-btn:hover {
  background: var(--accent);
  color: var(--accent-contrast);
  border-color: var(--accent);
}

.page-hero {
  padding: 3rem 0 2.5rem;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}
.page-hero p { color: var(--ink-muted); max-width: 66ch; margin: 0.5rem 0 0; }

.info-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.info-list li {
  padding: 0.85rem 1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.info-list strong { display: block; font-size: 0.82rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent); margin-bottom: 0.2rem; }

.check-list {
  list-style: none;
  padding: 0;
  margin: 0.75rem 0 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-size: 0.9rem;
  color: var(--ink-muted);
}
.check-list li::before {
  content: '✓ ';
  color: var(--accent);
  font-weight: 700;
}

.form-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 2rem;
}
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.field { margin-bottom: 1rem; }
.field label {
  display: block;
  font-size: 0.88rem;
  font-weight: 600;
  margin-bottom: 0.35rem;
}
.field input,
.field select,
.field textarea {
  width: 100%;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-family: inherit;
  font-size: 0.95rem;
  background: var(--bg-primary);
  color: var(--ink-primary);
}
.field input:focus,
.field select:focus,
.field textarea:focus {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.form-status {
  margin-top: 1rem;
  padding: 0.85rem 1rem;
  border-radius: var(--radius);
  font-size: 0.9rem;
  display: none;
}
.form-status.is-visible { display: block; background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; }

.cta-band {
  background: var(--ink-primary);
  color: #FFFFFF;
  padding: 3.5rem 0;
}
.cta-band__inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
}
.cta-band p { color: #CBD5E1; margin: 0.35rem 0 0; max-width: 58ch; }

.site-footer {
  background: var(--surface);
  border-top: 1px solid var(--border);
  padding: 3rem 0 2rem;
  font-size: 0.9rem;
  color: var(--ink-muted);
}
.footer-grid {
  display: grid;
  grid-template-columns: 1.5fr 1fr 1fr;
  gap: 2rem;
  padding-bottom: 2rem;
  border-bottom: 1px solid var(--border);
}
.footer-links { list-style: none; padding: 0; margin: 0.5rem 0 0; display: flex; flex-direction: column; gap: 0.45rem; }
.footer-links a:hover { color: var(--accent); }
.footer-bottom {
  padding-top: 1.25rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.82rem;
}

.floating-wa {
  position: fixed;
  right: 1.25rem;
  bottom: 1.25rem;
  z-index: 60;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
}

@media (max-width: 960px) {
  .hero__grid,
  .editorial-top,
  .hospitality-grid,
  .classic-grid,
  .grid-3,
  .grid-2,
  .clinical-pillars,
  .workflow-strip,
  .menu-board__grid,
  .footer-grid {
    grid-template-columns: 1fr;
  }
  .intent-strip__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .intent-strip__item { border-bottom: 1px solid rgba(255,255,255,0.12); }
  .practice-row { grid-template-columns: 1fr; gap: 0.4rem; }
  .editorial-banner img { aspect-ratio: 16 / 9; }
}
@media (max-width: 780px) {
  .nav-toggle { display: inline-flex; }
  .main-nav {
    display: none;
    position: absolute;
    left: 0;
    right: 0;
    top: 74px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    flex-direction: column;
    align-items: stretch;
    padding: 0.75rem 1.25rem 1.25rem;
  }
  .site-header--industrial .main-nav {
    background: #161A20;
    border-bottom-color: #2A313D;
  }
  .main-nav.is-open { display: flex; }
  .form-row { grid-template-columns: 1fr; }
  .intent-strip__grid { grid-template-columns: 1fr; }
  .hero, .hero--hospitality, .hero--industrial, .hero--classic, .hero--clinical { padding: 2.5rem 0; }
}
`;
}

function buildAppJs(slug: string, theme: IndustryThemeConfig): string {
  const ds = theme.designSystem;
  return `// SactanX Interactive Prototype Script (${slug})
(function () {
  var toggle = document.querySelector('[data-nav-toggle]');
  var nav = document.querySelector('[data-main-nav]');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Graceful offline image fallback so layouts never break if external stock photo is blocked
  var fallbackSvg = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">' +
    '<rect width="800" height="500" fill="${ds.bgSecondary}"/>' +
    '<rect x="32" y="32" width="736" height="436" fill="none" stroke="${ds.border}" stroke-width="2"/>' +
    '<text x="400" y="242" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="600" fill="${ds.inkPrimary}">Visual Concept Placeholder</text>' +
    '<text x="400" y="274" text-anchor="middle" font-family="sans-serif" font-size="14" fill="${ds.inkMuted}">Replace with verified business photography upon launch</text>' +
    '</svg>'
  );
  document.querySelectorAll('img').forEach(function (img) {
    img.addEventListener('error', function () {
      if (img.getAttribute('data-fallback-applied')) return;
      img.setAttribute('data-fallback-applied', '1');
      img.src = fallbackSvg;
    });
  });

  // Interactive Hero Intent Switcher (Buy / Rent / Sell -> navigates directly with filter hash)
  var heroTabs = document.querySelectorAll('[data-hero-tab]');
  var heroGo = document.querySelector('[data-hero-go]');
  var selectedIntent = 'buy';
  if (heroTabs.length) {
    heroTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        selectedIntent = tab.getAttribute('data-hero-tab') || 'buy';
        heroTabs.forEach(function (t) { t.classList.remove('is-active'); });
        tab.classList.add('is-active');
      });
    });
  }
  if (heroGo) {
    heroGo.addEventListener('click', function () {
      if (selectedIntent === 'sell') {
        window.location.href = 'sell.html';
      } else if (selectedIntent === 'rent') {
        window.location.href = 'properties.html#rent';
      } else {
        window.location.href = 'properties.html#buy';
      }
    });
  }

  // Interactive filter buttons (Properties, Menu, Treatments)
  var filterBtns = document.querySelectorAll('[data-filter-btn]');
  var filterCards = document.querySelectorAll('[data-filter-category]');
  function applyFilter(cat) {
    filterBtns.forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-filter-btn') === cat);
    });
    filterCards.forEach(function (card) {
      var cardCat = card.getAttribute('data-filter-category');
      card.style.display = (cat === 'all' || cardCat === cat) ? '' : 'none';
    });
  }
  if (filterBtns.length && filterCards.length) {
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyFilter(btn.getAttribute('data-filter-btn'));
      });
    });
    var hashCat = (window.location.hash || '').replace('#', '');
    if (hashCat === 'buy' || hashCat === 'rent' || hashCat === 'commercial') {
      applyFilter(hashCat);
    }
  }

  // Demo Enquiry / Reservation / Booking Forms
  var forms = document.querySelectorAll('form[data-demo-form]');
  forms.forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var statusEl = form.querySelector('[data-form-status]');
      var fd = new FormData(form);
      var payload = {
        name: String(fd.get('name') || 'Visitor'),
        contact: String(fd.get('phone') || fd.get('email') || 'Not provided'),
        serviceInterest: String(fd.get('service') || form.getAttribute('data-demo-form') || 'General Enquiry'),
        message: String(fd.get('message') || '')
      };

      fetch('/api/prototypes/${slug}/demo-enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function () {
          if (statusEl) {
            statusEl.textContent = 'Demo enquiry received! In the live production website, this request routes directly to your business email and WhatsApp desk.';
            statusEl.classList.add('is-visible');
          }
          form.reset();
        })
        .catch(function () {
          if (statusEl) {
            statusEl.textContent = 'Demo form verified! Upon full launch, enquiries submit directly to the business inbox and CRM.';
            statusEl.classList.add('is-visible');
          }
          form.reset();
        });
    });
  });
})();
`;
}

function buildWhatsappHref(lead: Lead): string | null {
  const digits = (lead.whatsappPhone || lead.phone || '').replace(/[^\d]/g, '');
  if (!digits || digits.length < 7) return null;
  const text = encodeURIComponent(`Hello ${lead.businessName}, I saw your website concept and would like to enquire.`);
  return `https://wa.me/${digits}?text=${text}`;
}

function renderEnquiryFormHtml(
  lead: Lead,
  formType: string,
  heading: string,
  serviceOptions: string[],
  extraFieldLabel?: string
): string {
  const reg = getRegionalContext(lead.country);
  const optionsHtml = serviceOptions.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
  return `
  <div class="form-card">
    <span class="placeholder-tag">Direct Online Enquiry</span>
    <h3>${esc(heading)}</h3>
    <p style="color:var(--ink-muted);margin-bottom:1.25rem;font-size:0.92rem;">Send your enquiry below — our team responds promptly during office hours${lead.phone ? ` or call us directly at ${esc(lead.phone)}` : ''}.</p>
    <form data-demo-form="${esc(formType)}">
      <div class="form-row">
        <div class="field">
          <label for="name-${esc(formType)}">Your Full Name</label>
          <input id="name-${esc(formType)}" name="name" type="text" required placeholder="${esc(reg.sampleNamePlaceholder)}" />
        </div>
        <div class="field">
          <label for="phone-${esc(formType)}">Phone / WhatsApp Number</label>
          <input id="phone-${esc(formType)}" name="phone" type="tel" required placeholder="${esc(reg.phonePlaceholder)}" />
        </div>
      </div>
      <div class="form-row">
        <div class="field">
          <label for="service-${esc(formType)}">Enquiry Category</label>
          <select id="service-${esc(formType)}" name="service">${optionsHtml}</select>
        </div>
        <div class="field">
          <label for="extra-${esc(formType)}">${esc(extraFieldLabel || 'Preferred Date / Time')}</label>
          <input id="extra-${esc(formType)}" name="extra" type="text" placeholder="e.g. Weekday afternoon" />
        </div>
      </div>
      <div class="field">
        <label for="msg-${esc(formType)}">Details / Requirements</label>
        <textarea id="msg-${esc(formType)}" name="message" rows="4" required placeholder="Share brief details so our team can assist you promptly."></textarea>
      </div>
      <button type="submit" class="btn btn-primary">Send Enquiry</button>
      <div class="form-status" role="status" aria-live="polite" data-form-status></div>
    </form>
  </div>`;
}

function getSampleMenuItems(lead: Lead): Array<{ cat: string; name: string; desc: string }> {
  const reg = getRegionalContext(lead.country);
  const combined = `${lead.businessName} ${lead.businessCategory} ${lead.description || ''}`.toLowerCase();
  const isSouthAsian =
    reg.isPakistan || /(tandoor|bbq|tikka|karahi|handi|biryani|desi|pakistani|indian|kebab|naan)/.test(combined);
  const isItalian = /(trattoria|pasta|italian|pizza|milano|osteria|bistro|pizzeria)/.test(combined);
  const isCafe = /(cafe|coffee|bakery|patisserie|boulangerie|roaster|tea)/.test(combined);

  if (isCafe) {
    return [
      { cat: 'starters', name: 'Artisan Espresso & Specialty Coffee', desc: `Freshly pulled single-origin espresso, flat whites, and seasonal pour-overs prepared to order.` },
      { cat: 'starters', name: 'Morning Pastries & Viennoiserie', desc: 'Flaky butter croissants, brioche, and daily baked sweet and savory selections.' },
      { cat: 'mains', name: 'All-Day Brunch & Sourdough Plates', desc: 'Locally sourced brunch classics, toasted sourdough tartines, and fresh seasonal bowls.' },
      { cat: 'mains', name: 'Freshly Made Sandwiches & Wraps', desc: 'Prepared daily with crisp produce, artisan breads, and house-made dressings.' },
      { cat: 'grill', name: 'Warm Kitchen Specials', desc: 'Comforting lunch plates and toasted paninis served hot throughout the afternoon.' },
      { cat: 'drinks', name: 'Loose-Leaf Teas, Cold Brew & Cakes', desc: 'Curated herbal infusions, iced specialty drinks, and rotating counter cakes.' },
    ];
  }
  if (isSouthAsian) {
    return [
      { cat: 'starters', name: 'Charcoal Seekh Kebab & Starters', desc: `Freshly grilled starters served with mint chutney, crisp salads, and house accompaniments.` },
      { cat: 'starters', name: 'Crisp Samosa & Appetizer Platter', desc: 'Shareable family table appetizers and comforting seasonal soups prepared fresh.' },
      { cat: 'mains', name: 'Traditional Chicken & Mutton Karahi', desc: 'Signature wok-prepared handi and karahi classics finished with fresh ginger and herbs.' },
      { cat: 'mains', name: 'Aromatic Dum Biryani & Pulao', desc: 'Fragrant long-grain basmati rice specialties slow-cooked with traditional whole spices.' },
      { cat: 'grill', name: 'Live Charcoal BBQ & Tandoor Platter', desc: 'Mixed grill platters, tender malai boti, and freshly baked clay-oven naan.' },
      { cat: 'drinks', name: 'Kashmiri Chai, Fresh Lassi & Desserts', desc: 'House sweets, traditional kheer, cardamom tea, and chilled yogurt lassi.' },
    ];
  }
  if (isItalian) {
    return [
      { cat: 'starters', name: 'Artisan Antipasti & Seasonal Starters', desc: `Classic cured and vegetarian starters, crisp bruschetta, and fresh daily specials.` },
      { cat: 'starters', name: 'Freshly Baked Focaccia & Small Plates', desc: 'Warm rosemary focaccia, marinated olives, and shareable plates for the table.' },
      { cat: 'mains', name: 'Handmade Seasonal Pasta', desc: 'Signature regional pasta crafted with slow-simmered sauces and fresh herbs.' },
      { cat: 'mains', name: 'Chef Signature Main Course', desc: 'Selected meat, seafood, and vegetarian mains prepared to order with local produce.' },
      { cat: 'grill', name: 'Wood-Fired & Slow-Roasted Specials', desc: 'Oven-baked favorites and grilled cuts served with roasted seasonal vegetables.' },
      { cat: 'drinks', name: 'House Desserts, Espresso & Pairings', desc: 'Traditional tiramisu, gelato, Italian espresso, and curated dining pairings.' },
    ];
  }
  return [
    { cat: 'starters', name: 'House Starters & Small Plates', desc: `Freshly prepared kitchen starters and shareable plates crafted with local ingredients.` },
    { cat: 'starters', name: 'Seasonal Soup & Garden Salad', desc: 'Light, vibrant starters balancing crisp seasonal greens and house dressings.' },
    { cat: 'mains', name: 'Signature House Entrees', desc: 'Chef-recommended main courses highlighting classic regional cooking and fresh produce.' },
    { cat: 'mains', name: 'Table Sharing Platters', desc: 'Generous dishes designed for family dining, celebrations, and relaxed group evenings.' },
    { cat: 'grill', name: 'Flame-Grilled Specialties & Sides', desc: 'Carefully seared grill selections accompanied by freshly cooked seasonal sides.' },
    { cat: 'drinks', name: 'House Desserts & Fresh Beverages', desc: 'Artisanal desserts, specialty coffee, teas, and refreshing non-alcoholic pairings.' },
  ];
}

function getSampleRealEstateListings(lead: Lead, theme: IndustryThemeConfig) {
  const reg = getRegionalContext(lead.country);
  const loc = lead.area || lead.city;
  const imgs = theme.cardImages;
  const pick = (i: number) => imgs[i % imgs.length];
  if (reg.isPakistan) {
    return [
      { cat: 'buy', badge: 'Residential Sale', title: `5 & 10 Marla Residential Plots — ${loc}`, meta: `Verified sector locations & PKR guide prices available directly through our ${lead.city} office`, img: pick(0) },
      { cat: 'buy', badge: 'Featured Homes', title: `10 Marla & 1 Kanal Family Houses — ${loc}`, meta: `Designer residences with full floor plans, site visits & transparent transfer guidance`, img: pick(1) },
      { cat: 'rent', badge: 'Lettings', title: `Upper & Lower Residential Portions — ${lead.city}`, meta: `Well-maintained family portions with clear monthly PKR lease terms and quick handover`, img: pick(2) },
      { cat: 'commercial', badge: 'Commercial', title: `Commercial Plaza Shops & Offices — ${loc}`, meta: `High-visibility boulevard frontage and commercial investment opportunities`, img: pick(3) },
      { cat: 'buy', badge: 'Investment', title: `Corner & Park-Facing Investment Plots — ${lead.city}`, meta: `High-demand plot files and possession-ready plots with documented verification`, img: pick(4) },
      { cat: 'rent', badge: 'Commercial Rental', title: `Executive Commercial Office Suites — ${lead.city}`, meta: `Ready-to-occupy offices with flexible commercial lease terms across ${lead.city}`, img: pick(5) },
    ];
  }
  return [
    { cat: 'buy', badge: 'Residential Sale', title: `2-Bedroom City Apartment — ${loc}`, meta: `Light-filled urban living • Floor plan & ${reg.currency} guide price available on enquiry`, img: pick(0) },
    { cat: 'buy', badge: 'Family Homes', title: `Detached & Townhouse Residences — ${loc}`, meta: `Curated family homes in ${lead.city} • Private viewings arranged directly with our advisors`, img: pick(1) },
    { cat: 'rent', badge: 'Lettings', title: `Modern Residential Flat to Let — ${lead.city}`, meta: `Move-in ready rental properties • Monthly ${reg.currency} terms and viewing slots on request`, img: pick(2) },
    { cat: 'commercial', badge: 'Commercial', title: `High-Street Retail & Studio Units — ${loc}`, meta: `Prime commercial premises • Floor areas and lease structures tailored to your business`, img: pick(3) },
    { cat: 'buy', badge: 'Investment', title: `Residential Investment Opportunities — ${lead.city}`, meta: `Carefully vetted local investment properties with transparent market appraisal`, img: pick(4) },
    { cat: 'rent', badge: 'Commercial Letting', title: `Managed Office Suites — ${lead.city}`, meta: `Flexible workspace and commercial suites in central ${lead.city} locations`, img: pick(5) },
  ];
}

function renderShell(params: {
  lead: Lead;
  brief: BusinessResearchBrief;
  theme: IndustryThemeConfig;
  page: SitemapPagePlan;
  allPages: SitemapPagePlan[];
  metaDescription: string;
  bodyHtml: string;
}): string {
  const { lead, brief, theme, page, allPages, metaDescription, bodyHtml } = params;
  const loc = [lead.area, lead.city].filter(Boolean).join(', ');
  const waHref = buildWhatsappHref(lead);
  const mapsHref = buildMapsUrl(lead);
  const openingHours = extractOpeningHours(lead);
  const claimHref = `mailto:info@sactanx.com?subject=${encodeURIComponent(
    `Launch Website for ${lead.businessName}`
  )}&body=${encodeURIComponent(
    `Hi SactanX team,\n\nI viewed the custom demo website created for ${lead.businessName} (${loc}) and would like to discuss customizing and launching it on our domain.\n`
  )}`;
  const navLinks = allPages
    .map(
      (p) =>
        `<a href="${esc(p.filename)}"${p.filename === page.filename ? ' aria-current="page"' : ''}>${esc(p.navLabel)}</a>`
    )
    .join('\n          ');

  const footerLinks = allPages.map((p) => `<li><a href="${esc(p.filename)}">${esc(p.navLabel)}</a></li>`).join('\n            ');

  const headerModifier =
    theme.heroLayout === 'industrial'
      ? 'site-header site-header--industrial'
      : theme.heroLayout === 'classic'
        ? 'site-header site-header--classic'
        : 'site-header';

  const utilityStrip =
    brief.industryArchetype === 'dental'
      ? `<div class="utility-strip"><div class="container utility-strip__inner"><span>Patient Desk • ${esc(loc)}${lead.phone ? ` • Call ${esc(lead.phone)}` : ''}</span><a href="appointments.html">Book an Appointment →</a></div></div>`
      : brief.industryArchetype === 'restaurant'
        ? `<div class="utility-strip"><div class="container utility-strip__inner"><span>${esc(lead.address || `${loc}, ${lead.country}`)}</span><a href="reservations.html">Reserve Your Table →</a></div></div>`
        : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${esc(page.title)} | ${esc(lead.businessName)}</title>
  <meta name="description" content="${esc(metaDescription)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${esc(theme.googleFontsHref)}" />
  <link rel="stylesheet" href="styles.css" />
</head>
<body data-archetype="${esc(brief.industryArchetype)}" data-layout="${esc(theme.heroLayout)}">
  <a class="skip-link" href="#main-content">Skip to main content</a>

  <div class="concept-banner" role="note" aria-label="Website concept preview notice">
    <div class="concept-banner__inner">
      <div>
        <span class="concept-badge">SactanX Live Demo</span>
        Custom website concept crafted exclusively for <strong>${esc(lead.businessName)}</strong> (${esc(loc)})
      </div>
      <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
        <span style="opacity:0.85;">Ready to launch on your domain</span>
        <a href="${esc(claimHref)}" style="background:#FF6A00;color:#FFFFFF;padding:0.25rem 0.7rem;border-radius:3px;font-weight:600;font-size:12px;">Claim &amp; Launch →</a>
      </div>
    </div>
  </div>
  ${utilityStrip}
  <header class="${headerModifier}">
    <div class="container site-header__inner">
      <a class="brand-mark" href="index.html">
        <span class="brand-mark__name">${esc(lead.businessName)}</span>
        <span class="brand-mark__loc">${esc(loc)} • ${esc(lead.businessCategory || lead.industry)}</span>
      </a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation" data-nav-toggle>Menu</button>
      <nav id="primary-navigation" class="main-nav" aria-label="Primary Navigation" data-main-nav>
        ${navLinks}
      </nav>
    </div>
  </header>

  <main id="main-content">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <strong style="font-family:var(--font-display);font-size:1.15rem;color:var(--ink-primary);">${esc(lead.businessName)}</strong>
          <p style="margin:0.5rem 0 0;">${esc(lead.description || `${lead.businessCategory} serving ${loc}, ${lead.country}.`)}</p>
          <p style="margin:0.75rem 0 0;font-size:0.84rem;"><strong>Address:</strong> ${esc(lead.address || `${loc}, ${lead.country}`)}</p>
          ${lead.phone ? `<p style="margin:0.25rem 0 0;font-size:0.84rem;"><strong>Phone:</strong> <a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></p>` : ''}
          ${lead.email ? `<p style="margin:0.25rem 0 0;font-size:0.84rem;"><strong>Email:</strong> <a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a></p>` : ''}
          <p style="margin:0.25rem 0 0;font-size:0.84rem;"><strong>Hours:</strong> ${esc(openingHours)}</p>
        </div>
        <div>
          <strong style="color:var(--ink-primary);">Navigation</strong>
          <ul class="footer-links">
            ${footerLinks}
          </ul>
        </div>
        <div>
          <strong style="color:var(--ink-primary);">Connect</strong>
          <ul class="footer-links">
            ${waHref ? `<li><a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Enquiry</a></li>` : ''}
            ${lead.email ? `<li><a href="mailto:${esc(lead.email)}">Direct Email</a></li>` : ''}
            <li><a href="${esc(mapsHref)}" target="_blank" rel="noopener noreferrer">View Directions on Maps</a></li>
            ${lead.facebookUrl ? `<li><a href="${esc(lead.facebookUrl)}" target="_blank" rel="noopener noreferrer">Facebook Profile</a></li>` : ''}
            ${lead.linkedinUrl ? `<li><a href="${esc(lead.linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn Profile</a></li>` : ''}
            ${lead.instagramUrl ? `<li><a href="${esc(lead.instagramUrl)}" target="_blank" rel="noopener noreferrer">Instagram Profile</a></li>` : ''}
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>Live concept website demo designed for <strong>${esc(lead.businessName)}</strong> by <a href="https://sactanx.com" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;"><strong>SactanX Digital Agency</strong></a>.</span>
        <span>Demo staging preview — ready to customize &amp; deploy on your official domain.</span>
      </div>
    </div>
  </footer>

  ${
    waHref
      ? `<a class="btn btn-whatsapp floating-wa" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp">WhatsApp Enquiry</a>`
      : ''
  }
  <script src="app.js" defer></script>
</body>
</html>`;
}

function renderIndustryHomePage(params: {
  lead: Lead;
  brief: BusinessResearchBrief;
  theme: IndustryThemeConfig;
  copy: CopyDeck;
}): string {
  const { lead, brief, theme, copy } = params;
  const loc = [lead.area, lead.city].filter(Boolean).join(', ');
  const waHref = buildWhatsappHref(lead);

  // 1. REAL ESTATE — Editorial Architectural Layout + Buy/Sell/Rent Pathway Bar
  if (brief.industryArchetype === 'real_estate') {
    const listings = getSampleRealEstateListings(lead, theme).slice(0, 3);
    return `
    <section class="hero hero--editorial">
      <div class="container">
        <div class="editorial-top">
          <div>
            <span class="eyebrow">${esc(copy.heroEyebrow)}</span>
            <h1>${esc(copy.heroHeadline)}</h1>
          </div>
          <div>
            <p class="lead-copy" style="margin-bottom:1.25rem;">${esc(copy.heroSubheadline)}</p>
            <div class="hero__actions">
              <a class="btn btn-primary" href="properties.html">${esc(copy.primaryCtaLabel)}</a>
              <a class="btn btn-outline" href="sell.html">${esc(copy.secondaryCtaLabel)}</a>
              ${waHref ? `<a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Desk</a>` : ''}
            </div>
          </div>
        </div>
        <div class="hero-finder" style="margin-bottom:1.75rem;" aria-label="Interactive property finder">
          <div class="hero-finder__tabs" role="tablist">
            <button type="button" class="hero-finder__tab is-active" data-hero-tab="buy">Buy Property</button>
            <button type="button" class="hero-finder__tab" data-hero-tab="rent">Rent / Lettings</button>
            <button type="button" class="hero-finder__tab" data-hero-tab="sell">Sell &amp; Valuation</button>
          </div>
          <div class="hero-finder__controls">
            <select aria-label="Property Category">
              <option>Apartments &amp; City Residences</option>
              <option>Family Houses &amp; Townhouses</option>
              <option>Commercial Retail &amp; Office Suites</option>
              <option>Investment Opportunities</option>
            </select>
            <input type="text" aria-label="Neighborhood or City" value="${esc(loc)}" placeholder="Enter neighborhood or postcode" />
            <button type="button" class="btn btn-primary" data-hero-go style="padding:0.68rem 1.25rem;white-space:nowrap;">Explore Options &rarr;</button>
          </div>
        </div>
        <div class="editorial-banner" style="position:relative;">
          <img src="${esc(theme.heroImage.url)}" alt="${esc(theme.heroImage.alt)}" />
          <div class="hero-float-card">
            <div>
              <strong style="display:block;font-size:0.95rem;">${esc(lead.businessName)}</strong>
              <span style="color:#CBD5E1;">${esc(lead.address || `${loc}, ${lead.country}`)}</span>
            </div>
            <a href="contact.html" class="btn btn-primary" style="padding:0.45rem 0.95rem;font-size:0.82rem;">Book Viewing / Enquire</a>
          </div>
        </div>
      </div>
      <div class="intent-strip">
        <div class="container">
          <div class="intent-strip__grid">
            <a class="intent-strip__item" href="buy.html">
              <span class="intent-strip__kicker">01 • Buyers</span>
              <span class="intent-strip__title">Buy Property →</span>
              <span class="intent-strip__desc">Plots, homes &amp; investment options in ${esc(lead.area || lead.city)}</span>
            </a>
            <a class="intent-strip__item" href="sell.html">
              <span class="intent-strip__kicker">02 • Owners</span>
              <span class="intent-strip__title">Sell Property →</span>
              <span class="intent-strip__desc">Structured local buyer outreach &amp; valuation enquiry</span>
            </a>
            <a class="intent-strip__item" href="rent.html">
              <span class="intent-strip__kicker">03 • Tenants &amp; Landlords</span>
              <span class="intent-strip__title">Rent Property →</span>
              <span class="intent-strip__desc">Residential &amp; commercial rental guidance</span>
            </a>
            <a class="intent-strip__item" href="properties.html">
              <span class="intent-strip__kicker">04 • Inventory</span>
              <span class="intent-strip__title">Browse Categories →</span>
              <span class="intent-strip__desc">Explore sample listing layout &amp; category filters</span>
            </a>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Featured Portfolio</span>
          <h2>Property Categories in ${esc(lead.area || lead.city)}</h2>
          <p>Explore residential sales, lettings, and commercial representation managed by ${esc(lead.businessName)} across ${esc(loc)}.</p>
        </div>
        <div class="grid-3">
          ${listings
            .map(
              (item) => `
          <article class="card card--media">
            <img src="${esc(item.img.url)}" alt="${esc(item.img.alt)}" loading="lazy" />
            <div class="card__body">
              <span class="placeholder-tag">${esc(item.badge)}</span>
              <h3>${esc(item.title)}</h3>
              <p>${esc(item.meta)}</p>
              <div style="margin-top:0.75rem;">
                <a class="btn btn-outline" href="properties.html" style="padding:0.45rem 0.85rem;font-size:0.84rem;">Explore Properties</a>
              </div>
            </div>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section section--alt">
      <div class="container grid-2" style="align-items:center;">
        <div class="hero__media">
          <img src="${esc(theme.secondaryImage.url)}" alt="${esc(theme.secondaryImage.alt)}" loading="lazy" />
        </div>
        <div>
          <span class="eyebrow">Local Office &amp; Focus</span>
          <h2>Neighborhood Advisory in ${esc(loc)}</h2>
          <p class="lead-copy">${esc(copy.aboutLead)}</p>
          <ul class="info-list">
            <li><strong>Office Location</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
            ${lead.phone ? `<li><strong>Direct Phone</strong><a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></li>` : ''}
            ${lead.email ? `<li><strong>Office Email</strong><a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a></li>` : ''}
            <li><strong>Office Hours</strong>${esc(extractOpeningHours(lead))}</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="cta-band">
      <div class="container cta-band__inner">
        <div>
          <h2 style="color:#fff;margin-bottom:0.25rem;">${esc(copy.ctaBandTitle)}</h2>
          <p>${esc(copy.ctaBandBody)}</p>
        </div>
        <div class="hero__actions">
          <a class="btn btn-primary" href="contact.html">Request Property Consultation</a>
          ${waHref ? `<a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Desk</a>` : ''}
        </div>
      </div>
    </section>`;
  }

  // 2. RESTAURANT — Dark Espresso Framed Hospitality Hero + Printed-Style Sample Menu Board
  if (brief.industryArchetype === 'restaurant') {
    const sampleMenu = getSampleMenuItems(lead);
    return `
    <section class="hero hero--hospitality">
      <div class="container hospitality-grid">
        <div>
          <span class="eyebrow">${esc(copy.heroEyebrow)}</span>
          <h1>${esc(copy.heroHeadline)}</h1>
          <p class="lead-copy">${esc(copy.heroSubheadline)}</p>
          <div class="hero__actions">
            <a class="btn btn-primary" href="reservations.html">${esc(copy.primaryCtaLabel)}</a>
            <a class="btn btn-outline-light" href="menu.html">${esc(copy.secondaryCtaLabel)}</a>
          </div>
        </div>
        <div class="hospitality-frame">
          <img src="${esc(theme.heroImage.url)}" alt="${esc(theme.heroImage.alt)}" />
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Kitchen Highlights</span>
          <h2>Curated Menu Experience at ${esc(lead.businessName)}</h2>
          <p>Browse our signature sections designed for effortless mobile reading before you dine in ${esc(loc)}.</p>
        </div>
        <div class="menu-board">
          <div class="menu-board__grid">
            ${sampleMenu
              .map(
                (dish) => `
            <div class="menu-row">
              <div class="menu-row__top">
                <span class="menu-row__name">${esc(dish.name)}</span>
                <span class="menu-row__price">Seasonal Menu</span>
              </div>
              <p>${esc(dish.desc)}</p>
            </div>`
              )
              .join('')}
          </div>
          <div style="margin-top:1.75rem;display:flex;flex-wrap:wrap;gap:0.85rem;align-items:center;justify-content:space-between;">
            <span class="placeholder-tag" style="margin:0;">Fresh Daily Kitchen Selections</span>
            <a class="btn btn-primary" href="menu.html">Explore Full Menu →</a>
          </div>
        </div>
      </div>
    </section>

    <section class="section section--alt">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Atmosphere &amp; Hospitality</span>
          <h2>Dining Experience in ${esc(loc)}</h2>
          <p>${esc(copy.aboutLead)}</p>
        </div>
        <div class="grid-3">
          ${theme.cardImages
            .map(
              (img, idx) => `
          <article class="card card--media">
            <img src="${esc(img.url)}" alt="${esc(img.alt)}" loading="lazy" />
            <div class="card__body">
              <span class="placeholder-tag">Kitchen Highlight 0${idx + 1}</span>
              <p>${esc(img.alt)}</p>
            </div>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="cta-band">
      <div class="container cta-band__inner">
        <div>
          <h2 style="color:#fff;margin-bottom:0.25rem;">${esc(copy.ctaBandTitle)}</h2>
          <p>${esc(copy.ctaBandBody)}</p>
        </div>
        <div class="hero__actions">
          <a class="btn btn-primary" href="reservations.html">Reserve a Table</a>
          ${waHref ? `<a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Bookings</a>` : ''}
        </div>
      </div>
    </section>`;
  }

  // 3. DENTAL CLINIC — Calm Bright Clinical Hero + 3-Pillar Patient Care Bar
  if (brief.industryArchetype === 'dental') {
    return `
    <section class="hero hero--clinical">
      <div class="container">
        <div class="hero__grid">
          <div>
            <span class="eyebrow">${esc(copy.heroEyebrow)}</span>
            <h1>${esc(copy.heroHeadline)}</h1>
            <p class="lead-copy">${esc(copy.heroSubheadline)}</p>
            <div class="hero__actions">
              <a class="btn btn-primary" href="appointments.html">${esc(copy.primaryCtaLabel)}</a>
              <a class="btn btn-outline" href="treatments.html">${esc(copy.secondaryCtaLabel)}</a>
            </div>
          </div>
          <div class="hero__media">
            <img src="${esc(theme.heroImage.url)}" alt="${esc(theme.heroImage.alt)}" />
          </div>
        </div>

        <div class="clinical-pillars">
          <div class="clinical-pillar">
            <strong>Patient-First Communication</strong>
            <span>Clear treatment explanations and transparent step-by-step care planning before any procedure.</span>
          </div>
          <div class="clinical-pillar">
            <strong>Modern Clinical Hygiene</strong>
            <span>Structured sterilization protocols and calm consultation rooms in ${esc(loc)}.</span>
          </div>
          <div class="clinical-pillar">
            <strong>Direct Appointment Desk</strong>
            <span>Request visits online 24/7 or message the clinic front desk directly on WhatsApp.</span>
          </div>
        </div>
      </div>
    </section>

    <section class="section section--alt">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Clinical Care Scope</span>
          <h2>Dental Treatments at ${esc(lead.businessName)}</h2>
          <p>Organized so new and returning patients in ${esc(loc)} can understand available care options before booking.</p>
        </div>
        <div class="grid-2">
          ${brief.inferredServices
            .slice(0, 4)
            .map(
              (srv, i) => `
          <article class="card">
            <div>
              <span class="placeholder-tag">0${i + 1} • Clinical Area</span>
              <h3>${esc(srv.name)}</h3>
              <p>${esc(srv.description)}</p>
            </div>
            <div style="margin-top:1rem;">
              <a class="btn btn-outline" href="appointments.html" style="padding:0.45rem 0.9rem;font-size:0.84rem;">Request Consultation</a>
            </div>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container grid-2" style="align-items:center;">
        <div class="hero__media">
          <img src="${esc(theme.secondaryImage.url)}" alt="${esc(theme.secondaryImage.alt)}" loading="lazy" />
        </div>
        <div>
          <span class="eyebrow">Practice &amp; Practitioners</span>
          <h2>Visit Our Clinic in ${esc(loc)}</h2>
          <p class="lead-copy">${esc(copy.aboutLead)}</p>
          <ul class="info-list">
            <li><strong>Clinic Address</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
            ${lead.ownerName ? `<li><strong>Lead Practitioner</strong>${esc(lead.ownerName)}</li>` : ''}
            ${lead.phone ? `<li><strong>Appointment Desk</strong><a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></li>` : ''}
            ${lead.email ? `<li><strong>Clinic Email</strong><a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a></li>` : ''}
            <li><strong>Clinic Hours</strong>${esc(extractOpeningHours(lead))}</li>
          </ul>
          <div style="margin-top:1.25rem;">
            <a class="btn btn-outline" href="doctors.html">View Clinical Team Profiles →</a>
          </div>
        </div>
      </div>
    </section>

    <section class="cta-band">
      <div class="container cta-band__inner">
        <div>
          <h2 style="color:#fff;margin-bottom:0.25rem;">${esc(copy.ctaBandTitle)}</h2>
          <p>${esc(copy.ctaBandBody)}</p>
        </div>
        <div class="hero__actions">
          <a class="btn btn-primary" href="appointments.html">Book Appointment</a>
          ${waHref ? `<a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Desk</a>` : ''}
        </div>
      </div>
    </section>`;
  }

  // 4. AUTOMOTIVE — Dark Graphite Technical Hero + 4-Step Transparent Workshop Workflow
  if (brief.industryArchetype === 'automotive') {
    const workflow = [
      { num: '01', title: 'Drop-Off & Intake', desc: 'Log vehicle symptoms, mileage, and priority concerns with the service advisor.' },
      { num: '02', title: 'Computerized Scan', desc: 'OBD-II diagnostic scan and mechanical inspection of affected systems.' },
      { num: '03', title: 'Written Estimate', desc: 'Clear parts & labor breakdown approved by the vehicle owner before work starts.' },
      { num: '04', title: 'Service & Safety Check', desc: 'Structured repair completion and final road-readiness verification.' },
    ];
    return `
    <section class="hero hero--industrial">
      <div class="container hero__grid">
        <div class="industrial-accent-box">
          <span class="eyebrow">${esc(copy.heroEyebrow)}</span>
          <h1>${esc(copy.heroHeadline)}</h1>
          <p class="lead-copy">${esc(copy.heroSubheadline)}</p>
          <div class="hero__actions">
            <a class="btn btn-primary" href="booking.html">${esc(copy.primaryCtaLabel)}</a>
            <a class="btn btn-outline-light" href="packages.html">Maintenance Packages</a>
          </div>
        </div>
        <div class="hero__media" style="border-color:#2D3542;">
          <img src="${esc(theme.heroImage.url)}" alt="${esc(theme.heroImage.alt)}" />
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Transparent Workshop Process</span>
          <h2>How Every Inspection Runs at ${esc(lead.businessName)}</h2>
          <p>Drivers in ${esc(loc)} know exactly what is inspected and approved before any wrench turns.</p>
        </div>
        <div class="workflow-strip">
          ${workflow
            .map(
              (w) => `
          <article class="workflow-step">
            <div class="workflow-step__num">${w.num}</div>
            <h3>${esc(w.title)}</h3>
            <p style="color:var(--ink-muted);font-size:0.9rem;margin:0;">${esc(w.desc)}</p>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section section--alt">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Workshop Capabilities</span>
          <h2>Mechanical &amp; Diagnostic Services</h2>
        </div>
        <div class="grid-3">
          ${theme.cardImages
            .map((img, i) => {
              const srv = brief.inferredServices[i] || {
                name: ['Computerized Diagnostics', 'Periodic Maintenance', 'Brakes & Suspension'][i],
                description: `Structured service tailored for daily drivers in ${loc}.`,
              };
              return `
          <article class="card card--media">
            <img src="${esc(img.url)}" alt="${esc(img.alt)}" loading="lazy" />
            <div class="card__body">
              <span class="placeholder-tag">Bay Capability 0${i + 1}</span>
              <h3>${esc(srv.name)}</h3>
              <p>${esc(srv.description)}</p>
            </div>
          </article>`;
            })
            .join('')}
        </div>
      </div>
    </section>

    <section class="cta-band">
      <div class="container cta-band__inner">
        <div>
          <h2 style="color:#fff;margin-bottom:0.25rem;">${esc(copy.ctaBandTitle)}</h2>
          <p>${esc(copy.ctaBandBody)}</p>
        </div>
        <div class="hero__actions">
          <a class="btn btn-primary" href="booking.html">Book Inspection Slot</a>
          ${waHref ? `<a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Workshop</a>` : ''}
        </div>
      </div>
    </section>`;
  }

  // 5. LEGAL & TAX ADVISORY — Institutional Asymmetric Hero + Numbered Practice Index
  if (brief.industryArchetype === 'legal_advisory') {
    return `
    <section class="hero hero--classic">
      <div class="container">
        <div class="classic-grid">
          <div class="classic-headline-wrap">
            <span class="eyebrow">${esc(copy.heroEyebrow)}</span>
            <h1>${esc(copy.heroHeadline)}</h1>
            <p class="lead-copy">${esc(copy.heroSubheadline)}</p>
            <div class="hero__actions">
              <a class="btn btn-primary" href="practice-areas.html">${esc(copy.secondaryCtaLabel)}</a>
              <a class="btn btn-outline" href="process.html">Our Engagement Process</a>
            </div>
          </div>
          <aside class="classic-briefing-card">
            <span class="eyebrow" style="color:#D6B785;">Confidential Intake</span>
            <h2 style="color:#FFFFFF;font-size:1.4rem;">Schedule an Initial Advisory Briefing</h2>
            <p>Speak directly with ${esc(lead.businessName)} in ${esc(loc)} regarding company incorporation, corporate tax compliance, or commercial documentation.</p>
            <p style="font-size:0.84rem;color:#94A3B8;margin-bottom:1.25rem;">Office: ${esc(lead.address || `${loc}, ${lead.country}`)}</p>
            <div style="display:flex;flex-direction:column;gap:0.65rem;">
              <a class="btn btn-primary" href="consultation.html">Request Confidential Consultation</a>
              ${waHref ? `<a class="btn btn-outline-light" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">Direct WhatsApp Desk</a>` : ''}
            </div>
          </aside>
        </div>

        <div class="hero__media" style="margin-top:2.5rem;">
          <img src="${esc(theme.heroImage.url)}" alt="${esc(theme.heroImage.alt)}" style="aspect-ratio:21/7;" />
        </div>
      </div>
    </section>

    <section class="section section--alt">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Practice Areas</span>
          <h2>Core Advisory Scope for SMEs &amp; Founders</h2>
          <p>Structured, compliance-focused advisory tailored to organizations operating in ${esc(loc)} and ${esc(lead.country)}.</p>
        </div>
        <div class="practice-index">
          ${brief.inferredServices
            .slice(0, 6)
            .map(
              (srv, i) => `
          <div class="practice-row">
            <div class="practice-row__num">0${i + 1}</div>
            <div><h3 style="margin:0;">${esc(srv.name)}</h3></div>
            <div><p style="margin:0;color:var(--ink-muted);">${esc(srv.description)}</p></div>
          </div>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="cta-band">
      <div class="container cta-band__inner">
        <div>
          <h2 style="color:#fff;margin-bottom:0.25rem;">${esc(copy.ctaBandTitle)}</h2>
          <p>${esc(copy.ctaBandBody)}</p>
        </div>
        <div class="hero__actions">
          <a class="btn btn-primary" href="consultation.html">Book Consultation</a>
          <a class="btn btn-outline-light" href="contact.html">Office Details</a>
        </div>
      </div>
    </section>`;
  }

  // 6. DEFAULT / WELLNESS / GENERAL SERVICE — Clean Modular Agency Layout
  return `
  <section class="hero">
    <div class="container hero__grid">
      <div>
        <span class="eyebrow">${esc(copy.heroEyebrow)}</span>
        <h1>${esc(copy.heroHeadline)}</h1>
        <p class="lead-copy">${esc(copy.heroSubheadline)}</p>
        <div class="hero__actions">
          <a class="btn btn-primary" href="${esc(copy.primaryCtaHref)}">${esc(copy.primaryCtaLabel)}</a>
          <a class="btn btn-outline" href="${esc(copy.secondaryCtaHref)}">${esc(copy.secondaryCtaLabel)}</a>
        </div>
      </div>
      <div class="hero__media">
        <img src="${esc(theme.heroImage.url)}" alt="${esc(theme.heroImage.alt)}" />
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <div class="section-header">
        <span class="eyebrow">Core Capabilities</span>
        <h2>Services Tailored for ${esc(loc)}</h2>
        <p>Structured around the services publicly associated with ${esc(lead.businessName)}.</p>
      </div>
      <div class="${brief.inferredServices.length === 4 || brief.inferredServices.length === 2 ? 'grid-2' : 'grid-3'}">
        ${brief.inferredServices
          .slice(0, 6)
          .map(
            (srv, idx) => `
        <article class="card">
          <div>
            <span class="placeholder-tag">0${idx + 1} • Core Service</span>
            <h3>${esc(srv.name)}</h3>
            <p>${esc(srv.description)}</p>
          </div>
        </article>`
          )
          .join('')}
      </div>
    </div>
  </section>

  <section class="section section--alt">
    <div class="container grid-2" style="align-items:center;">
      <div class="hero__media">
        <img src="${esc(theme.secondaryImage.url)}" alt="${esc(theme.secondaryImage.alt)}" loading="lazy" />
      </div>
      <div>
        <span class="eyebrow">About ${esc(lead.businessName)}</span>
        <h2>Local Presence Built on Direct Accountability</h2>
        <p class="lead-copy">${esc(copy.aboutLead)}</p>
        <ul class="info-list">
          <li><strong>Location</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
          ${lead.phone ? `<li><strong>Direct Phone</strong><a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></li>` : ''}
          ${lead.email ? `<li><strong>Direct Email</strong><a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a></li>` : ''}
          <li><strong>Business Hours</strong>${esc(extractOpeningHours(lead))}</li>
        </ul>
      </div>
    </div>
  </section>

  <section class="cta-band">
    <div class="container cta-band__inner">
      <div>
        <h2 style="color:#fff;margin-bottom:0.25rem;">${esc(copy.ctaBandTitle)}</h2>
        <p>${esc(copy.ctaBandBody)}</p>
      </div>
      <div class="hero__actions">
        <a class="btn btn-primary" href="${esc(copy.primaryCtaHref)}">${esc(copy.primaryCtaLabel)}</a>
        ${waHref ? `<a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Desk</a>` : ''}
      </div>
    </div>
  </section>`;
}

function renderPageBody(params: {
  lead: Lead;
  brief: BusinessResearchBrief;
  theme: IndustryThemeConfig;
  copy: CopyDeck;
  page: SitemapPagePlan;
}): string {
  const { lead, brief, theme, copy, page } = params;
  const loc = [lead.area, lead.city].filter(Boolean).join(', ');
  const waHref = buildWhatsappHref(lead);
  const serviceNames = brief.inferredServices.map((s) => s.name);

  if (page.filename === 'index.html') {
    return renderIndustryHomePage({ lead, brief, theme, copy });
  }

  if (page.filename === 'about.html') {
    const mapsHref = buildMapsUrl(lead);
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">About ${esc(lead.businessName)}</span>
        <h1>Serving ${esc(loc)} with Clear, Local Expertise</h1>
        <p>${esc(copy.aboutLead)}</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-2" style="align-items:start;">
        <div>
          <h2>Our Approach &amp; Local Office</h2>
          <p style="color:var(--ink-muted);">${esc(brief.businessSummary)}</p>
          <div class="card" style="margin-top:1.5rem;">
            <span class="placeholder-tag">Local Commitment</span>
            <h3>Direct, Transparent Service in ${esc(loc)}</h3>
            <p>Clients work directly with ${esc(lead.businessName)} from initial enquiry through delivery — combining local knowledge of ${esc(lead.city)} with responsive personal communication.</p>
          </div>
        </div>
        <ul class="info-list">
          <li><strong>Business Name</strong>${esc(lead.businessName)}</li>
          <li><strong>Primary Category</strong>${esc(lead.businessCategory)}</li>
          <li><strong>Service Market</strong>${esc(brief.geographicalMarket)}</li>
          <li><strong>Address</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
          ${lead.phone ? `<li><strong>Phone</strong><a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></li>` : ''}
          ${lead.email ? `<li><strong>Email</strong><a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a></li>` : ''}
          <li><strong>Operating Hours</strong>${esc(extractOpeningHours(lead))}</li>
          <li><strong>Directions</strong><a href="${esc(mapsHref)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:var(--accent);">Open in Google Maps</a></li>
          ${lead.ownerName ? `<li><strong>Key Contact</strong>${esc(lead.ownerName)}</li>` : ''}
        </ul>
      </div>
    </section>`;
  }

  // REAL ESTATE — PROPERTIES PAGE
  if (page.filename === 'properties.html') {
    const sampleListings = getSampleRealEstateListings(lead, theme);
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Property Portfolio</span>
        <h1>Properties in ${esc(loc)}</h1>
        <p>Filter residential sales, rentals, and commercial opportunities curated by ${esc(lead.businessName)} across ${esc(loc)}.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="filter-bar" role="group" aria-label="Filter property categories">
          <button type="button" class="filter-btn is-active" data-filter-btn="all">All Categories</button>
          <button type="button" class="filter-btn" data-filter-btn="buy">Buy Residential</button>
          <button type="button" class="filter-btn" data-filter-btn="rent">Rentals</button>
          <button type="button" class="filter-btn" data-filter-btn="commercial">Commercial</button>
        </div>
        <div class="grid-3">
          ${sampleListings
            .map(
              (item) => `
          <article class="card card--media" data-filter-category="${esc(item.cat)}">
            <img src="${esc(item.img.url)}" alt="${esc(item.img.alt)}" loading="lazy" />
            <div class="card__body">
              <span class="placeholder-tag">${esc(item.badge)}</span>
              <h3>${esc(item.title)}</h3>
              <p>${esc(item.meta)}</p>
              <div style="margin-top:0.85rem;">
                <a class="btn btn-outline" href="contact.html" style="padding:0.5rem 0.9rem;font-size:0.85rem;">Request Brochure &amp; Viewing</a>
              </div>
            </div>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>`;
  }

  // REAL ESTATE — BUY / SELL / RENT
  if (page.filename === 'buy.html' || page.filename === 'sell.html' || page.filename === 'rent.html') {
    const modeLabel = page.filename === 'buy.html' ? 'Buy Property' : page.filename === 'sell.html' ? 'Sell Property' : 'Rent Property';
    const subtitle =
      page.filename === 'buy.html'
        ? `Share your preferred property size, neighborhood, and target budget in ${loc} so ${lead.businessName} can shortlist matching options.`
        : page.filename === 'sell.html'
          ? `List your residential or commercial property in ${loc} with ${lead.businessName} for structured local buyer outreach.`
          : `Explore residential homes, apartments, and commercial rentals across ${loc} with clear lease guidance.`;
    const steps =
      page.filename === 'buy.html'
        ? ['1. Share Your Criteria', '2. Curated Site Visits', '3. Documentation & Closing Support']
        : page.filename === 'sell.html'
          ? ['1. Market Appraisal', '2. Qualified Buyer Matching', '3. Transparent Closing Process']
          : ['1. Rental Requirements', '2. Scheduled Property Viewings', '3. Clear Lease Guidance'];

    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">${esc(modeLabel)} • ${esc(loc)}</span>
        <h1>${esc(modeLabel)} with ${esc(lead.businessName)}</h1>
        <p>${esc(subtitle)}</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-2" style="align-items:start;">
        <div>
          <h2>How Our ${esc(modeLabel)} Process Works</h2>
          <div style="display:flex;flex-direction:column;gap:1rem;margin-top:1.25rem;">
            ${steps
              .map(
                (st) => `
            <div class="card">
              <h3>${esc(st)}</h3>
              <p>Clear, structured guidance handled directly by our local ${esc(loc)} property advisors from first enquiry to handover.</p>
            </div>`
              )
              .join('')}
          </div>
        </div>
        ${renderEnquiryFormHtml(
          lead,
          page.slug,
          `${modeLabel} Enquiry`,
          [modeLabel, 'Residential Apartment', 'Family House', 'Commercial Unit', 'General Property Consultation'],
          'Target Area / Property Size'
        )}
      </div>
    </section>`;
  }

  // RESTAURANT — MENU PAGE
  if (page.filename === 'menu.html') {
    const items = getSampleMenuItems(lead);
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Dining Menu</span>
        <h1>Menu Selections — ${esc(lead.businessName)}</h1>
        <p>Explore our house specialties, seasonal dishes, and freshly prepared selections in ${esc(loc)}.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="filter-bar" role="group" aria-label="Filter menu categories">
          <button type="button" class="filter-btn is-active" data-filter-btn="all">All Categories</button>
          <button type="button" class="filter-btn" data-filter-btn="starters">Starters</button>
          <button type="button" class="filter-btn" data-filter-btn="mains">Signature Mains</button>
          <button type="button" class="filter-btn" data-filter-btn="grill">Grill &amp; Specials</button>
          <button type="button" class="filter-btn" data-filter-btn="drinks">Desserts &amp; Drinks</button>
        </div>
        <div class="grid-2">
          ${items
            .map(
              (m) => `
          <article class="card" data-filter-category="${esc(m.cat)}">
            <div>
              <span class="placeholder-tag">Seasonal Kitchen Selection</span>
              <h3>${esc(m.name)}</h3>
              <p>${esc(m.desc)}</p>
            </div>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>`;
  }

  // RESTAURANT — GALLERY PAGE
  if (page.filename === 'gallery.html') {
    const imgs = [theme.heroImage, theme.secondaryImage, ...theme.cardImages];
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Atmosphere &amp; Cuisine</span>
        <h1>Inside ${esc(lead.businessName)}</h1>
        <p>Warm hospitality, inviting dining spaces, and freshly prepared culinary craft in ${esc(loc)}.</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-3">
        ${imgs
          .map(
            (img, i) => `
        <article class="card card--media">
          <img src="${esc(img.url)}" alt="${esc(img.alt)}" loading="lazy" />
          <div class="card__body">
            <span class="placeholder-tag">Dining Highlight 0${i + 1}</span>
            <p>${esc(img.alt)}</p>
          </div>
        </article>`
          )
          .join('')}
      </div>
    </section>`;
  }

  // DENTAL — TREATMENTS PAGE (Interactive category filters)
  if (page.filename === 'treatments.html') {
    const treatments = [
      { cat: 'preventative', name: 'Routine Checkups & Digital Assessment', desc: 'Comprehensive oral examinations and preventative dental hygiene guidance.' },
      { cat: 'preventative', name: 'Scaling, Polishing & Gum Care', desc: 'Gentle plaque removal and long-term periodontal health maintenance.' },
      { cat: 'orthodontics', name: 'Braces & Clear Aligner Consultations', desc: 'Individualized alignment assessments for teens and adults.' },
      { cat: 'restorative', name: 'Tooth-Colored Fillings & Crowns', desc: 'Durable restorative procedures explained clearly prior to treatment.' },
      { cat: 'cosmetic', name: 'Cosmetic Smile Consultation', desc: 'Conservative aesthetic enhancements tailored to natural tooth structure.' },
      { cat: 'preventative', name: 'Family & Pediatric Dental Visits', desc: 'Calm, welcoming checkups designed for children and families in ' + loc + '.' },
    ];
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Clinical Treatments</span>
        <h1>Treatments at ${esc(lead.businessName)}</h1>
        <p>Browse our core preventative, orthodontic, and restorative dental care options in ${esc(loc)}.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="filter-bar" role="group" aria-label="Filter dental treatment categories">
          <button type="button" class="filter-btn is-active" data-filter-btn="all">All Treatments</button>
          <button type="button" class="filter-btn" data-filter-btn="preventative">Preventative</button>
          <button type="button" class="filter-btn" data-filter-btn="orthodontics">Orthodontics</button>
          <button type="button" class="filter-btn" data-filter-btn="restorative">Restorative</button>
          <button type="button" class="filter-btn" data-filter-btn="cosmetic">Cosmetic</button>
        </div>
        <div class="grid-3">
          ${treatments
            .map(
              (t) => `
          <article class="card" data-filter-category="${esc(t.cat)}">
            <div>
              <span class="placeholder-tag">${esc(t.cat)}</span>
              <h3>${esc(t.name)}</h3>
              <p>${esc(t.desc)}</p>
            </div>
            <div style="margin-top:1rem;">
              <a class="btn btn-outline" href="appointments.html" style="padding:0.45rem 0.85rem;font-size:0.84rem;">Book Consultation</a>
            </div>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>`;
  }

  // DENTAL — DOCTORS PAGE
  if (page.filename === 'doctors.html') {
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Clinical Team</span>
        <h1>Dental Specialists at ${esc(lead.businessName)}</h1>
        <p>Dedicated dental care professionals providing calm, attentive treatment for individuals and families in ${esc(loc)}.</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-2">
        <article class="card">
          <span class="placeholder-tag">Lead Clinical Desk</span>
          <h3>${esc(lead.ownerName || `Lead Practitioner — ${lead.businessName}`)}</h3>
          <p><strong>Role:</strong> General &amp; Preventative Dentistry</p>
          <p><strong>Focus Areas:</strong> Comprehensive oral examinations, patient education, and tailored long-term care plans.</p>
        </article>
        <article class="card">
          <span class="placeholder-tag">Specialist Care</span>
          <h3>Orthodontic &amp; Restorative Team</h3>
          <p><strong>Role:</strong> Smile Alignment &amp; Restorative Procedures</p>
          <p><strong>Focus Areas:</strong> Conservative restorative care, aligner consultations, and preventive hygiene support.</p>
        </article>
      </div>
    </section>`;
  }

  // AUTOMOTIVE — PACKAGES PAGE
  if (page.filename === 'packages.html') {
    const tiers = [
      {
        name: 'Essential Periodic Service',
        tag: 'Routine Maintenance',
        items: ['Engine oil & filter replacement checklist', 'Fluid levels & battery health check', 'Tire pressure & visual brake inspection', 'OBD-II quick health scan'],
      },
      {
        name: 'Comprehensive Diagnostic & Tune-Up',
        tag: 'Full Workshop Check',
        items: ['Full computerized fault-code analysis', 'Air, cabin & fuel filter inspection', 'Brake pad, rotor & suspension check', 'Cooling & AC performance check'],
      },
      {
        name: 'Pre-Purchase & Safety Audit',
        tag: 'Specialist Inspection',
        items: ['Electronic systems & battery diagnostics', 'Underbody & chassis mechanical audit', 'Road-test transmission & alignment check', 'Written inspection summary before work'],
      },
    ];
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Maintenance Packages</span>
        <h1>Structured Service Tiers — ${esc(lead.businessName)}</h1>
        <p>Clear inspection checklists with transparent written estimates confirmed prior to any repair.</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-3">
        ${tiers
          .map(
            (tier) => `
        <article class="card">
          <div>
            <span class="placeholder-tag">${esc(tier.tag)}</span>
            <h3>${esc(tier.name)}</h3>
            <ul class="check-list">
              ${tier.items.map((it) => `<li>${esc(it)}</li>`).join('')}
            </ul>
          </div>
          <div style="margin-top:1.5rem;">
            <a class="btn btn-primary" href="booking.html" style="width:100%;">Request Quote / Book</a>
          </div>
        </article>`
          )
          .join('')}
      </div>
    </section>`;
  }

  // LEGAL / GENERAL — PROCESS PAGE
  if (page.filename === 'process.html') {
    const stages = [
      { num: '01', title: 'Initial Scope & Confidential Briefing', desc: `Share your business structure, timelines, and compliance goals with ${lead.businessName}.` },
      { num: '02', title: 'Document & Compliance Review', desc: 'Methodical review of required registrations, filings, or contractual obligations.' },
      { num: '03', title: 'Clear Engagement Proposal', desc: 'Transparent scope, milestones, and statutory deliverables confirmed prior to onboarding.' },
      { num: '04', title: 'Execution & Ongoing Advisory', desc: 'Dedicated filing support, compliance reminders, and direct partner accountability.' },
    ];
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Engagement Methodology</span>
        <h1>How We Work — ${esc(lead.businessName)}</h1>
        <p>A predictable 4-stage onboarding framework built for busy founders, executives, and SME owners in ${esc(loc)}.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="practice-index">
          ${stages
            .map(
              (st) => `
          <div class="practice-row">
            <div class="practice-row__num">${st.num}</div>
            <div><h3 style="margin:0;">${esc(st.title)}</h3></div>
            <div><p style="margin:0;color:var(--ink-muted);">${esc(st.desc)}</p></div>
          </div>`
            )
            .join('')}
        </div>
        <div style="margin-top:2.25rem;">
          <a class="btn btn-primary" href="${esc(copy.primaryCtaHref)}">${esc(copy.primaryCtaLabel)}</a>
        </div>
      </div>
    </section>`;
  }

  // BOOKING / RESERVATIONS / APPOINTMENTS / CONSULTATION / ENQUIRY PAGES
  if (['reservations.html', 'appointments.html', 'booking.html', 'consultation.html', 'enquiry.html'].includes(page.filename)) {
    const extraLabel =
      page.filename === 'reservations.html'
        ? 'Party Size & Preferred Evening'
        : page.filename === 'booking.html'
          ? 'Vehicle Make, Model & Year'
          : 'Preferred Date & Time Window';
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">${esc(page.title)}</span>
        <h1>${esc(page.title)} — ${esc(lead.businessName)}</h1>
        <p>${esc(page.purpose)}</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-2" style="align-items:start;">
        ${renderEnquiryFormHtml(lead, page.slug, `Request ${page.title}`, serviceNames.length ? serviceNames : [lead.industry], extraLabel)}
        <ul class="info-list">
          <li><strong>Location</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
          ${lead.phone ? `<li><strong>Phone Desk</strong><a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></li>` : ''}
          ${lead.email ? `<li><strong>Direct Email</strong><a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a></li>` : ''}
          <li><strong>Operating Hours</strong>${esc(extractOpeningHours(lead))}</li>
          ${waHref ? `<li><strong>Direct WhatsApp</strong><a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:var(--accent);">Message ${esc(lead.businessName)} on WhatsApp</a></li>` : ''}
        </ul>
      </div>
    </section>`;
  }

  // CONTACT PAGE
  if (page.filename === 'contact.html') {
    const mapsHref = buildMapsUrl(lead);
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Contact ${esc(lead.businessName)}</span>
        <h1>Get in Touch in ${esc(loc)}</h1>
        <p>Reach our team directly via phone, email, WhatsApp, or the enquiry form below.</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-2" style="align-items:start;">
        <div>
          <h2>Direct Contact Details</h2>
          <ul class="info-list" style="margin-top:1rem;">
            <li><strong>Office / Location</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
            ${lead.phone ? `<li><strong>Phone</strong><a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></li>` : ''}
            ${lead.email ? `<li><strong>Email</strong><a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a></li>` : ''}
            <li><strong>Business Hours</strong>${esc(extractOpeningHours(lead))}</li>
            <li><strong>Directions</strong><a href="${esc(mapsHref)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:var(--accent);">Open in Google Maps →</a></li>
          </ul>
          ${waHref ? `<div style="margin-top:1.25rem;"><a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></div>` : ''}
        </div>
        ${renderEnquiryFormHtml(lead, 'contact', `Send a Message to ${lead.businessName}`, serviceNames.length ? serviceNames : ['General Enquiry'], 'Best Time to Call Back')}
      </div>
    </section>`;
  }

  // SERVICES / PRACTICE AREAS PAGES
  const cards = (brief.inferredServices.length >= 3
    ? brief.inferredServices
    : [
        ...brief.inferredServices,
        { name: `Client Consultation`, description: `Initial requirements review and tailored advice for clients across ${loc}.`, isPlaceholder: false },
        { name: `Dedicated Follow-Up Support`, description: `Ongoing local assistance and transparent communication from our ${loc} team.`, isPlaceholder: false },
      ]
  )
    .map(
      (srv, idx) => `
    <article class="card">
      <div>
        <span class="placeholder-tag">0${idx + 1} • Service</span>
        <h3>${esc(srv.name)}</h3>
        <p>${esc(srv.description)}</p>
      </div>
    </article>`
    )
    .join('');

  return `
  <section class="page-hero">
    <div class="container">
      <span class="eyebrow">${esc(page.title)}</span>
      <h1>${esc(page.title)} — ${esc(lead.businessName)}</h1>
      <p>${esc(page.purpose)}</p>
    </div>
  </section>
  <section class="section">
    <div class="container">
      <div class="grid-3">${cards}</div>
      <div style="margin-top:2.5rem;text-align:center;">
        <a class="btn btn-primary" href="${esc(copy.primaryCtaHref)}">${esc(copy.primaryCtaLabel)}</a>
        <a class="btn btn-outline" href="contact.html" style="margin-left:0.5rem;">Contact Our Team</a>
      </div>
    </div>
  </section>`;
}

/**
 * Core AI Website Prototype Generation Engine
 * Strictly enforces NO_WEBSITE_FOUND gate unless explicitly overridden.
 */
export async function generateWebsitePrototype(
  leadInput: Lead,
  options: { regenerate?: boolean } = {}
): Promise<{ prototype: Prototype; lead: Lead }> {
  if (leadInput.websiteStatus !== 'NO_WEBSITE_FOUND') {
    throw new Error(
      `Website Detection Gate blocked prototype generation for "${leadInput.businessName}" (status: ${leadInput.websiteStatus}). Only NO_WEBSITE_FOUND businesses enter website prototype generation.`
    );
  }

  let lead = leadInput;
  if (!lead.researchBrief) {
    const res = await runBusinessResearch(lead);
    lead = res.lead;
  }
  const brief = lead.researchBrief!;
  const existingProto = getPrototypeByLeadId(lead.id);
  const slug = existingProto?.slug || ensureUniqueSlug(lead.businessName, 'prototypes');
  const nextVersion = existingProto ? existingProto.version + 1 : 1;
  const theme = getIndustryThemeVariant(brief.industryArchetype, slug) || INDUSTRY_THEMES.general_service;
  const fallbackCopy = buildGroundedCopyDeck(lead, brief);
  const { copy, engine } = await maybeEnrichCopyWithGemini(lead, brief, fallbackCopy);

  const siteDir = path.join(getGeneratedSitesDir(), slug);
  fs.mkdirSync(siteDir, { recursive: true });

  if (options.regenerate && fs.existsSync(siteDir)) {
    for (const f of fs.readdirSync(siteDir)) {
      if (f.endsWith('.html')) fs.unlinkSync(path.join(siteDir, f));
    }
  }

  // Write CSS & JS
  fs.writeFileSync(path.join(siteDir, 'styles.css'), buildStylesCss(theme), 'utf8');
  fs.writeFileSync(path.join(siteDir, 'app.js'), buildAppJs(slug, theme), 'utf8');

  // Write every industry-specific HTML page
  const allPages = brief.recommendedSitemap;
  const pageInfos: PrototypePageInfo[] = [];

  for (const page of allPages) {
    const metaDescription = `${page.title} — Concept website preview for ${lead.businessName} (${lead.businessCategory} in ${lead.city}, ${lead.country}). Prepared by SactanX.`;
    const bodyHtml = renderPageBody({ lead, brief, theme, copy, page });
    const fullHtml = renderShell({ lead, brief, theme, page, allPages, metaDescription, bodyHtml });
    fs.writeFileSync(path.join(siteDir, page.filename), fullHtml, 'utf8');

    pageInfos.push({
      filename: page.filename,
      title: page.title,
      navLabel: page.navLabel,
      metaDescription,
      path: `/preview/${slug}/${page.filename}`,
    });
  }

  // Write robots.txt (strict noindex staging guard), sitemap.xml, manifest.json, and project-meta.json
  fs.writeFileSync(path.join(siteDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');

  const cfg = getAppConfig();
  const localPreviewUrl = `${cfg.appBaseUrl}/preview/${slug}/`;
  const publicStagingUrl = cfg.publicPreviewBaseUrl ? `${cfg.publicPreviewBaseUrl}/${slug}/` : existingProto?.stagingUrl || null;
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pageInfos.map((p) => `  <url><loc>${localPreviewUrl}${p.filename}</loc></url>`).join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(siteDir, 'sitemap.xml'), sitemapXml, 'utf8');

  fs.writeFileSync(
    path.join(siteDir, 'manifest.json'),
    JSON.stringify(
      {
        name: `${lead.businessName} (Concept Preview)`,
        short_name: lead.businessName.slice(0, 24),
        start_url: './index.html',
        display: 'standalone',
        background_color: theme.designSystem.bgPrimary,
        theme_color: theme.designSystem.accent,
      },
      null,
      2
    ),
    'utf8'
  );

  // Run automated build & quality check audit
  const qaReport = runPrototypeQualityAudit(siteDir, pageInfos);

  fs.writeFileSync(
    path.join(siteDir, 'project-meta.json'),
    JSON.stringify(
      {
        leadId: lead.id,
        businessName: lead.businessName,
        slug,
        version: nextVersion,
        industryArchetype: brief.industryArchetype,
        heroLayout: theme.heroLayout,
        palette: theme.designSystem.paletteName,
        generatedBy: engine,
        generatedAt: new Date().toISOString(),
        pages: pageInfos,
        qualityAudit: qaReport,
      },
      null,
      2
    ),
    'utf8'
  );

  const prototype = upsertPrototype({
    leadId: lead.id,
    slug,
    industryTheme: `${brief.industryArchetype} • ${theme.heroLayout} (${theme.designSystem.paletteName})`,
    status: 'GENERATED',
    approvalStatus: 'AWAITING_REVIEW',
    deploymentStatus: publicStagingUrl ? 'DEPLOYED_STAGING' : 'LOCAL_PREVIEW',
    localPreviewUrl,
    stagingUrl: publicStagingUrl,
    deploymentProvider: publicStagingUrl ? 'Netlify Public Staging' : existingProto?.deploymentProvider || 'SactanX Local Preview Server',
    pages: pageInfos,
    designSystem: theme.designSystem,
    qualityCheckStatus: qaReport.passed ? 'PASSED' : 'NEEDS_FIX',
    qualityCheckScore: qaReport.score,
    qualityCheckReport: qaReport,
    version: nextVersion,
    generatedBy: engine,
  });

  const updatedLead = updateLead(lead.id, {
    outreachStatus: 'PROTOTYPE_GENERATED',
  })!;

  logActivity(
    lead.id,
    options.regenerate ? 'PROTOTYPE_REGENERATED' : 'PROTOTYPE_GENERATED',
    `${options.regenerate ? 'Regenerated' : 'Generated'} v${nextVersion} ${brief.industryArchetype}/${theme.heroLayout} prototype (${pageInfos.length} pages, QA ${qaReport.score}/100) for ${lead.businessName}`,
    { slug, version: nextVersion, qaScore: qaReport.score, localPreviewUrl }
  );

  return { prototype, lead: updatedLead };
}
