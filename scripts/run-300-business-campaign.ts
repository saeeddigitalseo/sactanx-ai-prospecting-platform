import fs from 'node:fs';
import path from 'node:path';
import { runContactDiscoveryAndVerification } from '../src/lib/contacts';
import {
  createCampaign,
  getGeneratedSitesDir,
  getPrototypeByLeadId,
  insertLead,
  listEmails,
  listLeads,
  listPrototypes,
  updateLead,
} from '../src/lib/db';
import { runWebsiteDetection } from '../src/lib/detection';
import { generateWebsitePrototype } from '../src/lib/generator';
import { generatePersonalizedEmail } from '../src/lib/outreach';
import { runBusinessResearch } from '../src/lib/research';
import type { DataProvenanceMap, Lead } from '../src/lib/types';

const PUBLIC_PREVIEW_BASE = 'https://sactanx-eu-previews.netlify.app';
const TARGET_NEW_READY = Number(process.env.TARGET_NEW_READY || '300');

interface OverpassWave {
  label: string;
  industry: string;
  defaultCategory: string;
  country: string;
  fallbackCity: string;
  bbox: string;
  selectors: string[];
  limit: number;
}

const WAVES: OverpassWave[] = [
  // 1. DENTAL & MEDICAL CLINICS (High-value local clients)
  {
    label: 'Germany West & South Clinics',
    industry: 'Dental Clinic',
    defaultCategory: 'Dental & Medical Clinic',
    country: 'Germany',
    fallbackCity: 'Cologne',
    bbox: '47.5,6.2,51.8,13.4',
    selectors: ['["amenity"="dentist"]', '["healthcare"="dentist"]', '["healthcare"="physiotherapist"]'],
    limit: 65,
  },
  {
    label: 'Germany North & East Clinics',
    industry: 'Dental Clinic',
    defaultCategory: 'Dental & Medical Clinic',
    country: 'Germany',
    fallbackCity: 'Berlin',
    bbox: '51.8,7.0,54.8,14.5',
    selectors: ['["amenity"="dentist"]', '["healthcare"="dentist"]', '["amenity"="doctors"]'],
    limit: 55,
  },
  {
    label: 'France Clinics & Healthcare',
    industry: 'Dental Clinic',
    defaultCategory: 'Dental & Medical Clinic',
    country: 'France',
    fallbackCity: 'Lyon',
    bbox: '43.0,-1.5,50.5,7.4',
    selectors: ['["amenity"="dentist"]', '["healthcare"="dentist"]', '["healthcare"="physiotherapist"]', '["amenity"="doctors"]'],
    limit: 60,
  },
  {
    label: 'Austria & Switzerland Clinics',
    industry: 'Dental Clinic',
    defaultCategory: 'Dental & Medical Clinic',
    country: 'Austria',
    fallbackCity: 'Vienna',
    bbox: '46.2,6.2,48.9,16.9',
    selectors: ['["amenity"="dentist"]', '["healthcare"="dentist"]', '["amenity"="doctors"]'],
    limit: 55,
  },
  {
    label: 'Italy & Spain Clinics',
    industry: 'Dental Clinic',
    defaultCategory: 'Dental & Medical Clinic',
    country: 'Italy',
    fallbackCity: 'Milan',
    bbox: '39.5,7.2,46.3,15.5',
    selectors: ['["amenity"="dentist"]', '["healthcare"="dentist"]', '["amenity"="doctors"]'],
    limit: 55,
  },
  // 2. RESTAURANTS, CAFES & BOUTIQUE HOSPITALITY
  {
    label: 'Germany Restaurants & Cafes',
    industry: 'Restaurant',
    defaultCategory: 'Restaurant & Hospitality',
    country: 'Germany',
    fallbackCity: 'Munich',
    bbox: '47.5,6.2,53.8,13.8',
    selectors: ['["amenity"="restaurant"]', '["amenity"="cafe"]'],
    limit: 80,
  },
  {
    label: 'France Restaurants & Bistros',
    industry: 'Restaurant',
    defaultCategory: 'Restaurant & Bistro',
    country: 'France',
    fallbackCity: 'Paris',
    bbox: '43.2,-1.4,50.6,7.4',
    selectors: ['["amenity"="restaurant"]', '["amenity"="cafe"]'],
    limit: 80,
  },
  {
    label: 'Italy Trattorias & Restaurants',
    industry: 'Restaurant',
    defaultCategory: 'Italian Restaurant',
    country: 'Italy',
    fallbackCity: 'Rome',
    bbox: '40.5,7.3,46.2,14.5',
    selectors: ['["amenity"="restaurant"]', '["amenity"="cafe"]'],
    limit: 75,
  },
  {
    label: 'Spain Restaurants & Tapas',
    industry: 'Restaurant',
    defaultCategory: 'Restaurant & Dining',
    country: 'Spain',
    fallbackCity: 'Madrid',
    bbox: '36.6,-6.0,43.4,3.3',
    selectors: ['["amenity"="restaurant"]', '["amenity"="cafe"]'],
    limit: 70,
  },
  {
    label: 'UK & Ireland Restaurants & Cafes',
    industry: 'Restaurant',
    defaultCategory: 'Restaurant & Cafe',
    country: 'United Kingdom',
    fallbackCity: 'London',
    bbox: '50.4,-6.5,56.0,1.6',
    selectors: ['["amenity"="restaurant"]', '["amenity"="cafe"]'],
    limit: 70,
  },
  // 3. LEGAL, TAX, ACCOUNTING & ARCHITECTURE FIRMS
  {
    label: 'Germany Legal, Tax & Architects',
    industry: 'Legal & Tax Advisory',
    defaultCategory: 'Law & Tax Advisory',
    country: 'Germany',
    fallbackCity: 'Frankfurt',
    bbox: '47.6,6.2,53.8,14.2',
    selectors: ['["office"="lawyer"]', '["office"="tax_advisor"]', '["office"="accountant"]', '["office"="architect"]'],
    limit: 70,
  },
  {
    label: 'France & Belgium Legal & Architects',
    industry: 'Legal & Tax Advisory',
    defaultCategory: 'Legal & Advisory Practice',
    country: 'France',
    fallbackCity: 'Bordeaux',
    bbox: '43.2,-1.5,51.2,7.2',
    selectors: ['["office"="lawyer"]', '["office"="notary"]', '["office"="accountant"]', '["office"="architect"]'],
    limit: 65,
  },
  {
    label: 'UK, Netherlands & Poland Advisory',
    industry: 'Legal & Tax Advisory',
    defaultCategory: 'Legal & Accounting Firm',
    country: 'Netherlands',
    fallbackCity: 'Amsterdam',
    bbox: '50.2,-3.5,54.0,21.2',
    selectors: ['["office"="lawyer"]', '["office"="accountant"]', '["office"="architect"]', '["office"="tax_advisor"]'],
    limit: 65,
  },
  // 4. AUTOMOTIVE WORKSHOPS & DEALERSHIPS
  {
    label: 'Germany & Austria Auto Workshops',
    industry: 'Automotive Services',
    defaultCategory: 'Automotive Service & Diagnostics',
    country: 'Germany',
    fallbackCity: 'Stuttgart',
    bbox: '47.2,6.2,53.8,16.5',
    selectors: ['["shop"="car_repair"]', '["shop"="car"]', '["shop"="tyres"]'],
    limit: 70,
  },
  {
    label: 'France, Spain & Italy Auto Workshops',
    industry: 'Automotive Services',
    defaultCategory: 'Automotive Workshop',
    country: 'France',
    fallbackCity: 'Toulouse',
    bbox: '40.0,-4.5,50.2,14.2',
    selectors: ['["shop"="car_repair"]', '["shop"="car"]'],
    limit: 70,
  },
  {
    label: 'UK, Poland & Benelux Auto Workshops',
    industry: 'Automotive Services',
    defaultCategory: 'Automotive Repair & Service',
    country: 'United Kingdom',
    fallbackCity: 'Manchester',
    bbox: '50.3,-3.8,54.5,21.0',
    selectors: ['["shop"="car_repair"]', '["shop"="car"]'],
    limit: 65,
  },
  // 5. BEAUTY, SALONS & WELLNESS STUDIOS
  {
    label: 'Germany & Austria Salons & Wellness',
    industry: 'Wellness & Salon',
    defaultCategory: 'Beauty & Wellness Studio',
    country: 'Germany',
    fallbackCity: 'Hamburg',
    bbox: '47.3,6.2,54.2,16.5',
    selectors: ['["shop"="hairdresser"]', '["shop"="beauty"]', '["leisure"="fitness_centre"]'],
    limit: 75,
  },
  {
    label: 'France, Italy & Spain Salons & Wellness',
    industry: 'Wellness & Salon',
    defaultCategory: 'Beauty & Wellness Studio',
    country: 'France',
    fallbackCity: 'Nice',
    bbox: '40.0,-4.5,50.4,14.2',
    selectors: ['["shop"="hairdresser"]', '["shop"="beauty"]'],
    limit: 75,
  },
  // 6. REAL ESTATE EXPANSION (Southern/Eastern Europe + UK/Ireland)
  {
    label: 'Southern & Central Europe Real Estate',
    industry: 'Real Estate',
    defaultCategory: 'Real Estate Agency',
    country: 'Italy',
    fallbackCity: 'Florence',
    bbox: '37.0,-9.2,48.5,21.5',
    selectors: ['["office"="estate_agent"]', '["office"="property_management"]'],
    limit: 70,
  },
  // 7. LOCAL TRADES & B2B CONTRACTORS (Plumbers, Electricians, Carpenters, Insurance)
  {
    label: 'Germany & Austria Local Trades',
    industry: 'Local Business Services',
    defaultCategory: 'Local Specialist Contractor',
    country: 'Germany',
    fallbackCity: 'Dusseldorf',
    bbox: '47.3,6.2,54.0,16.5',
    selectors: ['["craft"="plumber"]', '["craft"="electrician"]', '["craft"="carpenter"]', '["craft"="hvac"]', '["craft"="painter"]'],
    limit: 80,
  },
  {
    label: 'France & Benelux Local Trades',
    industry: 'Local Business Services',
    defaultCategory: 'Local Specialist Contractor',
    country: 'France',
    fallbackCity: 'Nantes',
    bbox: '43.2,-2.0,52.8,7.4',
    selectors: ['["craft"="plumber"]', '["craft"="electrician"]', '["craft"="carpenter"]', '["craft"="hvac"]'],
    limit: 75,
  },
  {
    label: 'UK & Ireland Local Trades & Services',
    industry: 'Local Business Services',
    defaultCategory: 'Local Business Services',
    country: 'United Kingdom',
    fallbackCity: 'Bristol',
    bbox: '50.2,-6.5,56.0,1.6',
    selectors: ['["craft"="plumber"]', '["craft"="electrician"]', '["craft"="carpenter"]', '["shop"="hairdresser"]', '["amenity"="dentist"]'],
    limit: 75,
  },
  // 8. USA & CANADA (Bonus English-speaking businesses if still needed)
  {
    label: 'USA Northeast & Midwest Local Businesses',
    industry: 'Restaurant',
    defaultCategory: 'Local Restaurant & Cafe',
    country: 'United States',
    fallbackCity: 'Chicago',
    bbox: '39.5,-88.5,43.0,-71.0',
    selectors: ['["amenity"="restaurant"]', '["amenity"="dentist"]', '["shop"="car_repair"]', '["office"="estate_agent"]'],
    limit: 75,
  },
  {
    label: 'Poland, Czechia & Portugal Multi-Industry',
    industry: 'Local Business Services',
    defaultCategory: 'Local Service Business',
    country: 'Poland',
    fallbackCity: 'Krakow',
    bbox: '48.8,12.5,54.4,22.5',
    selectors: ['["amenity"="restaurant"]', '["amenity"="dentist"]', '["shop"="car_repair"]', '["shop"="hairdresser"]'],
    limit: 80,
  },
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
  US: 'United States',
  CA: 'Canada',
  AU: 'Australia',
  PK: 'Pakistan',
  AE: 'UAE',
};

