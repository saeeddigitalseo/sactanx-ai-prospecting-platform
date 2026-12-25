import fs from 'node:fs';
import path from 'node:path';
import { getAppConfig } from '../config';
import { ensureUniqueSlug, getGeneratedSitesDir, getPrototypeByLeadId, logActivity, updateLead, upsertPrototype } from '../db';
import { runBusinessResearch } from '../research';
import type { BusinessResearchBrief, Lead, Prototype, PrototypePageInfo, SitemapPagePlan } from '../types';
import { runPrototypeQualityAudit } from './qualityCheck';
import { INDUSTRY_THEMES, type IndustryThemeConfig } from './themes';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
        heroEyebrow: `${areaOrCity} • Real Estate Advisory`,
        heroHeadline: `Local Property Guidance in ${lead.area || lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} assists buyers, sellers, and tenants across ${areaOrCity} with transparent residential and commercial property consultations.`,
        primaryCtaLabel: 'Explore Properties',
        primaryCtaHref: 'properties.html',
        secondaryCtaLabel: 'Request Consultation',
        secondaryCtaHref: 'contact.html',
        aboutLead: `${lead.businessName} focuses on practical, neighborhood-first property representation in ${areaOrCity}, helping families and investors navigate buying, selling, and renting with clarity.`,
        ctaBandTitle: `Planning to Buy, Sell, or Rent in ${lead.area || lead.city}?`,
        ctaBandBody: `Share your property requirements with ${lead.businessName} to discuss current opportunities and next steps.`,
      };
    case 'restaurant':
      return {
        heroEyebrow: `${areaOrCity} • Family Dining & Hospitality`,
        heroHeadline: `Warm Dining & Fresh Flavors at ${lead.businessName}`,
        heroSubheadline:
          lead.description ||
          `Experience welcoming hospitality and freshly prepared dishes in ${areaOrCity} — crafted for family gatherings, evening dinners, and special occasions.`,
        primaryCtaLabel: 'Reserve a Table',
        primaryCtaHref: 'reservations.html',
        secondaryCtaLabel: 'View Sample Menu',
        secondaryCtaHref: 'menu.html',
        aboutLead: `Located in ${areaOrCity}, ${lead.businessName} brings together traditional recipes, attentive hospitality, and a comfortable setting for families and friends.`,
        ctaBandTitle: `Hosting Dinner in ${lead.area || lead.city}?`,
        ctaBandBody: `Request a table reservation or enquire about group dining and takeaway platters directly with our team.`,
      };
    case 'dental':
      return {
        heroEyebrow: `${areaOrCity} • Dental Care & Orthodontics`,
        heroHeadline: `Modern, Gentle Dental Care in ${lead.area || lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} provides calm, patient-centered preventative, cosmetic, and orthodontic dentistry for individuals and families in ${areaOrCity}.`,
        primaryCtaLabel: 'Book Appointment',
        primaryCtaHref: 'appointments.html',
        secondaryCtaLabel: 'Explore Treatments',
        secondaryCtaHref: 'treatments.html',
        aboutLead: `At ${lead.businessName} in ${areaOrCity}, every visit is designed around clear communication, clinical hygiene, and comfortable dental care tailored to your needs.`,
        ctaBandTitle: `Ready to Schedule Your Dental Visit?`,
        ctaBandBody: `Send an appointment request online or connect with our clinic desk in ${lead.area || lead.city} for convenient timings.`,
      };
    case 'automotive':
      return {
        heroEyebrow: `${areaOrCity} • Automotive Diagnostics & Maintenance`,
        heroHeadline: `Dependable Vehicle Care & Diagnostics in ${lead.area || lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} delivers structured mechanical maintenance, computerized fault diagnostics, and safety inspections for drivers in ${areaOrCity}.`,
        primaryCtaLabel: 'Book Inspection',
        primaryCtaHref: 'booking.html',
        secondaryCtaLabel: 'View Services',
        secondaryCtaHref: 'services.html',
        aboutLead: `${lead.businessName} serves vehicle owners in ${areaOrCity} with transparent diagnostic inspections and reliable maintenance workflows before any repair begins.`,
        ctaBandTitle: `Need a Diagnostic Check or Periodic Service?`,
        ctaBandBody: `Schedule an inspection slot with ${lead.businessName} and receive a clear assessment of your vehicle.`,
      };
    case 'legal_advisory':
      return {
        heroEyebrow: `${areaOrCity} • Corporate Tax & Legal Counsel`,
        heroHeadline: `Structured Corporate Tax & Legal Advisory in ${lead.city}`,
        heroSubheadline:
          lead.description ||
          `${lead.businessName} advises founders, SMEs, and growing enterprises across ${areaOrCity} on company registration, tax compliance, and commercial contracts.`,
        primaryCtaLabel: 'Request Consultation',
        primaryCtaHref: 'consultation.html',
        secondaryCtaLabel: 'Practice Areas',
        secondaryCtaHref: 'practice-areas.html',
        aboutLead: `Operating from ${areaOrCity}, ${lead.businessName} combines methodical regulatory compliance with clear business-oriented advisory for founders and management teams.`,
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

async function maybeEnrichCopyWithGemini(lead: Lead, brief: BusinessResearchBrief, fallback: CopyDeck): Promise<{ copy: CopyDeck; engine: string }> {
  const cfg = getAppConfig();
  if (!cfg.geminiApiKey) return { copy: fallback, engine: 'sactanx-industry-generator' };

  try {
    const prompt = `Write concise, agency-grade website hero and CTA copy for "${lead.businessName}" (${lead.businessCategory} in ${lead.area ? `${lead.area}, ` : ''}${lead.city}, ${lead.country}).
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
    // Use grounded copy deck
  }
  return { copy: fallback, engine: 'sactanx-industry-generator' };
}

function buildStylesCss(theme: IndustryThemeConfig): string {
  const ds = theme.designSystem;
  return `/* SactanX Prototype Design System — ${ds.paletteName} (${ds.archetype}) */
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
  font-size: 1.2rem;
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
  font-size: 0.95rem;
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
.btn-whatsapp {
  background: #1B7A43;
  color: #FFFFFF;
}
.btn-whatsapp:hover { opacity: 0.92; }

.hero {
  padding: 4.5rem 0 4rem;
  border-bottom: 1px solid var(--border);
}
.hero--industrial {
  background: #161A20;
  color: #FFFFFF;
}
.hero--industrial .eyebrow { color: #F59E0B; }
.hero--industrial .lead-copy { color: #CBD5E1; }
.hero--industrial .btn-outline { color: #FFFFFF; border-color: #64748B; }
.hero--industrial .btn-outline:hover { background: rgba(255,255,255,0.08); }

.hero__grid {
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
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
  margin-bottom: 0.85rem;
}
h1, h2, h3 {
  font-family: var(--font-display);
  line-height: 1.2;
  margin-top: 0;
  letter-spacing: -0.015em;
}
h1 { font-size: clamp(2rem, 4vw, 3.1rem); margin-bottom: 1rem; }
h2 { font-size: clamp(1.5rem, 2.8vw, 2.15rem); margin-bottom: 0.75rem; }
h3 { font-size: 1.2rem; margin-bottom: 0.5rem; }

.lead-copy {
  font-size: 1.08rem;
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
  border-radius: var(--radius);
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--bg-secondary);
}
.hero__media img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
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
.card__body { padding: 1.35rem; display: flex; flex-direction: column; gap: 0.5rem; flex: 1; }
.card p { color: var(--ink-muted); margin: 0.25rem 0 0; font-size: 0.95rem; }

.placeholder-tag {
  display: inline-block;
  align-self: flex-start;
  font-size: 0.72rem;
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
.info-list strong { display: block; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent); margin-bottom: 0.2rem; }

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
  .hero__grid, .grid-3, .footer-grid { grid-template-columns: 1fr; }
  .grid-2 { grid-template-columns: 1fr; }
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
  .main-nav.is-open { display: flex; }
  .form-row { grid-template-columns: 1fr; }
  .hero { padding: 2.75rem 0 2.5rem; }
}
`;
}

function buildAppJs(slug: string): string {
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

  // Interactive filter buttons (Properties, Menu, etc.)
  var filterBtns = document.querySelectorAll('[data-filter-btn]');
  var filterCards = document.querySelectorAll('[data-filter-category]');
  if (filterBtns.length && filterCards.length) {
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cat = btn.getAttribute('data-filter-btn');
        filterBtns.forEach(function (b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        filterCards.forEach(function (card) {
          var cardCat = card.getAttribute('data-filter-category');
          card.style.display = (cat === 'all' || cardCat === cat) ? '' : 'none';
        });
      });
    });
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
            statusEl.textContent = 'Demo enquiry received! In the live production website, this request is routed directly to the business email and WhatsApp desk.';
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

function renderEnquiryFormHtml(formType: string, heading: string, serviceOptions: string[], extraFieldLabel?: string): string {
  const optionsHtml = serviceOptions.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
  return `
  <div class="form-card">
    <span class="placeholder-tag">Interactive Demo Form</span>
    <h3>${esc(heading)}</h3>
    <p style="color:var(--ink-muted);margin-bottom:1.25rem;font-size:0.92rem;">Demo submission mode — upon launch, submissions route directly to your official business inbox and WhatsApp.</p>
    <form data-demo-form="${esc(formType)}">
      <div class="form-row">
        <div class="field">
          <label for="name-${esc(formType)}">Your Full Name</label>
          <input id="name-${esc(formType)}" name="name" type="text" required placeholder="e.g. Alex Carter" />
        </div>
        <div class="field">
          <label for="phone-${esc(formType)}">Phone / WhatsApp Number</label>
          <input id="phone-${esc(formType)}" name="phone" type="tel" required placeholder="+44 / +49 / +31 ..." />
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
      <button type="submit" class="btn btn-primary">Submit Demo Request</button>
      <div class="form-status" role="status" aria-live="polite" data-form-status></div>
    </form>
  </div>`;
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
  const { lead, theme, page, allPages, metaDescription, bodyHtml } = params;
  const loc = [lead.area, lead.city].filter(Boolean).join(', ');
  const waHref = buildWhatsappHref(lead);
  const navLinks = allPages
    .map(
      (p) =>
        `<a href="${esc(p.filename)}"${p.filename === page.filename ? ' aria-current="page"' : ''}>${esc(p.navLabel)}</a>`
    )
    .join('\n          ');

  const footerLinks = allPages.map((p) => `<li><a href="${esc(p.filename)}">${esc(p.navLabel)}</a></li>`).join('\n            ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${esc(page.title)} | ${esc(lead.businessName)} — Concept Preview</title>
  <meta name="description" content="${esc(metaDescription)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${esc(theme.googleFontsHref)}" />
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>

  <div class="concept-banner" role="note" aria-label="Prototype disclosure">
    <div class="concept-banner__inner">
      <div>
        <span class="concept-badge">SactanX Concept Preview</span>
        Unsolicited demonstration prototype created for <strong>${esc(lead.businessName)}</strong> (${esc(loc)}). Sample items &amp; placeholders will be replaced with verified client details upon authorization.
      </div>
      <div>Staging Preview Only • Not an Official Live Site</div>
    </div>
  </div>

  <header class="site-header">
    <div class="container site-header__inner">
      <a class="brand-mark" href="index.html">
        <span class="brand-mark__name">${esc(lead.businessName)}</span>
        <span class="brand-mark__loc">${esc(loc)} • ${esc(lead.industry)}</span>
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
          <p style="margin:0.75rem 0 0;font-size:0.84rem;"><strong>Address:</strong> ${esc(lead.address || `${loc}, ${lead.country} [Confirm exact address]`)}</p>
          ${lead.phone ? `<p style="margin:0.25rem 0 0;font-size:0.84rem;"><strong>Phone:</strong> <a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a></p>` : ''}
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
            ${waHref ? `<li><a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp Enquiry</a></li>` : '<li>WhatsApp [Add Official Number]</li>'}
            ${lead.gbpUrl ? `<li><a href="${esc(lead.gbpUrl)}" target="_blank" rel="noopener noreferrer">View on Google Maps</a></li>` : ''}
            ${lead.facebookUrl ? `<li><a href="${esc(lead.facebookUrl)}" target="_blank" rel="noopener noreferrer">Facebook Profile</a></li>` : ''}
            ${lead.linkedinUrl ? `<li><a href="${esc(lead.linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn Profile</a></li>` : ''}
            ${lead.instagramUrl ? `<li><a href="${esc(lead.instagramUrl)}" target="_blank" rel="noopener noreferrer">Instagram Profile</a></li>` : ''}
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>Concept website prototype prepared by <strong>SactanX Digital Agency</strong> for demonstration only.</span>
        <span>Not published as an official client site without owner authorization.</span>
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

  // HOME PAGE (tailored per industry archetype)
  if (page.filename === 'index.html') {
    const heroClass = theme.heroLayout === 'industrial' ? 'hero hero--industrial' : 'hero';
    const serviceCards = brief.inferredServices
      .slice(0, 6)
      .map(
        (srv) => `
      <article class="card">
        <div>
          ${srv.isPlaceholder ? '<span class="placeholder-tag">Sample Scope Placeholder</span>' : '<span class="placeholder-tag">Core Service</span>'}
          <h3>${esc(srv.name)}</h3>
          <p>${esc(srv.description)}</p>
        </div>
      </article>`
      )
      .join('');

    const showcaseTitle =
      brief.industryArchetype === 'real_estate'
        ? `Sample Property Categories in ${lead.area || lead.city}`
        : brief.industryArchetype === 'restaurant'
          ? 'Featured Kitchen Highlights (Sample Preview)'
          : brief.industryArchetype === 'dental'
            ? 'Core Clinical Treatments'
            : brief.industryArchetype === 'automotive'
              ? 'Workshop Inspection & Repair Capabilities'
              : brief.industryArchetype === 'legal_advisory'
                ? 'Core Advisory & Compliance Practice'
                : 'Featured Service Highlights';

    const showcaseItems =
      brief.industryArchetype === 'real_estate'
        ? [
            { tag: 'Sample Listing Placeholder • Buy', title: `Apartments & Residences — ${lead.area || lead.city}`, desc: 'Placeholder structure for verified 1-to-4 bedroom residential listings with floor area and specs once live inventory is supplied.' },
            { tag: 'Sample Listing Placeholder • Homes', title: `Townhouses & Family Homes — ${lead.city}`, desc: 'Dedicated layout for verified house specifications, floor plans, EPC details, and direct viewing requests.' },
            { tag: 'Sample Listing Placeholder • Commercial', title: 'Commercial Retail & Office Suites', desc: 'Clean commercial property cards for local retail and investment opportunities (guide prices supplied by agency).' },
          ]
        : brief.industryArchetype === 'restaurant'
          ? [
              { tag: 'Sample Menu Placeholder • Starters', title: 'Seasonal Small Plates & Antipasti', desc: 'Clean mobile-readable menu layout ready for your authentic kitchen starters and live EUR/GBP pricing.' },
              { tag: 'Sample Menu Placeholder • Mains', title: 'Signature House Mains & Fresh Pasta', desc: 'Structured category presentation designed to replace hard-to-read PDF or social photo menus on mobile.' },
              { tag: 'Sample Menu Placeholder • Group', title: 'Private Dining & Evening Reservations', desc: 'Direct enquiry pathway for evening table bookings and group celebrations without commission fees.' },
            ]
          : brief.industryArchetype === 'dental'
            ? [
                { tag: 'Preventative Care', title: 'Comprehensive Checkups & Scaling', desc: 'Routine oral examinations, digital assessment, and preventative hygiene care tailored to every age.' },
                { tag: 'Orthodontics', title: 'Braces & Clear Aligner Consultations', desc: 'Structured alignment plans explained clearly before patients commit to treatment.' },
                { tag: 'Restorative Care', title: 'Fillings, Crowns & Cosmetic Solutions', desc: 'Clear treatment overviews helping patients understand options and book consultations comfortably.' },
              ]
            : brief.industryArchetype === 'automotive'
              ? [
                  { tag: 'Diagnostics', title: 'Computerized OBD-II Fault Scanning', desc: 'Accurate fault-code assessment and clear repair estimates prior to mechanical work.' },
                  { tag: 'Maintenance', title: 'Periodic Oil, Filter & Fluid Service', desc: 'Structured service checklists tailored to local driving conditions in your city.' },
                  { tag: 'Safety Systems', title: 'Brakes, Suspension & Hybrid Checks', desc: 'Thorough mechanical inspection focused on long-term vehicle safety and reliability.' },
                ]
              : [
                  { tag: 'Advisory', title: serviceNames[0] || 'Core Consultation', desc: `Structured consultation and delivery tailored for clients in ${loc}.` },
                  { tag: 'Compliance & Delivery', title: serviceNames[1] || 'Ongoing Support', desc: 'Clear communication, documented milestones, and direct local accountability.' },
                  { tag: 'Client Focus', title: serviceNames[2] || 'Dedicated Guidance', desc: 'Straightforward onboarding designed for busy clients and business owners.' },
                ];

    const showcaseHtml = showcaseItems
      .map(
        (item, idx) => `
      <article class="card card--media">
        <img src="${esc(theme.cardImages[idx % theme.cardImages.length].url)}" alt="${esc(theme.cardImages[idx % theme.cardImages.length].alt)}" loading="lazy" />
        <div class="card__body">
          <span class="placeholder-tag">${esc(item.tag)}</span>
          <h3>${esc(item.title)}</h3>
          <p>${esc(item.desc)}</p>
        </div>
      </article>`
      )
      .join('');

    return `
    <section class="${heroClass}">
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
          <span class="eyebrow">What We Offer</span>
          <h2>Services Tailored for ${esc(loc)}</h2>
          <p>Structured around the services publicly associated with ${esc(lead.businessName)} and standard local client expectations.</p>
        </div>
        <div class="${brief.inferredServices.length === 4 || brief.inferredServices.length === 2 ? 'grid-2' : 'grid-3'}">${serviceCards}</div>
      </div>
    </section>

    <section class="section section--alt">
      <div class="container">
        <div class="section-header">
          <span class="eyebrow">Concept Showcase</span>
          <h2>${esc(showcaseTitle)}</h2>
          <p>Sample cards below illustrate how your official content will appear once live photos, specifications, and details are supplied.</p>
        </div>
        <div class="grid-3">${showcaseHtml}</div>
      </div>
    </section>

    <section class="section">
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
            <li><strong>Direct Contact</strong>${esc(lead.phone || '[Phone number to be confirmed]')}</li>
            <li><strong>Business Hours</strong>[Owner to confirm official operating hours]</li>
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

  // ABOUT PAGE
  if (page.filename === 'about.html') {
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
          <h2>Our Story &amp; Office Information</h2>
          <p style="color:var(--ink-muted);">${esc(brief.businessSummary)}</p>
          <div class="card" style="margin-top:1.5rem;">
            <span class="placeholder-tag">Owner Input Placeholder</span>
            <h3>Verified Business Story</h3>
            <p>Upon launching your official website, this section will feature your exact founding history, team introduction, and verified credentials — never fabricated assumptions.</p>
          </div>
        </div>
        <ul class="info-list">
          <li><strong>Business Name</strong>${esc(lead.businessName)}</li>
          <li><strong>Primary Category</strong>${esc(lead.businessCategory)}</li>
          <li><strong>Service Market</strong>${esc(brief.geographicalMarket)}</li>
          <li><strong>Address</strong>${esc(lead.address || `${loc}, ${lead.country} [Confirm exact address]`)}</li>
          <li><strong>Phone</strong>${esc(lead.phone || '[Confirm business phone]')}</li>
          ${lead.ownerName ? `<li><strong>Key Contact</strong>${esc(lead.ownerName)}</li>` : ''}
        </ul>
      </div>
    </section>`;
  }

  // REAL ESTATE — PROPERTIES PAGE (Interactive filterable sample showcase)
  if (page.filename === 'properties.html') {
    const sampleListings = [
      { cat: 'buy', title: `2-Bedroom Period Apartment — ${lead.area || lead.city}`, meta: 'Residential Sale • Floor area & guide price supplied by agency', img: theme.cardImages[0] },
      { cat: 'buy', title: `Family Townhouse — ${lead.area || lead.city}`, meta: 'Residential Sale • Verified photos & EPC details placeholder', img: theme.cardImages[1] },
      { cat: 'rent', title: `Modern City Flat to Let — ${lead.city}`, meta: 'Residential Rental • Monthly rent & availability supplied by agency', img: theme.cardImages[1] },
      { cat: 'commercial', title: `High-Street Retail / Studio Unit — ${lead.area || lead.city}`, meta: 'Commercial • Lease terms & square meterage supplied upon launch', img: theme.cardImages[2] },
      { cat: 'buy', title: `Investment Penthouse Suite — ${lead.city}`, meta: 'Residential Investment • Asking price & yield details placeholder', img: theme.cardImages[0] },
      { cat: 'rent', title: `Managed Office Floor — ${lead.city}`, meta: 'Commercial Letting • Lease terms placeholder', img: theme.cardImages[2] },
    ];
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Property Showcase</span>
        <h1>Properties in ${esc(loc)}</h1>
        <p>Sample listing grid demonstrating how ${esc(lead.businessName)} can organize verified residential, commercial, and rental inventory. All cards below are clearly labeled demo placeholders (no prices or properties fabricated).</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="filter-bar" role="group" aria-label="Filter property categories">
          <button type="button" class="filter-btn is-active" data-filter-btn="all">All Sample Categories</button>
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
              <span class="placeholder-tag">Sample Listing Placeholder</span>
              <h3>${esc(item.title)}</h3>
              <p>${esc(item.meta)}</p>
              <div style="margin-top:0.85rem;">
                <a class="btn btn-outline" href="contact.html" style="padding:0.5rem 0.9rem;font-size:0.85rem;">Enquire for Live Options</a>
              </div>
            </div>
          </article>`
            )
            .join('')}
        </div>
      </div>
    </section>`;
  }

  // REAL ESTATE — BUY / SELL / RENT PAGES
  if (page.filename === 'buy.html' || page.filename === 'sell.html' || page.filename === 'rent.html') {
    const modeLabel = page.filename === 'buy.html' ? 'Buy Property' : page.filename === 'sell.html' ? 'Sell Property' : 'Rent Property';
    const subtitle =
      page.filename === 'buy.html'
        ? `Share your preferred plot size, home layout, and budget range in ${loc} so ${lead.businessName} can shortlist verified options.`
        : page.filename === 'sell.html'
          ? `List your residential or commercial property in ${loc} with ${lead.businessName} for structured local buyer outreach.`
          : `Explore residential homes, portions, and commercial rentals across ${loc} with clear lease guidance.`;
    const steps =
      page.filename === 'buy.html'
        ? ['1. Share Your Criteria', '2. Shortlisted Site Visits', '3. Documentation & Transfer Support']
        : page.filename === 'sell.html'
          ? ['1. Property Assessment', '2. Qualified Buyer Matching', '3. Transparent Closing Process']
          : ['1. Rental Requirements', '2. Verified Property Viewing', '3. Lease Agreement Guidance'];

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
              <p>Clear, step-by-step guidance tailored for clients in ${esc(loc)}. [Customize steps with official brokerage policy]</p>
            </div>`
              )
              .join('')}
          </div>
        </div>
        ${renderEnquiryFormHtml(
          page.slug,
          `${modeLabel} Enquiry`,
          [modeLabel, 'Residential Plot', 'Family House', 'Commercial Unit', 'General Property Consultation'],
          'Target Area / Property Size'
        )}
      </div>
    </section>`;
  }

  // RESTAURANT — MENU PAGE
  if (page.filename === 'menu.html') {
    const items = [
      { cat: 'starters', name: 'Artisan Antipasti & Seasonal Starters [Sample Dish]', desc: 'Placeholder slot for house starters, allergen notes, and verified EUR/GBP pricing.' },
      { cat: 'starters', name: 'Freshly Baked Breads & Small Plates [Sample Dish]', desc: 'Placeholder slot for shareable table starters and chef specials.' },
      { cat: 'mains', name: 'Handmade Seasonal Pasta [Sample Dish]', desc: 'Placeholder slot for signature house pasta or regional classic dishes.' },
      { cat: 'mains', name: 'Chef Signature Main Course [Sample Dish]', desc: 'Placeholder slot for meat, seafood, and vegetarian main dishes cooked to order.' },
      { cat: 'grill', name: 'Wood-Fired & Slow-Roasted Specials [Sample Dish]', desc: 'Placeholder slot for grill dishes, seasonal sides, and dietary options.' },
      { cat: 'drinks', name: 'House Desserts, Coffee & Drinks [Sample Dish]', desc: 'Placeholder slot for artisanal desserts, espresso, and curated wine/beverage pairings.' },
    ];
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Dining Menu Preview</span>
        <h1>Sample Menu Structure for ${esc(lead.businessName)}</h1>
        <p>Mobile-friendly, searchable menu layout ready to be populated with your official dishes, allergen tags, and verified prices.</p>
      </div>
    </section>
    <section class="section">
      <div class="container">
        <div class="filter-bar" role="group" aria-label="Filter menu categories">
          <button type="button" class="filter-btn is-active" data-filter-btn="all">All Categories</button>
          <button type="button" class="filter-btn" data-filter-btn="starters">Starters</button>
          <button type="button" class="filter-btn" data-filter-btn="mains">Signature Mains</button>
          <button type="button" class="filter-btn" data-filter-btn="grill">Wood-Fired &amp; Sides</button>
          <button type="button" class="filter-btn" data-filter-btn="drinks">Desserts &amp; Drinks</button>
        </div>
        <div class="grid-2">
          ${items
            .map(
              (m) => `
          <article class="card" data-filter-category="${esc(m.cat)}">
            <div>
              <span class="placeholder-tag">Sample Menu Item • Price TBC</span>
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
        <h1>Gallery Preview</h1>
        <p>Licensed placeholder photography demonstrating the visual rhythm of ${esc(lead.businessName)}'s official dining &amp; dish gallery.</p>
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
            <span class="placeholder-tag">Licensed Stock Placeholder #${i + 1}</span>
            <p>${esc(img.alt)}</p>
          </div>
        </article>`
          )
          .join('')}
      </div>
    </section>`;
  }

  // DENTAL — DOCTORS PAGE
  if (page.filename === 'doctors.html') {
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Clinical Team</span>
        <h1>Doctors &amp; Specialists at ${esc(lead.businessName)}</h1>
        <p>Transparent clinical profile structure. Exact qualifications, national medical/dental registrations, and specialist bios are left as verified placeholders until confirmed by the practice.</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-2">
        <article class="card">
          <span class="placeholder-tag">Primary Contact Profile</span>
          <h3>${esc(lead.ownerName || 'Lead Dental Practitioner [Clinic to Confirm Name]')}</h3>
          <p><strong>Role:</strong> Lead Practitioner — ${esc(lead.businessName)}</p>
          <p><strong>Qualifications:</strong> [Insert verified dental degree &amp; national licensing credentials]</p>
          <p><strong>Focus Areas:</strong> General dentistry, patient consultations, and comprehensive treatment planning.</p>
        </article>
        <article class="card">
          <span class="placeholder-tag">Specialist Slot Placeholder</span>
          <h3>Associate Orthodontist / Specialist [Add Name]</h3>
          <p><strong>Qualifications:</strong> [Insert verified specialist credentials]</p>
          <p><strong>Focus Areas:</strong> Orthodontics, restorative treatments, and preventive hygiene.</p>
        </article>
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
        ${renderEnquiryFormHtml(page.slug, `Request ${page.title}`, serviceNames.length ? serviceNames : [lead.industry], extraLabel)}
        <ul class="info-list">
          <li><strong>Location</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
          <li><strong>Phone Desk</strong>${esc(lead.phone || '[Confirm business phone]')}</li>
          <li><strong>Operating Hours</strong>[Business to confirm official hours]</li>
          <li><strong>Direct WhatsApp</strong>${waHref ? `<a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:var(--accent);">Message ${esc(lead.businessName)} on WhatsApp</a>` : '[Connect official WhatsApp number upon launch]'}</li>
        </ul>
      </div>
    </section>`;
  }

  // CONTACT PAGE
  if (page.filename === 'contact.html') {
    return `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">Contact ${esc(lead.businessName)}</span>
        <h1>Get in Touch in ${esc(loc)}</h1>
        <p>Reach our team directly via phone, WhatsApp, or the enquiry form below.</p>
      </div>
    </section>
    <section class="section">
      <div class="container grid-2" style="align-items:start;">
        <div>
          <h2>Direct Contact Details</h2>
          <ul class="info-list" style="margin-top:1rem;">
            <li><strong>Office / Location</strong>${esc(lead.address || `${loc}, ${lead.country}`)}</li>
            <li><strong>Phone</strong>${esc(lead.phone || '[Confirm phone number]')}</li>
            <li><strong>Business Hours</strong>[Confirm operating hours]</li>
            ${lead.gbpUrl ? `<li><strong>Directions</strong><a href="${esc(lead.gbpUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:var(--accent);">Open in Google Maps</a></li>` : ''}
          </ul>
          ${waHref ? `<div style="margin-top:1.25rem;"><a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></div>` : ''}
        </div>
        ${renderEnquiryFormHtml('contact', `Send a Message to ${lead.businessName}`, serviceNames.length ? serviceNames : ['General Enquiry'], 'Best Time to Call Back')}
      </div>
    </section>`;
  }

  // SERVICES / TREATMENTS / PRACTICE AREAS / PACKAGES / PROCESS PAGES
  const cards = (brief.inferredServices.length >= 3
    ? brief.inferredServices
    : [
        ...brief.inferredServices,
        { name: `Client Consultation`, description: `Initial requirements review for ${loc} clients. [Confirm details]`, isPlaceholder: true },
        { name: `Dedicated Follow-Up Support`, description: `Ongoing local assistance and transparent communication. [Confirm details]`, isPlaceholder: true },
      ]
  )
    .map(
      (srv, idx) => `
    <article class="card">
      <div>
        <span class="placeholder-tag">${srv.isPlaceholder ? 'Sample Placeholder' : `0${idx + 1} • Service`}</span>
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
  const theme = INDUSTRY_THEMES[brief.industryArchetype] || INDUSTRY_THEMES.general_service;
  const fallbackCopy = buildGroundedCopyDeck(lead, brief);
  const { copy, engine } = await maybeEnrichCopyWithGemini(lead, brief, fallbackCopy);

  const existingProto = getPrototypeByLeadId(lead.id);
  const slug = existingProto?.slug || ensureUniqueSlug(lead.businessName, 'prototypes');
  const nextVersion = existingProto ? existingProto.version + 1 : 1;

  const siteDir = path.join(getGeneratedSitesDir(), slug);
  fs.mkdirSync(siteDir, { recursive: true });

  // Remove old html files on regeneration so stale files don't linger
  if (options.regenerate && fs.existsSync(siteDir)) {
    for (const f of fs.readdirSync(siteDir)) {
      if (f.endsWith('.html')) fs.unlinkSync(path.join(siteDir, f));
    }
  }

  // Write CSS & JS
  fs.writeFileSync(path.join(siteDir, 'styles.css'), buildStylesCss(theme), 'utf8');
  fs.writeFileSync(path.join(siteDir, 'app.js'), buildAppJs(slug), 'utf8');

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
    industryTheme: `${brief.industryArchetype} (${theme.designSystem.paletteName})`,
    status: 'GENERATED',
    approvalStatus: 'AWAITING_REVIEW',
    deploymentStatus: 'LOCAL_PREVIEW',
    localPreviewUrl,
    stagingUrl: existingProto?.stagingUrl || null,
    deploymentProvider: existingProto?.deploymentProvider || 'SactanX Local Preview Server',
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
    `${options.regenerate ? 'Regenerated' : 'Generated'} v${nextVersion} ${brief.industryArchetype} prototype (${pageInfos.length} pages, QA ${qaReport.score}/100) for ${lead.businessName}`,
    { slug, version: nextVersion, qaScore: qaReport.score, localPreviewUrl }
  );

  return { prototype, lead: updatedLead };
}
