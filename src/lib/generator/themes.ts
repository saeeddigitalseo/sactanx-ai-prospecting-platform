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

export const INDUSTRY_THEMES: Record<BusinessResearchBrief['industryArchetype'], IndustryThemeConfig> = {
  real_estate: {
    designSystem: {
      archetype: 'real_estate',
      paletteName: 'Architectural Alabaster & Bronze',
      bgPrimary: '#FAF8F5',
      bgSecondary: '#F1EDE6',
      surface: '#FFFFFF',
      inkPrimary: '#1A222B',
      inkMuted: '#56616E',
      accent: '#9E6234',
      accentContrast: '#FFFFFF',
      border: '#E2DBD0',
      displayFont: "'Playfair Display', Georgia, serif",
      bodyFont: "'DM Sans', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
      alt: 'Modern residential architecture exterior representing residential property brokerage services',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
      alt: 'Contemporary bright living room interior with floor-to-ceiling windows',
    },
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=900&q=80',
        alt: 'Sample residential family home exterior placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=80',
        alt: 'Sample modern villa architectural facade placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
        alt: 'Sample commercial property building exterior placeholder',
      },
    ],
    radius: '4px',
    heroLayout: 'editorial',
  },

  restaurant: {
    designSystem: {
      archetype: 'restaurant',
      paletteName: 'Warm Linen, Espresso & Saffron',
      bgPrimary: '#FBF7F0',
      bgSecondary: '#F3EADF',
      surface: '#FFFFFF',
      inkPrimary: '#201713',
      inkMuted: '#63534A',
      accent: '#B45309',
      accentContrast: '#FFFFFF',
      border: '#E5D8C7',
      displayFont: "'Fraunces', Georgia, serif",
      bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=80',
      alt: 'Warm inviting restaurant dining room interior with ambient lighting',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80',
      alt: 'Freshly prepared charcoal-grilled culinary platter',
    },
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80',
        alt: 'Sample signature grill dish placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80',
        alt: 'Sample traditional spiced curry dish placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=80',
        alt: 'Sample family table dining presentation placeholder',
      },
    ],
    radius: '10px',
    heroLayout: 'split',
  },

  dental: {
    designSystem: {
      archetype: 'dental',
      paletteName: 'Clinical Porcelain & Ocean Teal',
      bgPrimary: '#F5F9FA',
      bgSecondary: '#E9F2F4',
      surface: '#FFFFFF',
      inkPrimary: '#102A33',
      inkMuted: '#4C6872',
      accent: '#0E5A6A',
      accentContrast: '#FFFFFF',
      border: '#D3E3E7',
      displayFont: "'Outfit', system-ui, sans-serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=1400&q=80',
      alt: 'Clean modern dental clinic consultation room with bright natural lighting',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=1200&q=80',
      alt: 'Modern dental care equipment and clinical hygiene standards',
    },
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1606811841689-23dfddce3e95?auto=format&fit=crop&w=900&q=80',
        alt: 'Preventative dental checkup illustration image',
      },
      {
        url: 'https://images.unsplash.com/photo-1598256989800-fe5f95da9787?auto=format&fit=crop&w=900&q=80',
        alt: 'Orthodontic and smile alignment consultation placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1609840114035-3c981b782dfe?auto=format&fit=crop&w=900&q=80',
        alt: 'Modern dental treatment studio environment placeholder',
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
        alt: 'Computerized automotive diagnostic inspection placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=900&q=80',
        alt: 'Mechanical engine and periodic maintenance placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=80',
        alt: 'Vehicle brake and suspension care placeholder',
      },
    ],
    radius: '6px',
    heroLayout: 'industrial',
  },

  legal_advisory: {
    designSystem: {
      archetype: 'legal_advisory',
      paletteName: 'Oxford Navy, Ivory & Antique Gold',
      bgPrimary: '#FAF9F6',
      bgSecondary: '#EFECE5',
      surface: '#FFFFFF',
      inkPrimary: '#14213D',
      inkMuted: '#4A5568',
      accent: '#8C6D3F',
      accentContrast: '#FFFFFF',
      border: '#DDD6C7',
      displayFont: "'Libre Baskerville', Georgia, serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Libre+Baskerville:wght@400;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80',
      alt: 'Modern corporate advisory and legal conference suite',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=1200&q=80',
      alt: 'Corporate tax and legal documentation review workspace',
    },
    cardImages: [
      {
        url: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=900&q=80',
        alt: 'Corporate tax filing and financial compliance review placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=900&q=80',
        alt: 'Business advisory consultation meeting placeholder',
      },
      {
        url: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=80',
        alt: 'Executive corporate legal structuring placeholder',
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
      alt: 'Calm modern wellness studio environment',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1200&q=80',
      alt: 'Studio training and personal wellness space',
    },
    cardImages: [
      { url: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=900&q=80', alt: 'Wellness studio space placeholder' },
      { url: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=900&q=80', alt: 'Guided sessions placeholder' },
      { url: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=80', alt: 'Personal care program placeholder' },
    ],
    radius: '12px',
    heroLayout: 'split',
  },

  general_service: {
    designSystem: {
      archetype: 'general_service',
      paletteName: 'Crisp Paper & Slate Cobalt',
      bgPrimary: '#F8F9FB',
      bgSecondary: '#EDF0F5',
      surface: '#FFFFFF',
      inkPrimary: '#1A202C',
      inkMuted: '#536073',
      accent: '#235390',
      accentContrast: '#FFFFFF',
      border: '#D8DFE9',
      displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
      bodyFont: "'Inter', system-ui, sans-serif",
    },
    googleFontsHref:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&display=swap',
    heroImage: {
      url: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=80',
      alt: 'Modern professional service office interior',
    },
    secondaryImage: {
      url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
      alt: 'Team collaboration and client service environment',
    },
    cardImages: [
      { url: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=900&q=80', alt: 'Core service capability placeholder' },
      { url: 'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=900&q=80', alt: 'Client consultation placeholder' },
      { url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=900&q=80', alt: 'Local service support placeholder' },
    ],
    radius: '8px',
    heroLayout: 'split',
  },
};