const CHAIN_OR_NOISE_RX =
  /\b(century\s*21|re\/?max|engel\s*&?\s*v[oö]lkers|keller\s*williams|sotheby|savills|knight\s*frank|foxtons|orpi|lafor[eê]t|guy\s*hoquet|foncia|st[eé]phane\s*plaza|tecnocasa|iad\s|safti|mcdonald|starbucks|subway|burger\s*king|kfc|domino|pizza\s*hut|aldi|lidl|carrefour|shell|totalenergies|esso|bp\s|sparkasse|volksbank|postbank|deutsche\s*bank|dhl|ups|fedex|ikea|zara|h&m|decathlon|rossmann|dm-drogerie|rewe|edeka|penny|netto|kaufland|apotheke\s+am\s+bahnhof|aral|jet\s+tankstelle)\b/i;

const FREE_OR_ISP_RX =
  /@(gmail|hotmail|outlook|yahoo|aol|orange|wanadoo|sfr|free|t-online|gmx|web|freenet|telefonica|libero|aon|inode|bluewin|wp|onet|interia|o2|seznam|btinternet|sky|ziggo|kpnmail|telenet|skynet|alice|tin|sapo|arcor|icloud|live|laposte|virgilio|tiscali|vodafone|online|netcologne|bbox)\./i;

