import { getAppConfig } from '../config';
import { logActivity, updateLead } from '../db';
import type { BusinessResearchBrief, Lead, SitemapPagePlan } from '../types';

export function detectIndustryArchetype(industry: string, category: string): BusinessResearchBrief['industryArchetype'] {
  const text = `${industry} ${category}`.toLowerCase();
  if (/real estate|property|estate|realtor|broker|housing|plot/.test(text)) return 'real_estate';
  if (/restaurant|tandoor|kitchen|cafe|bistro|bakery|food|dining|grill|catering/.test(text)) return 'restaurant';
  if (/dental|dentist|orthodont|smile|clinic|medical|healthcare|doctor/.test(text)) return 'dental';
  if (/auto|car|mechanic|garage|workshop|motor|tire|vehicle/.test(text)) return 'automotive';
  if (/law|legal|tax|account|audit|attorney|advocate|advisory|consult/.test(text)) return 'legal_advisory';
  if (/gym|fitness|salon|spa|wellness|yoga|beauty|barber/.test(text)) return 'wellness_fitness';
  return 'general_service';
}

export function getSitemapForArchetype(archetype: BusinessResearchBrief['industryArchetype']): SitemapPagePlan[] {
  switch (archetype) {
    case 'real_estate':
      return [
        { slug: 'index', filename: 'index.html', title: 'Home', navLabel: 'Home', purpose: 'Hero value proposition, area coverage, quick Buy/Sell/Rent pathways, and property consultation CTA.', sections: ['Hero', 'Service Pillars', 'Featured Sample Listings', 'Neighborhood Focus', 'Consultation CTA'] },
        { slug: 'about', filename: 'about.html', title: 'About Us', navLabel: 'About Us', purpose: 'Local market commitment, transparent process, and verified office details.', sections: ['Agency Overview', 'Our Client Process', 'Local Area Focus', 'Office Details'] },
        { slug: 'properties', filename: 'properties.html', title: 'Properties', navLabel: 'Properties', purpose: 'Interactive filterable showcase of sample property categories (clearly marked as demo placeholders).', sections: ['Filter Controls', 'Sample Listing Grid', 'Enquiry Callout'] },
        { slug: 'buy', filename: 'buy.html', title: 'Buy Property', navLabel: 'Buy Property', purpose: 'Structured guidance for homebuyers and investors with buyer requirement form.', sections: ['Buyer Advisory Steps', 'Property Types', 'Buyer Requirement Form'] },
        { slug: 'sell', filename: 'sell.html', title: 'Sell Property', navLabel: 'Sell Property', purpose: 'Seller onboarding process and property valuation enquiry form.', sections: ['Selling Workflow', 'Seller Enquiry Form'] },
        { slug: 'rent', filename: 'rent.html', title: 'Rent Property', navLabel: 'Rent Property', purpose: 'Residential & commercial rental guidance and tenant enquiry form.', sections: ['Rental Options', 'Tenant Enquiry Form'] },
        { slug: 'contact', filename: 'contact.html', title: 'Contact Us', navLabel: 'Contact Us', purpose: 'Direct address, phone, WhatsApp enquiry link, and general contact form.', sections: ['Contact Info & Hours Placeholder', 'Direct Enquiry Form', 'WhatsApp Quick Connect'] },
      ];
    case 'restaurant':
      return [
        { slug: 'index', filename: 'index.html', title: 'Home', navLabel: 'Home', purpose: 'Culinary atmosphere hero, signature dishes preview, and table reservation CTA.', sections: ['Hero', 'Dining Experience', 'Signature Categories', 'Reservation Callout'] },
        { slug: 'about', filename: 'about.html', title: 'About', navLabel: 'About', purpose: 'Kitchen philosophy, hospitality standards, and local neighborhood location.', sections: ['Our Story Placeholder', 'Hospitality Pillars', 'Location Overview'] },
        { slug: 'menu', filename: 'menu.html', title: 'Menu', navLabel: 'Menu', purpose: 'Interactive categorized menu showcase with clearly labeled sample menu placeholders.', sections: ['Category Filter Tabs', 'Sample Menu Sections', 'Dietary Note'] },
        { slug: 'gallery', filename: 'gallery.html', title: 'Gallery', navLabel: 'Gallery', purpose: 'Curated hospitality and dish photography showcase.', sections: ['Atmosphere Grid', 'Private Dining Preview'] },
        { slug: 'reservations', filename: 'reservations.html', title: 'Reservations', navLabel: 'Reservations', purpose: 'Interactive table booking demo form with party size, date, and WhatsApp option.', sections: ['Reservation Form', 'Group Dining Notes'] },
        { slug: 'contact', filename: 'contact.html', title: 'Contact', navLabel: 'Contact', purpose: 'Location details, phone, social channels, and general enquiry form.', sections: ['Address & Hours Placeholder', 'Contact Form'] },
      ];
    case 'dental':
      return [
        { slug: 'index', filename: 'index.html', title: 'Home', navLabel: 'Home', purpose: 'Reassuring clinical hero, core dental services, patient-first standards, and booking CTA.', sections: ['Hero', 'Core Treatments', 'Patient Care Standards', 'Booking CTA'] },
        { slug: 'about', filename: 'about.html', title: 'About', navLabel: 'About', purpose: 'Clinic hygiene standards, patient comfort approach, and verified clinic location.', sections: ['Clinic Philosophy', 'Sterilization & Care Standards', 'Location Details'] },
        { slug: 'treatments', filename: 'treatments.html', title: 'Treatments', navLabel: 'Treatments', purpose: 'Clear overview of preventative, cosmetic, orthodontic, and restorative dental services.', sections: ['Treatment Categories', 'Consultation Note'] },
        { slug: 'doctors', filename: 'doctors.html', title: 'Doctors', navLabel: 'Doctors', purpose: 'Structured practitioner profiles with clearly marked credential placeholders (never fabricated).', sections: ['Lead Practitioner Card', 'Clinical Team Placeholder Slots'] },
        { slug: 'appointments', filename: 'appointments.html', title: 'Appointment Booking', navLabel: 'Appointment Booking', purpose: 'Interactive appointment request demo form with treatment selector and preferred time.', sections: ['Booking Form', 'What to Expect'] },
        { slug: 'contact', filename: 'contact.html', title: 'Contact', navLabel: 'Contact', purpose: 'Clinic address, phone, WhatsApp desk contact, and enquiry form.', sections: ['Clinic Contact Details', 'Enquiry Form'] },
      ];
    case 'automotive':
      return [
        { slug: 'index', filename: 'index.html', title: 'Home', navLabel: 'Home', purpose: 'Workshop hero, diagnostic precision highlights, core services, and inspection booking CTA.', sections: ['Hero', 'Workshop Capabilities', 'Service Workflow', 'Book Inspection CTA'] },
        { slug: 'about', filename: 'about.html', title: 'About Us', navLabel: 'About Us', purpose: 'Workshop standards, transparent inspection estimates, and facility location.', sections: ['Workshop Overview', 'Inspection Standards', 'Location'] },
        { slug: 'services', filename: 'services.html', title: 'Services', navLabel: 'Services', purpose: 'Detailed breakdown of diagnostics, maintenance, brakes, suspension, and hybrid care.', sections: ['Service Matrix', 'Quality Assurance'] },
        { slug: 'packages', filename: 'packages.html', title: 'Maintenance Packages', navLabel: 'Packages', purpose: 'Sample periodic maintenance plans with transparent placeholder pricing notes.', sections: ['Maintenance Tiers', 'Custom Quote CTA'] },
        { slug: 'booking', filename: 'booking.html', title: 'Book Inspection', navLabel: 'Book Inspection', purpose: 'Interactive vehicle drop-off & diagnostic booking demo form.', sections: ['Vehicle Service Form', 'Urgent Assistance Info'] },
        { slug: 'contact', filename: 'contact.html', title: 'Contact', navLabel: 'Contact', purpose: 'Workshop address, phone, WhatsApp service desk, and contact form.', sections: ['Workshop Location & Phone', 'Contact Form'] },
      ];
    case 'legal_advisory':
      return [
        { slug: 'index', filename: 'index.html', title: 'Home', navLabel: 'Home', purpose: 'Authoritative advisory hero, core practice areas, structured engagement model, and consultation CTA.', sections: ['Hero', 'Practice Areas', 'Engagement Methodology', 'Consultation CTA'] },
        { slug: 'about', filename: 'about.html', title: 'About the Firm', navLabel: 'About', purpose: 'Firm overview, client confidentiality commitment, and office location.', sections: ['Firm Overview', 'Principles of Practice', 'Office Location'] },
        { slug: 'practice-areas', filename: 'practice-areas.html', title: 'Practice Areas', navLabel: 'Practice Areas', purpose: 'Structured overview of corporate tax, compliance, registration, and commercial advisory.', sections: ['Practice Cards', 'Advisory Scope'] },
        { slug: 'process', filename: 'process.html', title: 'Advisory Process', navLabel: 'Our Process', purpose: 'Clear 4-stage onboarding and compliance workflow for businesses.', sections: ['4-Step Methodology', 'Documentation Checklist'] },
        { slug: 'consultation', filename: 'consultation.html', title: 'Consultation', navLabel: 'Consultation', purpose: 'Confidential consultation request demo form.', sections: ['Consultation Request Form', 'Confidentiality Notice'] },
        { slug: 'contact', filename: 'contact.html', title: 'Contact', navLabel: 'Contact', purpose: 'Office suite details, phone, LinkedIn, and direct message form.', sections: ['Office Details', 'Contact Form'] },
      ];
    default:
      return [
        { slug: 'index', filename: 'index.html', title: 'Home', navLabel: 'Home', purpose: 'Clear service positioning hero, core offerings, local trust highlights, and enquiry CTA.', sections: ['Hero', 'Core Offerings', 'How We Work', 'Enquiry CTA'] },
        { slug: 'about', filename: 'about.html', title: 'About Us', navLabel: 'About', purpose: 'Business introduction, service standards, and verified location.', sections: ['Introduction', 'Service Values', 'Location'] },
        { slug: 'services', filename: 'services.html', title: 'Services', navLabel: 'Services', purpose: 'Detailed breakdown of services tailored to local customers.', sections: ['Service Cards', 'Custom Requests'] },
        { slug: 'process', filename: 'process.html', title: 'How It Works', navLabel: 'Process', purpose: 'Simple 3-step customer journey from enquiry to completion.', sections: ['Step-by-Step Flow', 'FAQ Placeholders'] },
        { slug: 'enquiry', filename: 'enquiry.html', title: 'Request Quote', navLabel: 'Request Quote', purpose: 'Interactive quote / booking request demo form.', sections: ['Enquiry Form'] },
        { slug: 'contact', filename: 'contact.html', title: 'Contact Us', navLabel: 'Contact', purpose: 'Address, phone, WhatsApp link, and contact form.', sections: ['Contact Details', 'Contact Form'] },
      ];
  }
}

