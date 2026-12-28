import type { BusinessResearchBrief, PrototypeDesignSystem } from '../types';

export interface IndustryThemeConfig {
  designSystem: PrototypeDesignSystem;
  googleFontsHref: string;
  heroImage: { url: string; alt: string };
  secondaryImage: { url: string; alt: string };
  cardImages: Array<{ url: string; alt: string }>;
  radius: string;
  heroLayout: 'split' | 'editorial' | 'clinical' | 'industrial' | 'classic';
}

function hashSlug(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i += 1) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const REAL_ESTATE_VARIANTS: Array<{
  paletteName: string;
  bgPrimary: string;
  bgSecondary: string;
  inkPrimary: string;
  inkMuted: string;
  accent: string;
  border: string;
  heroImage: { url: string; alt: string };
  secondaryImage: { url: string; alt: string };
}> = [
  {
    paletteName: 'Architectural Alabaster & Bronze',
    bgPrimary: '#FAF8F5',
    bgSecondary: '#F1EDE6',
    inkPrimary: '#1A222B',
    inkMuted: '#56616E',
    accent: '#9E6234',
    border: '#E2DBD0',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
      alt: 'Contemporary architectural residence exterior bathed in daylight',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
      alt: 'Bright minimalist living room interior with natural timber and glass',
    },
  },
  {
    paletteName: 'Heritage Stone & Deep Forest',
    bgPrimary: '#F7F8F6',
    bgSecondary: '#ECEFE9',
    inkPrimary: '#16241F',
    inkMuted: '#4E5D57',
    accent: '#235347',
    border: '#D7DFDA',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80',
      alt: 'Elegant family home exterior with landscaped private garden',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80',
      alt: 'Sunlit modern open-plan residential kitchen and dining lounge',
    },
  },
  {
    paletteName: 'Coastal Limestone & Midnight Navy',
    bgPrimary: '#F8F9FB',
    bgSecondary: '#EDF0F5',
    inkPrimary: '#132033',
    inkMuted: '#516075',
    accent: '#1E4E79',
    border: '#D8E0EA',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=80',
      alt: 'Modern architectural villa overlooking terrace and pool',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
      alt: 'Refined residential interior lounge with natural stone details',
    },
  },
];

const REAL_ESTATE_CARD_IMAGES = [
  {
    url: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=900&q=80',
    alt: 'Contemporary urban residence with landscaped entrance',
  },
  {
    url: 'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=900&q=80',
    alt: 'Modern townhouse facade with clean architectural lines',
  },
  {
    url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80',
    alt: 'Bright city apartment interior with hardwood floors',
  },
  {
    url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
    alt: 'Commercial architectural glass and stone office building',
  },
  {
    url: 'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=900&q=80',
    alt: 'Detached residential investment home with private driveway',
  },
  {
    url: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=80',
    alt: 'Executive commercial office floor with floor-to-ceiling light',
  },
];

const RESTAURANT_VARIANTS = [
  {
    paletteName: 'Warm Linen, Espresso & Saffron',
    bgPrimary: '#FBF7F0',
    bgSecondary: '#F3EADF',
    inkPrimary: '#201713',
    inkMuted: '#63534A',
    accent: '#B45309',
    border: '#E5D8C7',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=80',
      alt: 'Warm inviting restaurant dining room interior with ambient lighting',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80',
      alt: 'Freshly prepared artisan culinary platter straight from the kitchen',
    },
  },
  {
    paletteName: 'Tuscan Terracotta & Deep Olive',
    bgPrimary: '#FAF8F4',
    bgSecondary: '#F0ECE2',
    inkPrimary: '#1F241D',
    inkMuted: '#5C6157',
    accent: '#A14628',
    border: '#E0D9CA',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1400&q=80',
      alt: 'Refined bistro dining room set for evening service',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80',
      alt: 'Fresh seasonal ingredients and chef-plated dishes',
    },
  },
  {
    paletteName: 'Bistro Ivory & Burgundy',
    bgPrimary: '#FCF9F7',
    bgSecondary: '#F4ECE8',
    inkPrimary: '#22181A',
    inkMuted: '#645458',
    accent: '#88293D',
    border: '#E6D9D5',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=1400&q=80',
      alt: 'Intimate hospitality lounge and chef table setting',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1200&q=80',
      alt: 'Carefully plated signature main course on warm ceramic tableware',
    },
  },
];