const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

let mirrorIdx = 0;

interface OverpassElement {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

async function queryOverpass(query: string): Promise<OverpassElement[]> {
  for (let attempt = 0; attempt < MIRRORS.length; attempt++) {
    const mirror = MIRRORS[(mirrorIdx + attempt) % MIRRORS.length];
    try {
      const res = await fetch(mirror, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'SactanX-Prospecting-Platform/1.0 (https://sactanx.com)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(22000),
      });
      if (res.ok) {
        mirrorIdx = (mirrorIdx + attempt + 1) % MIRRORS.length;
        const json = (await res.json()) as { elements?: OverpassElement[] };
        return json.elements || [];
      }
    } catch {
      // failover to next mirror
    }
  }
  return [];
}

function cleanEmail(raw: string | undefined): string | null {
  if (!raw) return null;
  const parts = raw
    .replace(/^mailto:/i, '')
    .split(/[;,/\s]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  for (const part of parts) {
    if (
      /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(part) &&
      !/(noreply|no-reply|donotreply|example\.com|test@|abuse@|postmaster@|webmaster@|privacy@|gdpr@|datenschutz@)/.test(part)
    ) {
      return part;
    }
  }
  return null;
}

function inferIndustryFromTags(tags: Record<string, string>, fallbackIndustry: string, fallbackCat: string): {
  industry: string;
  category: string;
  services: string[];
  description: string | null;
} {
  const amenity = (tags.amenity || '').toLowerCase();
  const healthcare = (tags.healthcare || '').toLowerCase();
  const office = (tags.office || '').toLowerCase();
  const shop = (tags.shop || '').toLowerCase();
  const craft = (tags.craft || '').toLowerCase();
  const cuisine = tags.cuisine ? tags.cuisine.replace(/[;_]/g, ', ') : '';
  const specialty = tags['healthcare:speciality'] ? tags['healthcare:speciality'].replace(/[;_]/g, ', ') : '';
  const hours = tags.opening_hours ? `Hours: ${tags.opening_hours}` : '';

  if (office === 'estate_agent' || office === 'property_management' || shop === 'estate_agent') {
    return {
      industry: 'Real Estate',
      category: office === 'property_management' ? 'Property Management' : 'Real Estate Agency',
      services: ['Residential Property Sales', 'Property Lettings & Rentals', 'Local Market Valuations', 'Buyer & Investor Advisory'],
      description: [tags.description, hours].filter(Boolean).join(' • ') || null,
    };
  }
  if (amenity === 'dentist' || healthcare === 'dentist' || amenity === 'doctors' || healthcare === 'physiotherapist') {
    const isDental = amenity === 'dentist' || healthcare === 'dentist';
    const isPhysio = healthcare === 'physiotherapist';
    return {
      industry: isDental ? 'Dental Clinic' : 'Healthcare Clinic',
      category: isDental ? 'Dental Practice' : isPhysio ? 'Physiotherapy & Rehabilitation Clinic' : 'Medical Practice',
      services: isDental
        ? ['Preventative Dental Checkups', 'Dental Hygiene & Scaling', 'Restorative & Aesthetic Care', 'Orthodontic Consultations']
        : isPhysio
          ? ['Physiotherapy Assessments', 'Rehabilitation Therapy', 'Sports Injury Recovery', 'Preventative Mobility Care']
          : ['General Medical Consultations', 'Preventative Health Screenings', 'Family Care Plans', 'Follow-Up Appointments'],
      description: [tags.description, specialty ? `Specialties: ${specialty}` : '', hours].filter(Boolean).join(' • ') || null,
    };
  }
  if (amenity === 'restaurant' || amenity === 'cafe') {
    const label = amenity === 'cafe' ? 'Cafe & Bakery' : cuisine ? `${cuisine.split(',')[0].trim()} Restaurant` : 'Restaurant';
    return {
      industry: 'Restaurant',
      category: label.charAt(0).toUpperCase() + label.slice(1),
      services: ['Dine-In Table Service', 'Seasonal Chef Menu', 'Private & Group Bookings', 'Takeaway Enquiries'],
      description: [tags.description, cuisine ? `Cuisine: ${cuisine}` : '', hours].filter(Boolean).join(' • ') || null,
    };
  }
  if (['lawyer', 'tax_advisor', 'accountant', 'architect', 'notary'].includes(office)) {
    const catMap: Record<string, string> = {
      lawyer: 'Law Practice',
      tax_advisor: 'Tax Advisory Firm',
      accountant: 'Accounting & Tax Practice',
      architect: 'Architecture Studio',
      notary: 'Notary Office',
    };
    const srvMap: Record<string, string[]> = {
      lawyer: ['Legal Counsel & Representation', 'Contract Review & Drafting', 'Corporate & Commercial Advisory', 'Confidential Client Briefings'],
      tax_advisor: ['Tax Compliance & Filings', 'SME Tax Planning', 'Bookkeeping & Financial Reporting', 'Business Structuring'],
      accountant: ['Financial Accounting', 'Tax Preparation & Compliance', 'Payroll & Bookkeeping', 'SME Business Advisory'],
      architect: ['Architectural Design & Planning', 'Residential & Commercial Renovations', 'Permit & Project Coordination', 'Interior Space Concepts'],
      notary: ['Official Document Certification', 'Property Transfer Deeds', 'Corporate Filings & Agreements', 'Estate & Inheritance Deeds'],
    };
    return {
      industry: 'Legal & Tax Advisory',
      category: catMap[office] || fallbackCat,
      services: srvMap[office] || ['Client Advisory', 'Compliance & Documentation', 'Confidential Consultation'],
      description: [tags.description, hours].filter(Boolean).join(' • ') || null,
    };
  }
  if (['car_repair', 'car', 'tyres'].includes(shop)) {
    return {
      industry: 'Automotive Services',
      category: shop === 'tyres' ? 'Tyre & Wheel Centre' : shop === 'car' ? 'Independent Car Dealership & Service' : 'Automotive Repair Workshop',
      services: ['Computerized Vehicle Diagnostics', 'Scheduled Maintenance & Servicing', 'Brakes, Tyres & Suspension', 'Pre-Inspection Safety Checks'],
      description: [tags.description, tags.brand ? `Brands serviced: ${tags.brand}` : '', hours].filter(Boolean).join(' • ') || null,
    };
  }
  if (['hairdresser', 'beauty'].includes(shop) || tags.leisure === 'fitness_centre') {
    const isHair = shop === 'hairdresser';
    return {
      industry: 'Wellness & Salon',
      category: isHair ? 'Hair Salon & Styling Studio' : shop === 'beauty' ? 'Beauty & Aesthetics Studio' : 'Fitness & Wellness Studio',
      services: isHair
        ? ['Precision Haircuts & Styling', 'Coloring & Treatments', 'Occasion Styling', 'Personal Consultations']
        : ['Personal Care Treatments', 'Skin & Aesthetics Sessions', 'Tailored Wellness Packages', 'Direct Appointment Booking'],
      description: [tags.description, hours].filter(Boolean).join(' • ') || null,
    };
  }
  if (craft) {
    const prettyCraft = craft.charAt(0).toUpperCase() + craft.slice(1).replace(/_/g, ' ');
    return {
      industry: 'Local Business Services',
      category: `${prettyCraft} & Home Services`,
      services: [`${prettyCraft} Installations & Upgrades`, 'Diagnostics & Repairs', 'Preventative Maintenance', 'Written On-Site Quotes'],
      description: [tags.description, hours].filter(Boolean).join(' • ') || null,
    };
  }
  return {
    industry: fallbackIndustry,
    category: fallbackCat,
    services: [`${fallbackCat} Consultation`, 'Tailored Client Solutions', 'Direct Local Support'],
    description: [tags.description, hours].filter(Boolean).join(' • ') || null,
  };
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

function buildShowcaseIndexHtml() {
  const leadsById = new Map(listLeads().map((l) => [l.id, l]));
  const protos = listPrototypes()
    .filter((p) => {
      const l = leadsById.get(p.leadId);
      return l && l.websiteStatus === 'NO_WEBSITE_FOUND' && l.emailVerificationStatus === 'VALID' && l.outreachStatus !== 'DISQUALIFIED';
    })
    .sort((a, b) => (b.generatedAt || '').localeCompare(a.generatedAt || ''));

  const cards = protos
    .map((p) => {
      const l = leadsById.get(p.leadId)!;
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      return `<article class="card" data-search="${esc(`${l.businessName} ${l.industry} ${l.city} ${l.country}`.toLowerCase())}">
        <div class="meta"><span>${esc(l.industry)}</span><span>${esc(l.city)}, ${esc(l.country)}</span></div>
        <h3>${esc(l.businessName)}</h3>
        <p>${esc(l.businessCategory)} • ${p.pages.length} pages • QA ${p.qualityCheckScore}/100</p>
        <a class="btn" href="./${esc(p.slug)}/">Open Live Demo →</a>
      </article>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>SactanX — Live Client Website Concept Previews</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #1E232B; color: #F8FAFC; font-family: 'Poppins', system-ui, sans-serif; }
    .wrap { max-width: 1200px; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
    .top { display: flex; justify-content: space-between; align-items: end; flex-wrap: wrap; gap: 1rem; border-bottom: 1px solid #333C4A; padding-bottom: 1.5rem; margin-bottom: 1.75rem; }
    .badge { display: inline-block; background: #FF6A00; color: #fff; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 0.25rem 0.65rem; border-radius: 4px; margin-bottom: 0.5rem; }
    h1 { margin: 0; font-size: 1.75rem; }
    .sub { color: #94A3B8; margin: 0.35rem 0 0; font-size: 0.92rem; }
    input { background: #262C36; border: 1px solid #3D4758; color: #fff; padding: 0.65rem 0.95rem; border-radius: 6px; font-family: inherit; width: 320px; max-width: 100%; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.1rem; }
    .card { background: #262C36; border: 1px solid #353E4D; border-radius: 8px; padding: 1.25rem; display: flex; flex-direction: column; gap: 0.45rem; }
    .card:hover { border-color: #FF6A00; }
    .meta { display: flex; justify-content: space-between; font-size: 0.75rem; color: #FF944D; font-weight: 600; }
    h3 { margin: 0.15rem 0 0; font-size: 1.02rem; }
    p { margin: 0 0 0.75rem; font-size: 0.82rem; color: #CBD5E1; flex: 1; }
    .btn { display: inline-block; text-align: center; background: #FF6A00; color: #fff; text-decoration: none; font-size: 0.84rem; font-weight: 600; padding: 0.55rem 0.9rem; border-radius: 5px; }
    .btn:hover { background: #E55E00; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <span class="badge">SactanX Digital Agency</span>
        <h1>Live Website Concept Previews (${protos.length})</h1>
        <p class="sub">Isolated demonstration prototypes built for verified businesses without official websites.</p>
      </div>
      <input type="search" id="q" placeholder="Filter by business, city, or industry..." />
    </div>
    <div class="grid" id="grid">${cards}</div>
  </div>
  <script>
    document.getElementById('q').addEventListener('input', function (e) {
      var val = e.target.value.toLowerCase().trim();
      document.querySelectorAll('#grid .card').forEach(function (c) {
        c.style.display = !val || c.getAttribute('data-search').indexOf(val) !== -1 ? '' : 'none';
      });
    });
  </script>
</body>
</html>`;

  fs.writeFileSync(path.join(getGeneratedSitesDir(), 'index.html'), html, 'utf8');
  return protos.length;
}

async function main() {
  process.env.PUBLIC_PREVIEW_BASE_URL = PUBLIC_PREVIEW_BASE;
  console.log('===============================================================================');
  console.log(`SACTANX 300-BUSINESS MULTI-INDUSTRY DISCOVERY, PROTOTYPE & EMAIL ENGINE`);
  console.log(`Target NEW unsent verified businesses with live websites: ${TARGET_NEW_READY}`);
  console.log('===============================================================================\n');

  const existingLeads = listLeads();
  const existingEmails = listEmails();
  const sentLeadIds = new Set(existingEmails.filter((e) => e.sequenceStep === 1 && e.sendingStatus === 'SENT_LIVE').map((e) => e.leadId));
  const seenEmails = new Set<string>();
  const seenNames = new Set<string>();

  for (const l of existingLeads) {
    if (l.email) seenEmails.add(l.email.trim().toLowerCase());
    seenNames.add(`${l.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}::${l.city.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
  }

  // Track already-existing unsent qualified leads (upgrade their prototypes + emails too!)
  const readyUnsentLeads: Lead[] = [];
  const existingUnsentQualified = existingLeads.filter(
    (l) =>
      l.websiteStatus === 'NO_WEBSITE_FOUND' &&
      l.emailVerificationStatus === 'VALID' &&
      l.email &&
      !sentLeadIds.has(l.id) &&
      !['DISQUALIFIED', 'REJECTED', 'UNSUBSCRIBED', 'EMAIL_SENT', 'FOLLOW_UP_1_SENT', 'FOLLOW_UP_2_SENT'].includes(l.outreachStatus) &&
      !CHAIN_OR_NOISE_RX.test(l.businessName)
  );

  if (existingUnsentQualified.length > 0) {
    console.log(`[STEP 0] Refreshing ${existingUnsentQualified.length} existing unsent verified leads with upgraded agency-grade websites & emails...`);
    for (const lead of existingUnsentQualified) {
      const researched = await runBusinessResearch(lead);
      const { prototype } = await generateWebsitePrototype(researched.lead, { regenerate: true });
      await generatePersonalizedEmail(researched.lead, prototype);
      readyUnsentLeads.push(researched.lead);
    }
  }

  const campaign = createCampaign({
    name: `SactanX 300-Business Multi-Industry Live Demo Campaign`,
    country: 'Multi-Region (Europe & Global)',
    city: 'Multi-City Directories',
    industry: 'Multi-Industry (Clinics, Restaurants, Legal, Auto, Real Estate, Trades)',
    businessCategory: 'Verified Businesses Without Websites',
    targetLeads: TARGET_NEW_READY,
    preferredService: 'Website Development',
    businessSize: 'SMB / Independent Local Business',
    sources: ['OpenStreetMap Public Directory (Overpass API)', 'DNS MX Verifier', 'HTTP/SSL Website Detector'],
  });

  let totalRawDiscovered = 0;
  let totalVerifiedValid = 0;
  let totalWebsiteExistsSkipped = 0;
  let totalEmailInvalidSkipped = 0;

  for (let wIdx = 0; wIdx < WAVES.length; wIdx++) {
    if (readyUnsentLeads.length >= TARGET_NEW_READY) break;
    const wave = WAVES[wIdx];
    const remainingNeeded = TARGET_NEW_READY - readyUnsentLeads.length;
    console.log(
      `\n[WAVE ${wIdx + 1}/${WAVES.length}] ${wave.label} (${wave.industry}) — need ${remainingNeeded} more ready leads...`
    );

    const blocks = wave.selectors
      .map(
        (sel) => `
      nwr${sel}["name"]["email"][!"website"][!"contact:website"][!"url"](${wave.bbox});
      nwr${sel}["name"]["contact:email"][!"website"][!"contact:website"][!"url"](${wave.bbox});`
      )
      .join('\n');

    const query = `[out:json][timeout:20];(\n${blocks}\n);out center tags ${wave.limit * 2};`;
    const elements = await queryOverpass(query);
    console.log(`  Overpass returned ${elements.length} raw directory records.`);

    // Prioritize ISP/webmail-hosted entries first (near-100% pass rate on NO_WEBSITE_FOUND!), then custom domains
    const dedupedElements: Array<{ el: OverpassElement; email: string; isWebmail: boolean }> = [];
    for (const el of elements) {
      const tags = el.tags || {};
      const name = (tags.name || '').trim();
      if (!name || name.length < 3 || name.length > 75) continue;
      if (CHAIN_OR_NOISE_RX.test(name)) continue;

      const email = cleanEmail(tags.email || tags['contact:email']);
      if (!email) continue;
      if (seenEmails.has(email)) continue;

      const city = (tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || tags['addr:municipality'] || wave.fallbackCity).trim();
      const normKey = `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}::${city.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      if (seenNames.has(normKey)) continue;

      seenEmails.add(email);
      seenNames.add(normKey);
      dedupedElements.push({ el, email, isWebmail: FREE_OR_ISP_RX.test(email) });
    }

    dedupedElements.sort((a, b) => (b.isWebmail ? 1 : 0) - (a.isWebmail ? 1 : 0));
    const batch = dedupedElements.slice(0, Math.min(wave.limit, Math.max(remainingNeeded * 2, 30)));
    totalRawDiscovered += batch.length;
    console.log(`  Processing ${batch.length} unique email-bearing candidates (${batch.filter((b) => b.isWebmail).length} webmail/ISP prioritized)...`);

    let waveQualified = 0;

    await runPool(batch, 12, async (item) => {
      if (readyUnsentLeads.length >= TARGET_NEW_READY) return;
      const tags = item.el.tags || {};
      const name = tags.name!.trim();
      const city = (tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || tags['addr:municipality'] || wave.fallbackCity).trim();
      const area = (tags['addr:suburb'] || tags['addr:quarter'] || tags['addr:district'] || '').trim() || null;
      const countryCode = (tags['addr:country'] || '').toUpperCase().trim();
      const country = COUNTRY_CODE_MAP[countryCode] || wave.country;
      const addressParts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:postcode'], city, country].filter(Boolean);
      const address = addressParts.length >= 2 ? addressParts.join(', ') : `${city}, ${country}`;
      const phone = (tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '').split(';')[0].trim() || null;
      const whatsapp = (tags['contact:whatsapp'] || phone || '').replace(/[^\d+]/g, '') || null;
      const lat = item.el.lat ?? item.el.center?.lat;
      const lon = item.el.lon ?? item.el.center?.lon;
      const gbpUrl =
        lat && lon
          ? `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${city}, ${country}`)}`;

      const fb = tags['contact:facebook'] || tags.facebook || null;
      const ig = tags['contact:instagram'] || tags.instagram || null;
      const li = tags['contact:linkedin'] || null;

      const meta = inferIndustryFromTags(tags, wave.industry, wave.defaultCategory);
      const now = new Date().toISOString();
      const provenance: DataProvenanceMap = {
        businessName: { source: 'OpenStreetMap Public Business Directory', collectedAt: now, verified: true },
        email: { source: 'OpenStreetMap Public Business Directory', collectedAt: now, verified: true },
        address: { source: 'OpenStreetMap Public Business Directory', collectedAt: now, verified: true },
      };
      if (phone) provenance.phone = { source: 'OpenStreetMap Public Business Directory', collectedAt: now, verified: true };
      if (tags.opening_hours) provenance.openingHours = { source: `OSM opening_hours: ${tags.opening_hours}`, collectedAt: now, verified: true };

      const lead = insertLead({
        campaignId: campaign.id,
        businessName: name,
        industry: meta.industry,
        businessCategory: meta.category,
        country,
        city,
        area,
        address,
        phone,
        whatsappPhone: whatsapp && whatsapp.length >= 7 ? whatsapp : null,
        gbpUrl,
        facebookUrl: fb && fb.startsWith('http') ? fb : null,
        instagramUrl: ig && ig.startsWith('http') ? ig : null,
        linkedinUrl: li && li.startsWith('http') ? li : null,
        description: meta.description,
        servicesOffered: meta.services,
        email: item.email,
        emailSource: 'OpenStreetMap Public Directory',
        recommendedService: 'Website Development',
        dataProvenance: provenance,
      });

      // Step 1: Live DNS MX & RFC Email Verification
      const contactRes = await runContactDiscoveryAndVerification(lead);
      if (contactRes.lead.emailVerificationStatus !== 'VALID') {
        totalEmailInvalidSkipped += 1;
        updateLead(lead.id, { outreachStatus: 'DISQUALIFIED' });
        return;
      }

      // Step 2: Strict Website Detection (brand domains + custom email domain HTTP/SSL probe)
      const detRes = await runWebsiteDetection(contactRes.lead);
      if (detRes.websiteStatus !== 'NO_WEBSITE_FOUND') {
        totalWebsiteExistsSkipped += 1;
        return;
      }

      if (readyUnsentLeads.length >= TARGET_NEW_READY) return;

      // Step 3: Business Research + Agency-Grade Prototype Generation + Personalized Email
      try {
        const resBrief = await runBusinessResearch(detRes.lead);
        const { prototype } = await generateWebsitePrototype(resBrief.lead, { regenerate: true });
        if (prototype.qualityCheckScore < 85) {
          console.log(`  [WARN QA] ${name} scored ${prototype.qualityCheckScore}/100`);
          return;
        }
        await generatePersonalizedEmail(resBrief.lead, prototype);
        if (readyUnsentLeads.length < TARGET_NEW_READY) {
          readyUnsentLeads.push(resBrief.lead);
          waveQualified += 1;
          totalVerifiedValid += 1;
        }
      } catch (err) {
        console.error(`  [ERR GEN] ${name}:`, err instanceof Error ? err.message : String(err));
      }
    });

    console.log(
      `  Wave ${wIdx + 1} added +${waveQualified} verified businesses with live websites & emails. Running total ready: ${readyUnsentLeads.length}/${TARGET_NEW_READY}`
    );
  }

  // Rebuild master preview showcase index
  const showcaseCount = buildShowcaseIndexHtml();

  // Export clean CSV report of all unsent ready leads
  const latestLeadsById = new Map(listLeads().map((l) => [l.id, l]));
  const latestEmails = listEmails().filter(
    (e) =>
      e.sequenceStep === 1 &&
      e.sendingStatus === 'DRAFT' &&
      (() => {
        const l = latestLeadsById.get(e.leadId);
        return Boolean(
          l &&
            l.websiteStatus === 'NO_WEBSITE_FOUND' &&
            l.emailVerificationStatus === 'VALID' &&
            l.email &&
            !['DISQUALIFIED', 'REJECTED', 'UNSUBSCRIBED', 'EMAIL_SENT'].includes(l.outreachStatus)
        );
      })()
  );

  const csvRows = [
    ['Business Name', 'Industry', 'Category', 'City', 'Country', 'Email', 'Phone', 'Live Preview URL', 'QA Score', 'Email Subject'].join(','),
  ];
  const csvEsc = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  for (const em of latestEmails) {
    const l = latestLeadsById.get(em.leadId)!;
    const p = getPrototypeByLeadId(l.id);
    csvRows.push(
      [
        csvEsc(l.businessName),
        csvEsc(l.industry),
        csvEsc(l.businessCategory),
        csvEsc(l.city),
        csvEsc(l.country),
        csvEsc(l.email),
        csvEsc(l.phone || ''),
        csvEsc(p?.stagingUrl || em.previewUrl),
        csvEsc(p?.qualityCheckScore ?? ''),
        csvEsc(em.subject),
      ].join(',')
    );
  }
  const csvPath = path.join(process.cwd(), 'data', 'sactanx-300-outreach-ready.csv');
  fs.writeFileSync(csvPath, csvRows.join('\n'), 'utf8');

  // Print industry breakdown
  const byIndustry: Record<string, number> = {};
  for (const em of latestEmails) {
    const ind = latestLeadsById.get(em.leadId)?.industry || 'Other';
    byIndustry[ind] = (byIndustry[ind] || 0) + 1;
  }

  console.log('\n===============================================================================');
  console.log('SACTANX 300-BUSINESS CAMPAIGN BUILD COMPLETE');
  console.log('===============================================================================');
  console.log(`Raw unique directory candidates checked : ${totalRawDiscovered}`);
  console.log(`Disqualified (existing website found)   : ${totalWebsiteExistsSkipped}`);
  console.log(`Disqualified (email invalid/no MX)      : ${totalEmailInvalidSkipped}`);
  console.log(`NEW strictly verified & built this run  : ${totalVerifiedValid}`);
  console.log(`TOTAL unsent ready drafts in queue      : ${latestEmails.length}`);
  console.log(`Master showcase hub entries             : ${showcaseCount}`);
  console.log(`CSV export saved to                     : ${csvPath}`);
  console.log('Breakdown by Industry                   :', byIndustry);
}

main().catch((err) => {
  console.error('300-BUSINESS CAMPAIGN FAILED:', err);
  process.exit(1);
});