function buildFallbackResearchBrief(lead: Lead): BusinessResearchBrief {
  const archetype = detectIndustryArchetype(lead.industry, lead.businessCategory);
  const locationLabel = [lead.area, lead.city, lead.country].filter(Boolean).join(', ');
  const sitemap = getSitemapForArchetype(archetype);

  const verifiedFactsUsed: string[] = [
    `Business Name: ${lead.businessName}`,
    `Industry / Category: ${lead.industry} (${lead.businessCategory})`,
    `Location: ${locationLabel}`,
  ];
  if (lead.ownerName) verifiedFactsUsed.push(`Public Contact / Owner: ${lead.ownerName}`);
  if (lead.address) verifiedFactsUsed.push(`Public Address: ${lead.address}`);
  if (lead.phone) verifiedFactsUsed.push(`Public Phone: ${lead.phone}`);
  if (lead.description) verifiedFactsUsed.push(`Public Business Summary: ${lead.description}`);
  if (lead.servicesOffered.length) verifiedFactsUsed.push(`Listed Services: ${lead.servicesOffered.join(', ')}`);

  const baseServices =
    lead.servicesOffered.length > 0
      ? lead.servicesOffered.map((s) => ({
          name: s,
          description: `Dedicated ${s.toLowerCase()} guidance tailored for clients in ${lead.area || lead.city}. [Replace with official service details]`,
          isPlaceholder: false,
        }))
      : [
          {
            name: `${lead.industry} Consultation`,
            description: `Core ${lead.industry.toLowerCase()} service for customers in ${locationLabel}. [Demo Placeholder — confirm exact scope]`,
            isPlaceholder: true,
          },
        ];

  const archetypeMeta: Record<
    BusinessResearchBrief['industryArchetype'],
    {
      audience: string[];
      brand: BusinessResearchBrief['brandIdentityDirection'];
      competitors: string[];
      impact: string[];
      features: string[];
      placeholders: string[];
    }
  > = {
    real_estate: {
      audience: [
        `Homebuyers searching for residential plots and houses in ${lead.area || lead.city}`,
        `Property owners looking for a trusted local agent to sell or rent in ${lead.city}`,
        `Overseas and local investors evaluating residential & commercial opportunities in ${lead.area || lead.city}`,
      ],
      brand: {
        positioning: `Trusted neighborhood real estate advisor for ${lead.area || lead.city}`,
        toneOfVoice: 'Consultative, grounded, transparent, and locally knowledgeable',
        paletteRationale: 'Warm architectural alabaster paired with deep charcoal slate and understated bronze accents conveys stability and real-estate credibility.',
        visualStyle: 'Editorial architectural grid with clean property specification cards, serif headlines, and zero visual clutter.',
      },
      competitors: [
        `Established ${lead.city} real estate portals and agencies already capturing high-intent Google searches for "${lead.area || lead.city} property for sale".`,
        'Agencies relying solely on Facebook pages miss buyers comparing verified offices on Google.',
      ],
      impact: [
        `Capture high-intent local Google searches for buying, selling, and renting in ${lead.area || lead.city}`,
        'Convert mobile visitors directly into WhatsApp and structured property requirement leads',
        'Establish instant credibility with overseas investors who search a brokerage online before calling',
      ],
      features: [
        'Dedicated Buy, Sell, and Rent landing pages',
        'Filterable property showcase structure (ready for live listings)',
        'Structured property enquiry & valuation forms',
        'WhatsApp direct enquiry integration',
        `Local ${lead.area || lead.city} location and office visibility`,
      ],
      placeholders: [
        'Sample property cards and sizes/prices are marked as [Sample Listing Placeholder]',
        'Office business hours marked as [Confirm Business Hours]',
        'Team bios and historical transaction counts intentionally omitted until verified by owner',
      ],
    },
    restaurant: {
      audience: [
        `Families and groups dining out in ${lead.area || lead.city}`,
        `Local diners searching Google Maps for menus, ambiance, and reservations in ${lead.city}`,
        'Event hosts exploring catering or family platter bookings',
      ],
      brand: {
        positioning: `Welcoming culinary destination in ${lead.area || lead.city}`,
        toneOfVoice: 'Warm, inviting, sensory, and hospitality-first',
        paletteRationale: 'Rich espresso ink, warm linen cream surfaces, and roasted saffron accents evoke spice, warmth, and refined dining.',
        visualStyle: 'Editorial hospitality layout with clean menu category tabs, inviting food & dining imagery, and prominent table reservation flow.',
      },
      competitors: [
        `Nearby ${lead.city} restaurants with searchable online menus and direct reservation forms that save diners from hunting through social posts.`,
      ],
      impact: [
        'Make the full menu immediately readable on mobile without blurry photo uploads',
        'Capture direct table reservations and catering enquiries without third-party commissions',
        'Strengthen local SEO visibility for cuisine and neighborhood searches',
      ],
      features: [
        'Interactive categorized Menu page',
        'Curated dining & atmosphere Gallery',
        'Table Reservations request form with party size & timing',
        'WhatsApp quick booking & directions integration',
      ],
      placeholders: [
        'Sample dish list and prices marked as [Sample Menu Placeholder — replace with live menu & prices]',
        'Opening hours marked as [Confirm Dining Hours]',
        'Customer reviews and ratings intentionally not fabricated',
      ],
    },
    dental: {
      audience: [
        `Patients in ${lead.area || lead.city} seeking routine dental checkups, hygiene, or orthodontics`,
        'Families comparing clean, modern dental practices online before booking an appointment',
      ],
      brand: {
        positioning: `Modern, patient-centered dental care in ${lead.area || lead.city}`,
        toneOfVoice: 'Calm, reassuring, clear, and clinically trustworthy',
        paletteRationale: 'Crisp clinical porcelain paired with deep ocean teal and muted sage fosters calm confidence and cleanliness.',
        visualStyle: 'Airy medical-editorial layout with clear treatment explanations, structured doctor cards, and frictionless appointment booking.',
      },
      competitors: [
        `Multi-specialty clinics in ${lead.city} that rank on Google with clear treatment pages and online appointment booking.`,
      ],
      impact: [
        'Give new patients clear answers on treatments before they call the front desk',
        'Reduce phone friction with a 24/7 online appointment request flow',
        'Build immediate trust for higher-value orthodontic and restorative consultations',
      ],
      features: [
        'Dedicated Treatments overview page',
        'Practitioner & clinic standards section (with verified-credential placeholders)',
        'Online Appointment Booking demo form',
        'WhatsApp clinic desk quick connect',
      ],
      placeholders: [
        'Practitioner degrees, national licensing numbers, and consultation fees marked as [Practice to Confirm]',
        'Clinic hours marked as [Confirm Clinic Timings]',
        'Patient testimonials and before/after claims intentionally excluded',
      ],
    },
    automotive: {
      audience: [
        `Vehicle owners in ${lead.area || lead.city} needing diagnostics, periodic service, or mechanical repair`,
        'Busy drivers searching mobile for a transparent workshop they can trust',
      ],
      brand: {
        positioning: `Precision automotive diagnostics and maintenance workshop in ${lead.area || lead.city}`,
        toneOfVoice: 'Straightforward, technical, dependable, and transparent',
        paletteRationale: 'Deep graphite slate, cool workshop steel, and high-visibility signal amber project mechanical precision and reliability.',
        visualStyle: 'Clean technical grid with structured service capabilities, transparent inspection workflow, and fast mobile booking.',
      },
      competitors: [
        `Authorized dealerships and branded service centers in ${lead.city} capturing drivers through structured service booking pages.`,
      ],
      impact: [
        'Convert mobile searchers into scheduled inspection drop-offs',
        'Communicate diagnostic capabilities and maintenance transparency clearly',
        'Reduce repetitive calls with clear service categories and WhatsApp quote requests',
      ],
      features: [
        'Categorized mechanical & diagnostic Services page',
        'Maintenance Packages template structure',
        'Interactive Book Inspection demo form (vehicle make/model + symptom)',
        'WhatsApp service desk button',
      ],
      placeholders: [
        'Package prices marked as [Workshop to Confirm Pricing]',
        'Supported vehicle brand list marked as [Confirm Supported Makes]',
        'Workshop hours marked as [Confirm Workshop Hours]',
      ],
    },
    legal_advisory: {
      audience: [
        `Founders, SME owners, and corporate teams in ${lead.area || lead.city} seeking tax, registration, and legal advisory`,
        'Decision-makers evaluating firm credibility online before requesting a consultation',
      ],
      brand: {
        positioning: `Structured corporate tax & legal advisory firm in ${lead.area || lead.city}`,
        toneOfVoice: 'Composed, authoritative, concise, and confidential',
        paletteRationale: 'Oxford navy, warm ivory paper, and muted antique gold communicate institutional gravity and discretion.',
        visualStyle: 'Refined editorial typography with serif headlines, generous spacing, structured practice cards, and confidential enquiry intake.',
      },
      competitors: [
        `Advisory firms in ${lead.city} publishing clear practice-area pages that attract corporate and SME search inquiries.`,
      ],
      impact: [
        'Present firm expertise and practice areas with corporate credibility',
        'Capture structured consultation inquiries directly from search and LinkedIn visitors',
        'Clarify onboarding steps for busy founders and finance teams',
      ],
      features: [
        'Structured Practice Areas overview',
        'Transparent 4-step Advisory Process page',
        'Confidential Consultation Request demo form',
        'Office suite & professional contact page',
      ],
      placeholders: [
        'Partner bar/chartered tax credentials and fee structures marked as [Firm to Confirm]',
        'Client count and case histories intentionally omitted (never fabricated)',
      ],
    },
    wellness_fitness: {
      audience: [`Local residents in ${lead.area || lead.city} looking for professional wellness and service appointments`],
      brand: {
        positioning: `Modern local studio in ${lead.area || lead.city}`,
        toneOfVoice: 'Energizing, welcoming, and clear',
        paletteRationale: 'Clean stone neutrals paired with deep botanical green and crisp dark ink feel balanced and contemporary.',
        visualStyle: 'Minimal modern layout with generous breathing room and easy booking.',
      },
      competitors: [`Local studios in ${lead.city} with online schedules and booking forms.`],
      impact: ['Make services discoverable on Google', 'Enable 24/7 appointment or membership enquiries'],
      features: ['Service catalog', 'Booking enquiry form', 'WhatsApp quick connect', 'Location & directions'],
      placeholders: ['Membership/service rates marked as [Confirm Pricing]', 'Hours marked as [Confirm Hours]'],
    },
    general_service: {
      audience: [`Local customers and businesses in ${lead.area || lead.city} searching for ${lead.businessCategory}`],
      brand: {
        positioning: `Dependable ${lead.businessCategory} serving ${lead.area || lead.city}`,
        toneOfVoice: 'Clear, professional, approachable, and solution-oriented',
        paletteRationale: 'Crisp off-white canvas with deep slate ink and a refined cobalt/terracotta accent creates modern clarity.',
        visualStyle: 'Clean agency-crafted modular grid with crisp typography and clear calls to action.',
      },
      competitors: [`Local ${lead.industry} competitors in ${lead.city} already ranking with official service websites.`],
      impact: [
        `Establish an official digital storefront for ${lead.businessName} in ${lead.city}`,
        'Capture local search leads through structured enquiry forms and WhatsApp',
      ],
      features: ['Service overview', 'How It Works workflow', 'Request Quote form', 'WhatsApp enquiry button'],
      placeholders: ['Exact pricing and hours marked as [Business to Confirm]', 'Testimonials intentionally omitted'],
    },
  };

  const meta = archetypeMeta[archetype];

  return {
    businessSummary:
      lead.description ||
      `${lead.businessName} operates as a ${lead.businessCategory} in ${locationLabel}. Public records indicate an active local presence without a standalone official website.`,
    industryArchetype: archetype,
    targetAudience: meta.audience,
    geographicalMarket: locationLabel,
    inferredServices: baseServices,
    brandIdentityDirection: meta.brand,
    competitorContext: meta.competitors,
    websiteImpactPoints: meta.impact,
    recommendedFeatures: meta.features,
    recommendedSitemap: sitemap,
    verifiedFactsUsed,
    explicitPlaceholders: meta.placeholders,
    generatedBy: 'sactanx-research-synthesizer',
    researchedAt: new Date().toISOString(),
  };
}