const DENTAL_VARIANTS = [
  {
    paletteName: 'Clinical Porcelain & Ocean Teal',
    bgPrimary: '#F5F9FA',
    bgSecondary: '#E9F2F4',
    inkPrimary: '#102A33',
    inkMuted: '#4C6872',
    accent: '#0E5A6A',
    border: '#D3E3E7',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=1400&q=80',
      alt: 'Clean modern dental clinic consultation room with bright natural lighting',
    },
  },
  {
    paletteName: 'Nordic White & Clinical Sage',
    bgPrimary: '#F6FAF8',
    bgSecondary: '#EAF3EE',
    inkPrimary: '#142B24',
    inkMuted: '#4E6960',
    accent: '#1E6B52',
    border: '#D3E4DC',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1606811841689-23dfddce3e95?auto=format&fit=crop&w=1400&q=80',
      alt: 'Bright contemporary dental suite equipped for calm patient care',
    },
  },
  {
    paletteName: 'Soft Ivory & Cerulean Care',
    bgPrimary: '#F7F9FC',
    bgSecondary: '#ECF1F8',
    inkPrimary: '#13243B',
    inkMuted: '#4F627A',
    accent: '#1D5B94',
    border: '#D5DFEC',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=1400&q=80',
      alt: 'Modern clinical practice interior designed for patient comfort',
    },
  },
];

const LEGAL_VARIANTS = [
  {
    paletteName: 'Oxford Navy, Ivory & Antique Gold',
    bgPrimary: '#FAF9F6',
    bgSecondary: '#EFECE5',
    inkPrimary: '#14213D',
    inkMuted: '#4A5568',
    accent: '#8C6D3F',
    border: '#DDD6C7',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80',
      alt: 'Modern corporate advisory and legal conference suite',
    },
  },
  {
    paletteName: 'Charcoal Slate & Deep Emerald',
    bgPrimary: '#F7F9F8',
    bgSecondary: '#ECEFED',
    inkPrimary: '#172320',
    inkMuted: '#4E5E59',
    accent: '#1F5C4B',
    border: '#D6DFDC',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=80',
      alt: 'Executive partner office and client consultation boardroom',
    },
  },
];

const GENERAL_VARIANTS = [
  {
    paletteName: 'Crisp Paper & Slate Cobalt',
    bgPrimary: '#F8F9FB',
    bgSecondary: '#EDF0F5',
    inkPrimary: '#1A202C',
    inkMuted: '#536073',
    accent: '#235390',
    border: '#D8DFE9',
  },
  {
    paletteName: 'Warm Chalk & Deep Teal',
    bgPrimary: '#F7FAF9',
    bgSecondary: '#EBF2F0',
    inkPrimary: '#162826',
    inkMuted: '#4D6360',
    accent: '#0F6466',
    border: '#D3E1DE',
  },
  {
    paletteName: 'Modern Stone & Terracotta Amber',
    bgPrimary: '#FAF9F7',
    bgSecondary: '#F1EEE9',
    inkPrimary: '#1E2126',
    inkMuted: '#575E68',
    accent: '#B45309',
    border: '#DFDBD3',
  },
];

