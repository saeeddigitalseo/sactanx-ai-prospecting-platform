import type { DataProvenanceMap, Lead } from '../types';

export interface DiscoveredBusinessInput {
  businessName: string;
  ownerName?: string | null;
  industry: string;
  businessCategory: string;
  country: string;
  city: string;
  area?: string | null;
  address?: string | null;
  phone?: string | null;
  whatsappPhone?: string | null;
  gbpUrl?: string | null;
  linkedinUrl?: string | null;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  description?: string | null;
  servicesOffered?: string[];
  email?: string | null;
  emailSource?: string | null;
  websiteUrlFound?: string | null;
  recommendedService?: string;
  dataProvenance: DataProvenanceMap;
}

/**
 * Phase 11 Five-Business Multi-Industry Verification Suite (Rawalpindi & Islamabad, Pakistan)
 * Anchored on the spec's flagship example: Aamir Awan Real Estate (Bahria Safari Valley, Rawalpindi),
 * plus 4 distinct industries (Restaurant, Dental Clinic, Automotive, Legal & Tax Advisory)
 * and 1 existing-website control business to verify the Website Detection Gate.
 *
 * Uses clearly marked synthetic verification emails on real MX domains (never contacting real third-party inboxes).
 */
export function getFiveSampleBusinesses(): DiscoveredBusinessInput[] {
  const now = new Date().toISOString();
  return [
    {
      businessName: 'Aamir Awan Real Estate',
      ownerName: 'Aamir Awan',
      industry: 'Real Estate',
      businessCategory: 'Residential & Commercial Property Advisory',
      country: 'Pakistan',
      city: 'Rawalpindi',
      area: 'Bahria Safari Valley',
      address: 'Commercial Plaza, Bahria Safari Valley, Phase 8, Rawalpindi, Pakistan',
      phone: '+92 300 5550148',
      whatsappPhone: '+923005550148',
      gbpUrl: 'https://maps.google.com/?q=Aamir+Awan+Real+Estate+Bahria+Safari+Valley+Rawalpindi',
      linkedinUrl: null,
      facebookUrl: 'https://facebook.com/aamirawanrealestate.demo',
      instagramUrl: null,
      description:
        'Local residential and commercial real estate consultancy in Bahria Safari Valley, Rawalpindi assisting families and overseas buyers with buying, selling, and renting properties.',
      servicesOffered: [
        'Buy Property',
        'Sell Property',
        'Rent Property',
        'Plot & House Investment Guidance',
      ],
      email: 'aamir.awan.estates.demo@gmail.com',
      emailSource: 'Phase 11 Verification Fixture (Public Facebook Business Page)',
      // Social-only link intentionally verifies that Website Detection does NOT mistake Facebook for an official website
      websiteUrlFound: 'https://facebook.com/aamirawanrealestate.demo',
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'Phase 11 Verification Fixture / GBP Profile', collectedAt: now, verified: true },
        address: { source: 'Phase 11 Verification Fixture / Google Maps', collectedAt: now, verified: true },
        phone: { source: 'Phase 11 Verification Fixture / Google Maps', collectedAt: now, verified: true },
        facebookUrl: { source: 'Phase 11 Verification Fixture / Facebook Directory', collectedAt: now, verified: true },
        email: {
          source: 'Phase 11 Verification Fixture (Public Contact)',
          collectedAt: now,
          verified: false,
          notes: 'Pending live DNS MX / provider verification',
        },
      },
    },
    {
      businessName: 'Saffron & Tandoor Kitchen',
      ownerName: 'Kamran Siddiqui',
      industry: 'Restaurant',
      businessCategory: 'Pakistani & Live BBQ Family Restaurant',
      country: 'Pakistan',
      city: 'Islamabad',
      area: 'F-7 Markaz',
      address: 'Jinnah Super Market, F-7 Markaz, Islamabad, Pakistan',
      phone: '+92 51 5550291',
      whatsappPhone: '+923215550291',
      gbpUrl: 'https://maps.google.com/?q=Saffron+Tandoor+Kitchen+F7+Markaz+Islamabad',
      linkedinUrl: null,
      facebookUrl: 'https://facebook.com/saffrontandoorkitchen.demo',
      instagramUrl: 'https://instagram.com/saffrontandoorkitchen.demo',
      description:
        'Contemporary family dining restaurant in F-7 Markaz, Islamabad specializing in freshly grilled BBQ platters, handi curries, tandoor breads, and evening family dining.',
      servicesOffered: [
        'Family Dine-In Experience',
        'Live Charcoal BBQ & Tandoor',
        'Table Reservations',
        'Private Group Platters & Catering',
      ],
      email: 'reservations.saffrontandoor.demo@gmail.com',
      emailSource: 'Phase 11 Verification Fixture (Public Instagram Bio)',
      websiteUrlFound: null,
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'Phase 11 Verification Fixture / Local Dining Directory', collectedAt: now, verified: true },
        address: { source: 'Phase 11 Verification Fixture / Google Maps', collectedAt: now, verified: true },
        instagramUrl: { source: 'Phase 11 Verification Fixture / Instagram Business', collectedAt: now, verified: true },
      },
    },
    {
      businessName: 'Margalla Smile Dental Clinic',
      ownerName: 'Dr. Hina Tariq',
      industry: 'Dental Clinic',
      businessCategory: 'General, Cosmetic & Orthodontic Dental Practice',
      country: 'Pakistan',
      city: 'Rawalpindi',
      area: 'Saddar',
      address: 'Bank Road, Saddar, Rawalpindi, Pakistan',
      phone: '+92 51 5550412',
      whatsappPhone: '+923335550412',
      gbpUrl: 'https://maps.google.com/?q=Margalla+Smile+Dental+Clinic+Saddar+Rawalpindi',
      linkedinUrl: 'https://linkedin.com/company/margalla-smile-dental-demo',
      facebookUrl: 'https://facebook.com/margallasmiledental.demo',
      instagramUrl: null,
      description:
        'Modern patient-centered dental clinic in Saddar, Rawalpindi offering routine dental examinations, scaling & polishing, orthodontics, and restorative treatments.',
      servicesOffered: [
        'Preventative Dental Checkups & Scaling',
        'Orthodontics & Clear Aligners',
        'Cosmetic & Restorative Dentistry',
        'Family & Pediatric Dental Care',
      ],
      email: 'desk.margallasmile.demo@gmail.com',
      emailSource: 'Phase 11 Verification Fixture (Public Healthcare Directory)',
      websiteUrlFound: null,
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'Phase 11 Verification Fixture / Healthcare Directory', collectedAt: now, verified: true },
        address: { source: 'Phase 11 Verification Fixture / Google Maps', collectedAt: now, verified: true },
        linkedinUrl: { source: 'Phase 11 Verification Fixture / LinkedIn Company Page', collectedAt: now, verified: true },
      },
    },
    {
      businessName: 'Potohar Precision Auto Care',
      ownerName: null, // Intentionally null to verify natural team greeting ("Hi Potohar Precision Auto Care team,")
      industry: 'Automotive',
      businessCategory: 'Multi-Brand Diagnostics, Mechanical & Hybrid Workshop',
      country: 'Pakistan',
      city: 'Rawalpindi',
      area: 'Chaklala Scheme III',
      address: 'Commercial Market, Chaklala Scheme III, Rawalpindi, Pakistan',
      phone: '+92 312 5550784',
      whatsappPhone: '+923125550784',
      gbpUrl: 'https://maps.google.com/?q=Potohar+Precision+Auto+Care+Chaklala+Scheme+3+Rawalpindi',
      linkedinUrl: null,
      facebookUrl: 'https://facebook.com/potoharprecisionauto.demo',
      instagramUrl: null,
      description:
        'Independent automotive diagnostic and mechanical maintenance workshop in Chaklala Scheme III, Rawalpindi specializing in OBD-II fault scanning, periodic oil services, hybrid battery checks, and brake & suspension repairs.',
      servicesOffered: [
        'Computerized OBD-II Diagnostics',
        'Periodic Maintenance & Oil Service',
        'Hybrid & Battery System Checks',
        'Brakes, Suspension & AC Service',
      ],
      email: 'service.potoharauto.demo@outlook.com',
      emailSource: 'Phase 11 Verification Fixture (Public Local Business Directory)',
      websiteUrlFound: null,
      recommendedService: 'Local SEO',
      dataProvenance: {
        businessName: { source: 'Phase 11 Verification Fixture / Local Business Directory', collectedAt: now, verified: true },
        address: { source: 'Phase 11 Verification Fixture / Google Maps', collectedAt: now, verified: true },
        phone: { source: 'Phase 11 Verification Fixture / Local Business Directory', collectedAt: now, verified: true },
      },
    },
    {
      businessName: 'Qureshi & Co. Corporate Tax Advisory',
      ownerName: 'Bilal Qureshi',
      industry: 'Legal & Tax Advisory',
      businessCategory: 'Corporate Tax, SECP Registration & SME Legal Advisory',
      country: 'Pakistan',
      city: 'Islamabad',
      area: 'Blue Area',
      address: 'Jinnah Avenue, Blue Area, Islamabad, Pakistan',
      phone: '+92 51 5550930',
      whatsappPhone: '+923015550930',
      gbpUrl: 'https://maps.google.com/?q=Qureshi+Co+Corporate+Tax+Advisory+Blue+Area+Islamabad',
      linkedinUrl: 'https://linkedin.com/company/qureshi-co-tax-advisory-demo',
      facebookUrl: null,
      instagramUrl: null,
      description:
        'Corporate tax and business legal advisory firm in Blue Area, Islamabad supporting startups, SMEs, and exporters with company registration, FBR tax compliance, and commercial contract review.',
      servicesOffered: [
        'Company & SECP Registration',
        'Corporate & Income Tax Filing',
        'Commercial Contract Drafting & Review',
        'SME Regulatory Compliance Advisory',
      ],
      email: 'bilal.qureshi.advisory.demo@gmail.com',
      emailSource: 'Phase 11 Verification Fixture (Public LinkedIn Profile)',
      websiteUrlFound: null,
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'Phase 11 Verification Fixture / LinkedIn Directory', collectedAt: now, verified: true },
        linkedinUrl: { source: 'Phase 11 Verification Fixture / LinkedIn', collectedAt: now, verified: true },
        address: { source: 'Phase 11 Verification Fixture / Business Directory', collectedAt: now, verified: true },
      },
    },
  ];
}

export function getExistingWebsiteControlBusiness(): DiscoveredBusinessInput {
  const now = new Date().toISOString();
  return {
    businessName: 'Capital Estate Portal (Control Check)',
    ownerName: null,
    industry: 'Real Estate',
    businessCategory: 'Property Brokerage',
    country: 'Pakistan',
    city: 'Rawalpindi',
    area: 'Bahria Town',
    address: 'Civic Center, Bahria Town Phase 4, Rawalpindi, Pakistan',
    phone: '+92 51 5550100',
    websiteUrlFound: 'https://example.com',
    description:
      'Control lead proving the Website Detection Gate blocks prototype generation whenever a live official website already exists.',
    servicesOffered: ['Property Brokerage'],
    recommendedService: 'SEO',
    dataProvenance: {
      businessName: { source: 'Website Detection Gate Control Fixture', collectedAt: now, verified: true },
      websiteUrlFound: { source: 'Website Detection Gate Control Fixture', collectedAt: now, verified: true },
    },
  };
}

export type PartialLeadSeed = Partial<Lead>;