/**
 * AI Business Research Engine:
 * Uses Gemini API when GEMINI_API_KEY is available (with strict anti-hallucination constraints),
 * falling back cleanly to the SactanX Industry Research Synthesizer.
 */
export async function runBusinessResearch(lead: Lead): Promise<{ lead: Lead; brief: BusinessResearchBrief }> {
  const fallback = buildFallbackResearchBrief(lead);
  const cfg = getAppConfig();
  let brief = fallback;

  if (cfg.geminiApiKey) {
    try {
      const prompt = `You are a senior digital agency strategist at SactanX researching a real local business that does not have an official website yet.
STRICT RULES:
- Use ONLY the verified business facts below.
- NEVER fabricate reviews, testimonials, awards, certifications, property prices, menu prices, staff credentials, or years in business.
- Whenever information is not provided, explicitly list it in "explicitPlaceholders".
- Return valid JSON matching the exact schema keys requested.

VERIFIED BUSINESS DATA:
${JSON.stringify(
  {
    businessName: lead.businessName,
    ownerName: lead.ownerName,
    industry: lead.industry,
    businessCategory: lead.businessCategory,
    country: lead.country,
    city: lead.city,
    area: lead.area,
    address: lead.address,
    phone: lead.phone,
    description: lead.description,
    servicesOffered: lead.servicesOffered,
  },
  null,
  2
)}

Return JSON with keys:
{
  "businessSummary": string,
  "targetAudience": string[],
  "inferredServices": [{"name": string, "description": string, "isPlaceholder": boolean}],
  "brandIdentityDirection": {"positioning": string, "toneOfVoice": string, "paletteRationale": string, "visualStyle": string},
  "competitorContext": string[],
  "websiteImpactPoints": string[],
  "recommendedFeatures": string[],
  "explicitPlaceholders": string[]
}`;

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cfg.geminiModel
      )}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(18000),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = JSON.parse(rawText) as Partial<BusinessResearchBrief>;
          brief = {
            ...fallback,
            businessSummary: parsed.businessSummary || fallback.businessSummary,
            targetAudience: parsed.targetAudience?.length ? parsed.targetAudience : fallback.targetAudience,
            inferredServices: parsed.inferredServices?.length ? parsed.inferredServices : fallback.inferredServices,
            brandIdentityDirection: parsed.brandIdentityDirection || fallback.brandIdentityDirection,
            competitorContext: parsed.competitorContext?.length ? parsed.competitorContext : fallback.competitorContext,
            websiteImpactPoints: parsed.websiteImpactPoints?.length ? parsed.websiteImpactPoints : fallback.websiteImpactPoints,
            recommendedFeatures: parsed.recommendedFeatures?.length ? parsed.recommendedFeatures : fallback.recommendedFeatures,
            explicitPlaceholders: parsed.explicitPlaceholders?.length ? parsed.explicitPlaceholders : fallback.explicitPlaceholders,
            generatedBy: 'gemini-ai',
            researchedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Keep grounded fallback brief on network/quota errors
    }
  }

  const nextStatus =
    lead.outreachStatus === 'DISCOVERED' || lead.outreachStatus === 'QUALIFIED' ? 'RESEARCHED' : lead.outreachStatus;

  const updated = updateLead(lead.id, {
    researchBrief: brief,
    outreachStatus: nextStatus,
  })!;

  logActivity(
    lead.id,
    'BUSINESS_RESEARCHED',
    `Completed AI business research for ${lead.businessName} (${brief.industryArchetype}, ${brief.recommendedSitemap.length} planned pages via ${brief.generatedBy})`,
    { archetype: brief.industryArchetype, generator: brief.generatedBy }
  );

  return { lead: updated, brief };
}