export const INDUSTRY_THEMES: Record<BusinessResearchBrief['industryArchetype'], IndustryThemeConfig> = {
  real_estate: {
    designSystem: {
      archetype: 'real_estate',
      paletteName: REAL_ESTATE_VARIANTS[0].paletteName,
      bgPrimary: REAL_ESTATE_VARIANTS[0].bgPrimary,
      bgSecondary: REAL_ESTATE_VARIANTS[0].bgSecondary,
      surface: '#FFFFFF',
      inkPrimary: REAL_ESTATE_VARIANTS[0].inkPrimary,
      inkMuted: REAL_ESTATE_VARIANTS[0].inkMuted,
      accent: REAL_ESTATE_VARIANTS[0].accent,
      accentContrast: '#FFFFFF',
      border: REAL_ESTATE_VARIANTS[0].border,
      displayFont: "'Playfair Display', Georgia, serif",
      bodyFont: "'DM Sans', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700&display=swap',
    heroImage: REAL_ESTATE_VARIANTS[0].heroImage,
    secondaryImage: REAL_ESTATE_VARIANTS[0].secondaryImage,
    cardImages: REAL_ESTATE_CARD_IMAGES,
    radius: '4px',
    heroLayout: 'editorial',
  },

  restaurant: {
    designSystem: {
      archetype: 'restaurant',
      paletteName: RESTAURANT_VARIANTS[0].paletteName,
      bgPrimary: RESTAURANT_VARIANTS[0].bgPrimary,
      bgSecondary: RESTAURANT_VARIANTS[0].bgSecondary,
      surface: '#FFFFFF',
      inkPrimary: RESTAURANT_VARIANTS[0].inkPrimary,
      inkMuted: RESTAURANT_VARIANTS[0].inkMuted,
      accent: RESTAURANT_VARIANTS[0].accent,
      accentContrast: '#FFFFFF',
      border: RESTAURANT_VARIANTS[0].border,
      displayFont: "'Fraunces', Georgia, serif",
      bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
    heroImage: RESTAURANT_VARIANTS[0].heroImage,
    secondaryImage: RESTAURANT_VARIANTS[0].secondaryImage,
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80',
        alt: 'Flame-grilled signature kitchen dish served hot',
      },
      {
        url: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80',
        alt: 'Aromatic freshly prepared house specialty',
      },
      {
        url: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=80',
        alt: 'Refined evening table presentation and seasonal course',
      },
    ],
    radius: '10px',
    heroLayout: 'split',
  },

  dental: {
    designSystem: {
      archetype: 'dental',
      paletteName: DENTAL_VARIANTS[0].paletteName,
      bgPrimary: DENTAL_VARIANTS[0].bgPrimary,
      bgSecondary: DENTAL_VARIANTS[0].bgSecondary,
      surface: '#FFFFFF',
      inkPrimary: DENTAL_VARIANTS[0].inkPrimary,
      inkMuted: DENTAL_VARIANTS[0].inkMuted,
      accent: DENTAL_VARIANTS[0].accent,
      accentContrast: '#FFFFFF',
      border: DENTAL_VARIANTS[0].border,
      displayFont: "'Outfit', system-ui, sans-serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700&display=swap',
    heroImage: DENTAL_VARIANTS[0].heroImage,
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=1200&q=80',
      alt: 'Modern dental care equipment and clinical hygiene standards',
    },
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1606811841689-23dfddce3e95?auto=format&fit=crop&w=900&q=80',
        alt: 'Preventative dental checkup and oral health assessment',
      },
      {
        url: 'https://images.unsplash.com/photo-1598256989800-fe5f95da9787?auto=format&fit=crop&w=900&q=80',
        alt: 'Orthodontic and smile alignment consultation suite',
      },
      {
        url: 'https://images.unsplash.com/photo-1609840114035-3c981b782dfe?auto=format&fit=crop&w=900&q=80',
        alt: 'Modern dental treatment studio environment',
      },
    ],
    radius: '12px',
    heroLayout: 'clinical',
  },

  automotive: {
    designSystem: {
      archetype: 'automotive',
      paletteName: 'Precision Graphite & Signal Amber',
      bgPrimary: '#F4F5F7',
      bgSecondary: '#E7EAEE',
      surface: '#FFFFFF',
      inkPrimary: '#161A20',
      inkMuted: '#525B68',
      accent: '#C96A00',
      accentContrast: '#FFFFFF',
      border: '#D5DBE3',
      displayFont: "'Space Grotesk', system-ui, sans-serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1487754180451-c456f719a1fc?auto=format&fit=crop&w=1400&q=80',
      alt: 'Clean automotive diagnostics and mechanical service bay',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=1200&q=80',
      alt: 'Precision vehicle engine maintenance and diagnostic inspection',
    },
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1530046339160-ce3e530c7d2f?auto=format&fit=crop&w=900&q=80',
        alt: 'Computerized automotive diagnostic inspection',
      },
      {
        url: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=900&q=80',
        alt: 'Mechanical engine and periodic maintenance bay',
      },
      {
        url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=80',
        alt: 'Vehicle brake, suspension, and performance care',
      },
    ],
    radius: '6px',
    heroLayout: 'industrial',
  },

  legal_advisory: {
    designSystem: {
      archetype: 'legal_advisory',
      paletteName: LEGAL_VARIANTS[0].paletteName,
      bgPrimary: LEGAL_VARIANTS[0].bgPrimary,
      bgSecondary: LEGAL_VARIANTS[0].bgSecondary,
      surface: '#FFFFFF',
      inkPrimary: LEGAL_VARIANTS[0].inkPrimary,
      inkMuted: LEGAL_VARIANTS[0].inkMuted,
      accent: LEGAL_VARIANTS[0].accent,
      accentContrast: '#FFFFFF',
      border: LEGAL_VARIANTS[0].border,
      displayFont: "'Libre Baskerville', Georgia, serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Libre+Baskerville:wght@400;700&display=swap',
    heroImage: LEGAL_VARIANTS[0].heroImage,
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=1200&q=80',
      alt: 'Corporate tax and legal documentation review workspace',
    },
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=900&q=80',
        alt: 'Corporate tax filing and financial compliance review',
      },
      {
        url: 'https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=900&q=80',
        alt: 'Client advisory briefing and strategic consultation',
      },
      {
        url: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=80',
        alt: 'Executive corporate legal structuring',
      },
    ],
    radius: '4px',
    heroLayout: 'classic',
  },

  wellness_fitness: {
    designSystem: {
      archetype: 'wellness_fitness',
      paletteName: 'Warm Stone & Botanical Pine',
      bgPrimary: '#F8F8F5',
      bgSecondary: '#ECECE6',
      surface: '#FFFFFF',
      inkPrimary: '#1D2D28',
      inkMuted: '#576862',
      accent: '#2B6E57',
      accentContrast: '#FFFFFF',
      border: '#D9DDD8',
      displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1400&q=80',
      alt: 'Calm modern wellness and personal care studio environment',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1200&q=80',
      alt: 'Bright wellness studio space with calm natural finishes',
    },
    cardImages: [
      { url: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80', alt: 'Modern grooming and personal care studio' },
      { url: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=80', alt: 'Guided restorative care and wellness program' },
      { url: 'https://images.unsplash.com/photo-1519823551278-64ac92734fb1?auto=format&fit=crop&w=900&q=80', alt: 'Relaxing consultation and treatment environment' },
    ],
    radius: '12px',
    heroLayout: 'split',
  },

  general_service: {
    designSystem: {
      archetype: 'general_service',
      paletteName: GENERAL_VARIANTS[0].paletteName,
      bgPrimary: GENERAL_VARIANTS[0].bgPrimary,
      bgSecondary: GENERAL_VARIANTS[0].bgSecondary,
      surface: '#FFFFFF',
      inkPrimary: GENERAL_VARIANTS[0].inkPrimary,
      inkMuted: GENERAL_VARIANTS[0].inkMuted,
      accent: GENERAL_VARIANTS[0].accent,
      accentContrast: '#FFFFFF',
      border: GENERAL_VARIANTS[0].border,
      displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=80',
      alt: 'Modern professional local service workspace',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
      alt: 'Dedicated local specialist team reviewing client projects',
    },
    cardImages: [
      { url: 'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=900&q=80', alt: 'Client consultation and tailored service planning' },
      { url: 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=900&q=80', alt: 'On-site specialist service craftsmanship' },
      { url: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=900&q=80', alt: 'Structured project delivery and client support' },
    ],
    radius: '8px',
    heroLayout: 'split',
  },
};

/**
 * Returns a deterministic visual variant for a specific business slug so neighboring
 * businesses in the same industry get unique bespoke palettes and hero imagery.
 */
export function getIndustryThemeVariant(
  archetype: BusinessResearchBrief['industryArchetype'],
  slug: string
): IndustryThemeConfig {
  const base = INDUSTRY_THEMES[archetype] || INDUSTRY_THEMES.general_service;
  const idx = hashSlug(slug);

  if (archetype === 'real_estate') {
    const v = REAL_ESTATE_VARIANTS[idx % REAL_ESTATE_VARIANTS.length];
    return {
      ...base,
      designSystem: {
        ...base.designSystem,
        paletteName: v.paletteName,
        bgPrimary: v.bgPrimary,
        bgSecondary: v.bgSecondary,
        inkPrimary: v.inkPrimary,
        inkMuted: v.inkMuted,
        accent: v.accent,
        border: v.border,
      },
      heroImage: v.heroImage,
      secondaryImage: v.secondaryImage,
    };
  }

  if (archetype === 'restaurant') {
    const v = RESTAURANT_VARIANTS[idx % RESTAURANT_VARIANTS.length];
    return {
      ...base,
      designSystem: {
        ...base.designSystem,
        paletteName: v.paletteName,
        bgPrimary: v.bgPrimary,
        bgSecondary: v.bgSecondary,
        inkPrimary: v.inkPrimary,
        inkMuted: v.inkMuted,
        accent: v.accent,
        border: v.border,
      },
      heroImage: v.heroImage,
      secondaryImage: v.secondaryImage,
    };
  }

  if (archetype === 'dental') {
    const v = DENTAL_VARIANTS[idx % DENTAL_VARIANTS.length];
    return {
      ...base,
      designSystem: {
        ...base.designSystem,
        paletteName: v.paletteName,
        bgPrimary: v.bgPrimary,
        bgSecondary: v.bgSecondary,
        inkPrimary: v.inkPrimary,
        inkMuted: v.inkMuted,
        accent: v.accent,
        border: v.border,
      },
      heroImage: v.heroImage,
    };
  }

  if (archetype === 'legal_advisory') {
    const v = LEGAL_VARIANTS[idx % LEGAL_VARIANTS.length];
    return {
      ...base,
      designSystem: {
        ...base.designSystem,
        paletteName: v.paletteName,
        bgPrimary: v.bgPrimary,
        bgSecondary: v.bgSecondary,
        inkPrimary: v.inkPrimary,
        inkMuted: v.inkMuted,
        accent: v.accent,
        border: v.border,
      },
      heroImage: v.heroImage,
    };
  }

  if (archetype === 'general_service') {
    const v = GENERAL_VARIANTS[idx % GENERAL_VARIANTS.length];
    return {
      ...base,
      designSystem: {
        ...base.designSystem,
        paletteName: v.paletteName,
        bgPrimary: v.bgPrimary,
        bgSecondary: v.bgSecondary,
        inkPrimary: v.inkPrimary,
        inkMuted: v.inkMuted,
        accent: v.accent,
        border: v.border,
      },
    };
  }

  return base;
}
