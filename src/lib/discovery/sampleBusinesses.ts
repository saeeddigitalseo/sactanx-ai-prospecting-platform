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
 * European Five-Business Multi-Industry Verification Suite (UK, Italy, Germany, Netherlands, Spain)
 * Plus optional existing-website control business to verify the Website Detection Gate.
 * Uses test/verification contact addresses so no real third-party inbox is contacted during automated QA.
 */
export function getFiveSampleBusinesses(): DiscoveredBusinessInput[] {
  const now = new Date().toISOString();
  return [
    {
      businessName: 'Kensington Oak Estates',
      ownerName: 'Oliver Bennett',
      industry: 'Real Estate',
      businessCategory: 'Residential & Commercial Estate Agency',
      country: 'United Kingdom',
      city: 'London',
      area: 'South Kensington',
      address: '42 Old Brompton Road, South Kensington, London SW7 3DY',
      phone: '+44 20 7946 0821',
      whatsappPhone: '+442079460821',
      gbpUrl: 'https://maps.google.com/?q=Kensington+Oak+Estates+South+Kensington+London',
      linkedinUrl: null,
      facebookUrl: 'https://facebook.com/kensingtonoakestates.demo',
      instagramUrl: null,
      description:
        'Independent residential sales, lettings, and property advisory agency serving South Kensington and West London homeowners, landlords, and international buyers.',
      servicesOffered: ['Buy Property', 'Sell Property', 'Lettings & Rentals', 'Property Valuation Advisory'],
      email: 'oliver.bennett.estates@gmail.com',
      emailSource: 'European Verification Fixture (Public Facebook Business Page)',
      websiteUrlFound: 'https://facebook.com/kensingtonoakestates.demo', // Social-only link intentionally tests Website Detection social filter
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'European Verification Fixture / GBP Profile', collectedAt: now, verified: true },
        address: { source: 'European Verification Fixture / Google Maps', collectedAt: now, verified: true },
        phone: { source: 'European Verification Fixture / Google Maps', collectedAt: now, verified: true },
        facebookUrl: { source: 'European Verification Fixture / Facebook Directory', collectedAt: now, verified: true },
        email: { source: 'European Verification Fixture (Public Contact)', collectedAt: now, verified: false, notes: 'Pending MX/provider verification' },
      },
    },
    {
      businessName: 'Trattoria Bella Riva',
      ownerName: 'Marco Conti',
      industry: 'Restaurant',
      businessCategory: 'Contemporary Italian Kitchen & Wine Bar',
      country: 'Italy',
      city: 'Milan',
      area: 'Navigli',
      address: 'Ripa di Porta Ticinese 58, 20143 Milano MI, Italy',
      phone: '+39 02 8945 0112',
      whatsappPhone: '+390289450112',
      gbpUrl: 'https://maps.google.com/?q=Trattoria+Bella+Riva+Navigli+Milan',
      linkedinUrl: null,
      facebookUrl: 'https://facebook.com/trattoriabellariva.demo',
      instagramUrl: 'https://instagram.com/trattoriabellariva.demo',
      description:
        'Canal-side neighborhood trattoria in Milan Navigli serving handmade seasonal pasta, regional Lombardy dishes, and private group dinners.',
      servicesOffered: ['Seasonal Dine-In Menu', 'Table Reservations', 'Private Group Dining', 'Curated Wine Pairings'],
      email: 'bookings.bellariva.milano@gmail.com',
      emailSource: 'European Verification Fixture (Public Instagram Bio)',
      websiteUrlFound: null,
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'European Verification Fixture / Local Dining Directory', collectedAt: now, verified: true },
        address: { source: 'European Verification Fixture / Google Maps', collectedAt: now, verified: true },
        instagramUrl: { source: 'European Verification Fixture / Instagram Business', collectedAt: now, verified: true },
      },
    },
    {
      businessName: 'Zahnstudio Mitte Dental',
      ownerName: 'Dr. Clara Weber',
      industry: 'Dental Clinic',
      businessCategory: 'Preventative & Aesthetic Dental Practice',
      country: 'Germany',
      city: 'Berlin',
      area: 'Mitte',
      address: 'Torstrasse 114, 10119 Berlin, Germany',
      phone: '+49 30 5557 0240',
      whatsappPhone: '+493055570240',
      gbpUrl: 'https://maps.google.com/?q=Zahnstudio+Mitte+Dental+Berlin',
      linkedinUrl: 'https://linkedin.com/company/zahnstudio-mitte-dental-demo',
      facebookUrl: 'https://facebook.com/zahnstudiomittedental.demo',
      instagramUrl: null,
      description:
        'Modern patient-centered dental studio in Berlin-Mitte providing preventative prophylaxis, clear aligner orthodontics, and restorative care for local and expat patients.',
      servicesOffered: ['Preventative Checkups & Prophylaxis', 'Clear Aligners & Orthodontics', 'Aesthetic Dentistry', 'Restorative Care'],
      email: 'praxis.zahnstudiomitte@gmail.com',
      emailSource: 'European Verification Fixture (Public Healthcare Directory)',
      websiteUrlFound: null,
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'European Verification Fixture / Healthcare Directory', collectedAt: now, verified: true },
        address: { source: 'European Verification Fixture / Google Maps', collectedAt: now, verified: true },
        linkedinUrl: { source: 'European Verification Fixture / LinkedIn Company Page', collectedAt: now, verified: true },
      },
    },
    {
      businessName: 'Van Dijk Precision Motors',
      ownerName: null, // Intentionally null to verify natural business greeting ("Hi Van Dijk Precision Motors team,")
      industry: 'Automotive',
      businessCategory: 'Independent European & EV Auto Workshop',
      country: 'Netherlands',
      city: 'Amsterdam',
      area: 'Oud-West',
      address: 'Overtoom 312, 1054 JC Amsterdam, Netherlands',
      phone: '+31 20 794 0385',
      whatsappPhone: '+31207940385',
      gbpUrl: 'https://maps.google.com/?q=Van+Dijk+Precision+Motors+Amsterdam',
      linkedinUrl: null,
      facebookUrl: 'https://facebook.com/vandijkprecisionmotors.demo',
      instagramUrl: null,
      description:
        'Independent multi-brand automotive diagnostics, APK safety inspections, hybrid/EV battery checks, and brake & suspension service workshop in Amsterdam.',
      servicesOffered: ['Computerized OBD Diagnostics', 'Annual Safety & APK Inspection', 'Hybrid & EV Service', 'Brake & Suspension Maintenance'],
      email: 'service.vandijkmotors@outlook.com',
      emailSource: 'European Verification Fixture (Public Business Directory)',
      websiteUrlFound: null,
      recommendedService: 'Local SEO',
      dataProvenance: {
        businessName: { source: 'European Verification Fixture / Local Business Directory', collectedAt: now, verified: true },
        address: { source: 'European Verification Fixture / Google Maps', collectedAt: now, verified: true },
        phone: { source: 'European Verification Fixture / Local Business Directory', collectedAt: now, verified: true },
      },
    },
    {
      businessName: 'Moreno & Asociados Tax Advisory',
      ownerName: 'Javier Moreno',
      industry: 'Legal & Tax Advisory',
      businessCategory: 'Corporate Tax & SME Legal Consultancy',
      country: 'Spain',
      city: 'Madrid',
      area: 'Salamanca',
      address: 'Calle de Velazquez 64, 28001 Madrid, Spain',
      phone: '+34 91 060 0419',
      whatsappPhone: '+34910600419',
      gbpUrl: 'https://maps.google.com/?q=Moreno+Asociados+Tax+Advisory+Madrid',
      linkedinUrl: 'https://linkedin.com/company/moreno-asociados-tax-demo',
      facebookUrl: null,
      instagramUrl: null,
      description:
        'Boutique advisory firm in Madrid Salamanca supporting European founders and SMEs with company incorporation, cross-border VAT & corporate tax filing, and commercial contracts.',
      servicesOffered: ['Company Incorporation', 'EU VAT & Corporate Tax Filing', 'Commercial Contract Review', 'SME Compliance Advisory'],
      email: 'javier.moreno.advisory@gmail.com',
      emailSource: 'European Verification Fixture (Public LinkedIn Profile)',
      websiteUrlFound: null,
      recommendedService: 'Website Design & Development',
      dataProvenance: {
        businessName: { source: 'European Verification Fixture / LinkedIn Directory', collectedAt: now, verified: true },
        linkedinUrl: { source: 'European Verification Fixture / LinkedIn', collectedAt: now, verified: true },
        address: { source: 'European Verification Fixture / Business Directory', collectedAt: now, verified: true },
      },
    },
  ];
}

export function getExistingWebsiteControlBusiness(): DiscoveredBusinessInput {
  const now = new Date().toISOString();
  return {
    businessName: 'EuroHome Portal Ltd (Control Check)',
    ownerName: null,
    industry: 'Real Estate',
    businessCategory: 'Property Brokerage',
    country: 'United Kingdom',
    city: 'London',
    area: 'Westminster',
    address: '10 Victoria Street, Westminster, London SW1H 0NB',
    phone: '+44 20 7946 0100',
    websiteUrlFound: 'https://example.com',
    description: 'Control lead proving Website Detection Gate prevents prototype generation when a live official website already exists.',
    servicesOffered: ['Property Advisory'],
    recommendedService: 'SEO',
    dataProvenance: {
      businessName: { source: 'Website Detection Gate Control Fixture', collectedAt: now, verified: true },
      websiteUrlFound: { source: 'Website Detection Gate Control Fixture', collectedAt: now, verified: true },
    },
  };
}

export type PartialLeadSeed = Partial<Lead>;
