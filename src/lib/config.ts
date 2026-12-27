import type { IntegrationStatus } from './types';

export function getAppConfig() {
  return {
    appBaseUrl: (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
    publicPreviewBaseUrl: (process.env.PUBLIC_PREVIEW_BASE_URL || '').replace(/\/$/, ''),
    senderName: process.env.SACTANX_SENDER_NAME || 'SactanX Digital Team',
    senderEmail: process.env.SACTANX_SENDER_EMAIL || 'info@sactanx.com',
    agencyWebsite: process.env.SACTANX_AGENCY_WEBSITE || 'https://sactanx.com',
    unsubscribeSecret: process.env.SACTANX_UNSUBSCRIBE_SECRET || 'sactanx-local-unsub-secret',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY || '',
    yelpApiKey: process.env.YELP_API_KEY || '',
    bingSearchApiKey: process.env.BING_SEARCH_API_KEY || '',
    serperApiKey: process.env.SERPER_API_KEY || '',
    googleCseApiKey: process.env.GOOGLE_CSE_API_KEY || '',
    googleCseCx: process.env.GOOGLE_CSE_CX || '',
    hunterApiKey: process.env.HUNTER_API_KEY || '',
    apolloApiKey: process.env.APOLLO_API_KEY || '',
    zerobounceApiKey: process.env.ZEROBOUNCE_API_KEY || '',
    neverbounceApiKey: process.env.NEVERBOUNCE_API_KEY || '',
    bouncerApiKey: process.env.BOUNCER_API_KEY || '',
    netlifyAuthToken: process.env.NETLIFY_AUTH_TOKEN || '',
    netlifyAccountSlug: process.env.NETLIFY_ACCOUNT_SLUG || '',
    vercelToken: process.env.VERCEL_TOKEN || '',
    vercelTeamId: process.env.VERCEL_TEAM_ID || '',
    outreachDeliveryMode: (process.env.OUTREACH_DELIVERY_MODE || 'safe_preview') as 'live' | 'gmail' | 'safe_preview',
    resendApiKey: process.env.RESEND_API_KEY || '',
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number(process.env.SMTP_PORT || '587'),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom: process.env.SMTP_FROM || process.env.SACTANX_SENDER_EMAIL || 'hello@sactanx.com',
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}

export function getIntegrationsStatus(): IntegrationStatus[] {
  const cfg = getAppConfig();
  return [
    {
      id: 'gemini',
      name: 'Google Gemini AI',
      category: 'AI',
      envVars: ['GEMINI_API_KEY'],
      configured: Boolean(cfg.geminiApiKey),
      mode: cfg.geminiApiKey ? 'live' : 'fallback_active',
      description: cfg.geminiApiKey
        ? `Connected (${cfg.geminiModel}) for live business research, custom website content, and cold email drafting.`
        : 'Not configured — using grounded SactanX Industry Research & Prototype Synthesizer fallback. Add GEMINI_API_KEY for live LLM generation.',
    },
    {
      id: 'google-places',
      name: 'Google Places API (New)',
      category: 'Discovery',
      envVars: ['GOOGLE_PLACES_API_KEY'],
      configured: Boolean(cfg.googlePlacesApiKey),
      mode: cfg.googlePlacesApiKey ? 'live' : 'not_configured',
      description: 'Official Google Maps / Google Business Profile lead discovery with phone, address, and website field inspection.',
    },
    {
      id: 'openstreetmap',
      name: 'OpenStreetMap Overpass & Nominatim',
      category: 'Discovery',
      envVars: [],
      configured: true,
      mode: 'live',
      description: 'Active zero-key public business directory connector for real geo-located business discovery across cities worldwide.',
    },
    {
      id: 'yelp',
      name: 'Yelp Fusion API',
      category: 'Discovery',
      envVars: ['YELP_API_KEY'],
      configured: Boolean(cfg.yelpApiKey),
      mode: cfg.yelpApiKey ? 'live' : 'not_configured',
      description: 'Legitimate local business directory discovery for restaurants, clinics, home services, and retail.',
    },
    {
      id: 'serper',
      name: 'Serper / Google Custom Search',
      category: 'Detection',
      envVars: ['SERPER_API_KEY', 'GOOGLE_CSE_API_KEY', 'GOOGLE_CSE_CX'],
      configured: Boolean(cfg.serperApiKey || (cfg.googleCseApiKey && cfg.googleCseCx)),
      mode: cfg.serperApiKey || (cfg.googleCseApiKey && cfg.googleCseCx) ? 'live' : 'fallback_active',
      description: 'Multi-query exact-name and name+location search verification to avoid false-positive "no website" classifications.',
    },
    {
      id: 'hunter-apollo',
      name: 'Hunter.io & Apollo.io',
      category: 'Contacts',
      envVars: ['HUNTER_API_KEY', 'APOLLO_API_KEY'],
      configured: Boolean(cfg.hunterApiKey || cfg.apolloApiKey),
      mode: cfg.hunterApiKey || cfg.apolloApiKey ? 'live' : 'not_configured',
      description: 'Permitted B2B business email discovery. SactanX never guesses or fabricates contact emails.',
    },
    {
      id: 'email-verification',
      name: 'ZeroBounce / NeverBounce / Bouncer + Live DNS MX',
      category: 'Verification',
      envVars: ['ZEROBOUNCE_API_KEY', 'NEVERBOUNCE_API_KEY', 'BOUNCER_API_KEY'],
      configured: Boolean(cfg.zerobounceApiKey || cfg.neverbounceApiKey || cfg.bouncerApiKey),
      mode: cfg.zerobounceApiKey || cfg.neverbounceApiKey || cfg.bouncerApiKey ? 'live' : 'fallback_active',
      description: 'Live RFC syntax, disposable check & real DNS MX record validation runs automatically; add a verification API key for mailbox-level SMTP checks.',
    },
    {
      id: 'staging-deploy',
      name: 'Netlify / Vercel Staging Deploy',
      category: 'Deployment',
      envVars: ['NETLIFY_AUTH_TOKEN', 'VERCEL_TOKEN'],
      configured: Boolean(cfg.netlifyAuthToken || cfg.vercelToken),
      mode: cfg.netlifyAuthToken || cfg.vercelToken ? 'live' : 'fallback_active',
      description: 'Local isolated preview hosting (/preview/[slug]/) is live now; add NETLIFY_AUTH_TOKEN or VERCEL_TOKEN for one-click cloud staging URLs.',
    },
    {
      id: 'outreach-delivery',
      name: 'Resend / SMTP Email Delivery',
      category: 'Outreach',
      envVars: ['RESEND_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
      configured: Boolean(cfg.resendApiKey || (cfg.smtpHost && cfg.smtpUser && cfg.smtpPass)),
      mode: (cfg.resendApiKey || (cfg.smtpHost && cfg.smtpUser)) && cfg.outreachDeliveryMode === 'live' ? 'live' : 'fallback_active',
      description:
        cfg.outreachDeliveryMode === 'live' && (cfg.resendApiKey || cfg.smtpHost)
          ? 'Live sending enabled (still strictly gated by Human Approval & Verified VALID email check).'
          : 'Safe Preview Mode active: approved emails log full RFC MIME payload & schedule follow-ups without accidental external sends until configured.',
    },
    {
      id: 'database',
      name: 'SQLite (Local) / Supabase PostgreSQL',
      category: 'Database',
      envVars: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
      configured: true,
      mode: cfg.supabaseUrl ? 'live' : 'fallback_active',
      description: cfg.supabaseUrl
        ? 'Supabase PostgreSQL configured alongside local SQLite.'
        : 'Embedded Node 22 SQLite (data/sactanx.db) active out-of-the-box; Supabase SQL migration ready in supabase/migrations/001_initial_schema.sql.',
    },
  ];
}
