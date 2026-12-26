import { getAppConfig } from '../config';
import { createCampaign, insertLead, listLeads, logActivity } from '../db';
import type { Campaign, DataProvenanceMap, Lead } from '../types';
import {
  getExistingWebsiteControlBusiness,
  getFiveSampleBusinesses,
  type DiscoveredBusinessInput,
} from './sampleBusinesses';

export interface DiscoveryRequest {
  campaignName?: string;
  country: string;
  city: string;
  industry: string;
  businessCategory?: string;
  targetLeads: number;
  preferredService: string;
  businessSize?: string;
  sources: Array<'google_places' | 'openstreetmap' | 'yelp' | 'bing_places' | 'sample_suite'>;
  includeControlBusiness?: boolean;
}

export interface DiscoverySourceResult {
  source: string;
  status: 'ok' | 'unconfigured' | 'error';
  foundCount: number;
  message: string;
  items: DiscoveredBusinessInput[];
}

export interface DiscoveryRunResult {
  campaign: Campaign;
  insertedLeads: Lead[];
  duplicatesSkipped: number;
  sourceResults: DiscoverySourceResult[];
}

function normalizeKey(name: string, city: string): string {
  return `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}::${city.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
}

/**
 * Adapter 1: Official Google Places API (New) — places:searchText
 */
async function discoverFromGooglePlaces(req: DiscoveryRequest): Promise<DiscoverySourceResult> {
  const cfg = getAppConfig();
  if (!cfg.googlePlacesApiKey) {
    return {
      source: 'Google Places API (New)',
      status: 'unconfigured',
      foundCount: 0,
      message: 'GOOGLE_PLACES_API_KEY is not configured in .env.local.',
      items: [],
    };
  }

  try {
    const query = `${req.businessCategory || req.industry} in ${req.city}, ${req.country}`;
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': cfg.googlePlacesApiKey,
        'X-Goog-FieldMask':
          'places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.primaryTypeDisplayName,places.editorialSummary',
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: Math.min(20, Math.max(5, req.targetLeads)),
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      return {
        source: 'Google Places API (New)',
        status: 'error',
        foundCount: 0,
        message: `Google Places API responded with HTTP ${res.status}.`,
        items: [],
      };
    }

    const data = (await res.json()) as {
      places?: Array<{
        displayName?: { text?: string };
        formattedAddress?: string;
        nationalPhoneNumber?: string;
        internationalPhoneNumber?: string;
        websiteUri?: string;
        googleMapsUri?: string;
        primaryTypeDisplayName?: { text?: string };
        editorialSummary?: { text?: string };
      }>;
    };

    const now = new Date().toISOString();
    const items: DiscoveredBusinessInput[] = (data.places || [])
      .filter((p) => p.displayName?.text)
      .map((p) => {
        const prov: DataProvenanceMap = {
          businessName: { source: 'Google Places API (New)', collectedAt: now, verified: true },
        };
        if (p.formattedAddress) prov.address = { source: 'Google Places API (New)', collectedAt: now, verified: true };
        if (p.internationalPhoneNumber || p.nationalPhoneNumber) {
          prov.phone = { source: 'Google Places API (New)', collectedAt: now, verified: true };
        }
        if (p.websiteUri) prov.websiteUrlFound = { source: 'Google Places API (New)', collectedAt: now, verified: true };
        if (p.googleMapsUri) prov.gbpUrl = { source: 'Google Places API (New)', collectedAt: now, verified: true };

        return {
          businessName: p.displayName!.text!,
          industry: req.industry,
          businessCategory: p.primaryTypeDisplayName?.text || req.businessCategory || req.industry,
          country: req.country,
          city: req.city,
          address: p.formattedAddress || null,
          phone: p.internationalPhoneNumber || p.nationalPhoneNumber || null,
          whatsappPhone: (p.internationalPhoneNumber || p.nationalPhoneNumber || '').replace(/[^\d+]/g, '') || null,
          gbpUrl: p.googleMapsUri || null,
          websiteUrlFound: p.websiteUri || null,
          description: p.editorialSummary?.text || null,
          recommendedService: req.preferredService,
          dataProvenance: prov,
        };
      });

    return {
      source: 'Google Places API (New)',
      status: 'ok',
      foundCount: items.length,
      message: `Retrieved ${items.length} businesses from Google Places API.`,
      items,
    };
  } catch (err) {
    return {
      source: 'Google Places API (New)',
      status: 'error',
      foundCount: 0,
      message: `Google Places request failed: ${err instanceof Error ? err.message : String(err)}`,
      items: [],
    };
  }
}

/**
 * Adapter 2: Live OpenStreetMap Nominatim + Overpass Public Business Directory (Zero-Key, Permitted Open Data)
 */
function buildOsmTagFilters(industry: string): string[] {
  const lower = industry.toLowerCase();
  if (lower.includes('real estate') || lower.includes('property')) {
    return ['["office"="estate_agent"]', '["office"="property_management"]', '["shop"="estate_agent"]'];
  }
  if (lower.includes('restaurant') || lower.includes('food') || lower.includes('cafe')) {
    return ['["amenity"="restaurant"]', '["amenity"="cafe"]'];
  }
  if (lower.includes('dental') || lower.includes('dentist')) {
    return ['["amenity"="dentist"]', '["healthcare"="dentist"]'];
  }
  if (lower.includes('clinic') || lower.includes('medical') || lower.includes('health')) {
    return ['["amenity"="clinic"]', '["amenity"="doctors"]'];
  }
  if (lower.includes('auto') || lower.includes('car') || lower.includes('mechanic')) {
    return ['["shop"="car_repair"]', '["shop"="car"]'];
  }
  if (lower.includes('law') || lower.includes('legal') || lower.includes('tax') || lower.includes('account')) {
    return ['["office"="lawyer"]', '["office"="accountant"]', '["office"="tax_advisor"]'];
  }
  if (lower.includes('salon') || lower.includes('beauty') || lower.includes('barber')) {
    return ['["shop"="hairdresser"]', '["shop"="beauty"]'];
  }
  if (lower.includes('gym') || lower.includes('fitness')) {
    return ['["leisure"="fitness_centre"]'];
  }
  return ['["office"]', '["shop"]'];
}

async function discoverFromOpenStreetMap(req: DiscoveryRequest): Promise<DiscoverySourceResult> {
  try {
    const geoUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      `${req.city}, ${req.country}`
    )}`;
    const geoRes = await fetch(geoUrl, {
      headers: { 'User-Agent': 'SactanX-Prospecting-Platform/1.0 (https://sactanx.com)' },
      signal: AbortSignal.timeout(10000),
    });
    if (!geoRes.ok) {
      return {
        source: 'OpenStreetMap Directory',
        status: 'error',
        foundCount: 0,
        message: `Nominatim geocoder returned HTTP ${geoRes.status}.`,
        items: [],
      };
    }

    const geoList = (await geoRes.json()) as Array<{ boundingbox?: [string, string, string, string]; display_name?: string }>;
    if (!geoList.length || !geoList[0].boundingbox) {
      return {
        source: 'OpenStreetMap Directory',
        status: 'ok',
        foundCount: 0,
        message: `No bounding box resolved for ${req.city}, ${req.country}.`,
        items: [],
      };
    }

    const [south, north, west, east] = geoList[0].boundingbox.map(Number);
    // Clamp bounding box to ~0.35 deg around center to keep Overpass queries fast and polite
    const latMid = (south + north) / 2;
    const lonMid = (west + east) / 2;
    const s = Math.max(south, latMid - 0.18).toFixed(5);
    const n = Math.min(north, latMid + 0.18).toFixed(5);
    const w = Math.max(west, lonMid - 0.18).toFixed(5);
    const e = Math.min(east, lonMid + 0.18).toFixed(5);
    const bbox = `${s},${w},${n},${e}`;

    const filters = buildOsmTagFilters(req.industry);
    const clauses = filters.map((f) => `node${f}["name"](${bbox});way${f}["name"](${bbox});`).join('\n');
    const overpassQuery = `[out:json][timeout:20];(\n${clauses}\n);out center ${Math.min(80, Math.max(20, req.targetLeads))};`;

    const overMirrors = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    ];

    let overData: { elements?: Array<{ id: number; type: string; tags?: Record<string, string> }> } | null = null;
    let lastMirrorStatus = 'unreachable';

    for (const mirror of overMirrors) {
      try {
        const overRes = await fetch(mirror, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'SactanX-Prospecting-Platform/1.0 (https://sactanx.com)',
          },
          body: `data=${encodeURIComponent(overpassQuery)}`,
          signal: AbortSignal.timeout(12000),
        });
        if (overRes.ok) {
          overData = (await overRes.json()) as {
            elements?: Array<{ id: number; type: string; tags?: Record<string, string> }>;
          };
          break;
        }
        lastMirrorStatus = `HTTP ${overRes.status} (${new URL(mirror).hostname})`;
      } catch (e) {
        lastMirrorStatus = `${e instanceof Error ? e.message : 'timeout'} (${new URL(mirror).hostname})`;
      }
    }

    // Fallback to Nominatim POI search if all Overpass mirrors are busy
    if (!overData) {
      const poiUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&extratags=1&limit=${Math.min(
        20,
        req.targetLeads
      )}&q=${encodeURIComponent(`${req.industry} ${req.city} ${req.country}`)}`;
      const poiRes = await fetch(poiUrl, {
        headers: { 'User-Agent': 'SactanX-Prospecting-Platform/1.0 (https://sactanx.com)' },
        signal: AbortSignal.timeout(10000),
      });
      if (poiRes.ok) {
        const pois = (await poiRes.json()) as Array<{
          osm_id: number;
          osm_type: string;
          name?: string;
          display_name: string;
          extratags?: Record<string, string>;
          address?: Record<string, string>;
        }>;
        overData = {
          elements: pois
            .filter((p) => p.name)
            .map((p) => ({
              id: p.osm_id,
              type: p.osm_type || 'node',
              tags: {
                name: p.name!,
                'addr:street': p.address?.road || '',
                'addr:suburb': p.address?.suburb || p.address?.neighbourhood || '',
                'addr:city': p.address?.city || req.city,
                phone: p.extratags?.phone || p.extratags?.['contact:phone'] || '',
                website: p.extratags?.website || p.extratags?.['contact:website'] || '',
                email: p.extratags?.email || p.extratags?.['contact:email'] || '',
              },
            })),
        };
      } else {
        return {
          source: 'OpenStreetMap Directory',
          status: 'error',
          foundCount: 0,
          message: `Overpass mirrors busy (${lastMirrorStatus}) and Nominatim fallback returned HTTP ${poiRes.status}.`,
          items: [],
        };
      }
    }

    const now = new Date().toISOString();
    const items: DiscoveredBusinessInput[] = [];
    for (const el of overData.elements || []) {
      const tags = el.tags || {};
      if (!tags.name) continue;
      const addressParts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'], tags['addr:city'] || req.city].filter(Boolean);
      const phone = tags.phone || tags['contact:phone'] || null;
      const email = tags.email || tags['contact:email'] || null;
      const website = tags.website || tags['contact:website'] || null;
      const facebook = tags['contact:facebook'] || tags.facebook || null;
      const instagram = tags['contact:instagram'] || tags.instagram || null;

      const prov: DataProvenanceMap = {
        businessName: { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true },
      };
      if (addressParts.length) prov.address = { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true };
      if (phone) prov.phone = { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true };
      if (email) prov.email = { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: false };
      if (website) prov.websiteUrlFound = { source: `OpenStreetMap (${el.type}/${el.id})`, collectedAt: now, verified: true };

      items.push({
        businessName: tags.name.trim(),
        industry: req.industry,
        businessCategory: req.businessCategory || tags.office || tags.amenity || tags.shop || req.industry,
        country: req.country,
        city: tags['addr:city'] || req.city,
        area: tags['addr:suburb'] || tags['addr:neighbourhood'] || null,
        address: addressParts.length ? addressParts.join(', ') : `${req.city}, ${req.country}`,
        phone,
        whatsappPhone: phone ? phone.replace(/[^\d+]/g, '') : null,
        gbpUrl: `https://maps.google.com/?q=${encodeURIComponent(`${tags.name} ${req.city} ${req.country}`)}`,
        facebookUrl: facebook && facebook.startsWith('http') ? facebook : null,
        instagramUrl: instagram && instagram.startsWith('http') ? instagram : null,
        email,
        emailSource: email ? `OpenStreetMap (${el.type}/${el.id})` : null,
        websiteUrlFound: website,
        description: tags.description || null,
        recommendedService: req.preferredService,
        dataProvenance: prov,
      });

      if (items.length >= req.targetLeads) break;
    }

    return {
      source: 'OpenStreetMap Directory',
      status: 'ok',
      foundCount: items.length,
      message: `Discovered ${items.length} real public businesses in ${req.city}, ${req.country} via OpenStreetMap Overpass.`,
      items,
    };
  } catch (err) {
    return {
      source: 'OpenStreetMap Directory',
      status: 'error',
      foundCount: 0,
      message: `OpenStreetMap directory lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      items: [],
    };
  }
}

/**
 * Adapter 3: Official Yelp Fusion API
 */
async function discoverFromYelp(req: DiscoveryRequest): Promise<DiscoverySourceResult> {
  const cfg = getAppConfig();
  if (!cfg.yelpApiKey) {
    return {
      source: 'Yelp Fusion API',
      status: 'unconfigured',
      foundCount: 0,
      message: 'YELP_API_KEY is not configured in .env.local.',
      items: [],
    };
  }

  try {
    const url = `https://api.yelp.com/v3/businesses/search?term=${encodeURIComponent(
      req.businessCategory || req.industry
    )}&location=${encodeURIComponent(`${req.city}, ${req.country}`)}&limit=${Math.min(20, req.targetLeads)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${cfg.yelpApiKey}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return {
        source: 'Yelp Fusion API',
        status: 'error',
        foundCount: 0,
        message: `Yelp Fusion API responded with HTTP ${res.status}.`,
        items: [],
      };
    }

    const data = (await res.json()) as {
      businesses?: Array<{
        name: string;
        display_phone?: string;
        phone?: string;
        location?: { display_address?: string[]; city?: string };
        categories?: Array<{ title: string }>;
      }>;
    };
    const now = new Date().toISOString();
    const items: DiscoveredBusinessInput[] = (data.businesses || []).map((b) => ({
      businessName: b.name,
      industry: req.industry,
      businessCategory: b.categories?.[0]?.title || req.businessCategory || req.industry,
      country: req.country,
      city: b.location?.city || req.city,
      address: b.location?.display_address?.join(', ') || null,
      phone: b.display_phone || b.phone || null,
      whatsappPhone: b.phone ? b.phone.replace(/[^\d+]/g, '') : null,
      gbpUrl: `https://maps.google.com/?q=${encodeURIComponent(`${b.name} ${req.city}`)}`,
      websiteUrlFound: null,
      recommendedService: req.preferredService,
      dataProvenance: {
        businessName: { source: 'Yelp Fusion API', collectedAt: now, verified: true },
        address: { source: 'Yelp Fusion API', collectedAt: now, verified: true },
      },
    }));

    return {
      source: 'Yelp Fusion API',
      status: 'ok',
      foundCount: items.length,
      message: `Retrieved ${items.length} businesses from Yelp Fusion API.`,
      items,
    };
  } catch (err) {
    return {
      source: 'Yelp Fusion API',
      status: 'error',
      foundCount: 0,
      message: `Yelp Fusion lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      items: [],
    };
  }
}

/**
 * Adapter 4: Bing Local Business Search API
 */
async function discoverFromBingPlaces(req: DiscoveryRequest): Promise<DiscoverySourceResult> {
  const cfg = getAppConfig();
  if (!cfg.bingSearchApiKey) {
    return {
      source: 'Bing Places / Local API',
      status: 'unconfigured',
      foundCount: 0,
      message: 'BING_SEARCH_API_KEY is not configured in .env.local.',
      items: [],
    };
  }

  try {
    const url = `https://api.bing.microsoft.com/v7.0/localbusinesses/search?q=${encodeURIComponent(
      `${req.industry} in ${req.city} ${req.country}`
    )}&count=${Math.min(20, req.targetLeads)}`;
    const res = await fetch(url, {
      headers: { 'Ocp-Apim-Subscription-Key': cfg.bingSearchApiKey },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return {
        source: 'Bing Places / Local API',
        status: 'error',
        foundCount: 0,
        message: `Bing Local API responded with HTTP ${res.status}.`,
        items: [],
      };
    }

    const data = (await res.json()) as {
      places?: {
        value?: Array<{
          name: string;
          telephone?: string;
          url?: string;
          address?: { text?: string; addressLocality?: string };
        }>;
      };
    };
    const now = new Date().toISOString();
    const items: DiscoveredBusinessInput[] = (data.places?.value || []).map((p) => ({
      businessName: p.name,
      industry: req.industry,
      businessCategory: req.businessCategory || req.industry,
      country: req.country,
      city: p.address?.addressLocality || req.city,
      address: p.address?.text || null,
      phone: p.telephone || null,
      websiteUrlFound: p.url || null,
      recommendedService: req.preferredService,
      dataProvenance: {
        businessName: { source: 'Bing Places API', collectedAt: now, verified: true },
      },
    }));

    return {
      source: 'Bing Places / Local API',
      status: 'ok',
      foundCount: items.length,
      message: `Retrieved ${items.length} businesses from Bing Local Search API.`,
      items,
    };
  } catch (err) {
    return {
      source: 'Bing Places / Local API',
      status: 'error',
      foundCount: 0,
      message: `Bing Places request failed: ${err instanceof Error ? err.message : String(err)}`,
      items: [],
    };
  }
}

export async function runDiscoveryCampaign(req: DiscoveryRequest): Promise<DiscoveryRunResult> {
  const campaignName =
    req.campaignName?.trim() || `${req.industry} — ${req.city}, ${req.country}`;
  const campaign = createCampaign({
    name: campaignName,
    country: req.country,
    city: req.city,
    industry: req.industry,
    businessCategory: req.businessCategory || req.industry,
    targetLeads: req.targetLeads || 20,
    preferredService: req.preferredService || 'Website Design & Development',
    businessSize: req.businessSize || 'SMB',
    sources: req.sources,
  });

  const sourceResults: DiscoverySourceResult[] = [];
  const rawCollected: DiscoveredBusinessInput[] = [];

  for (const src of req.sources) {
    if (src === 'google_places') {
      const r = await discoverFromGooglePlaces(req);
      sourceResults.push(r);
      rawCollected.push(...r.items);
    } else if (src === 'openstreetmap') {
      const r = await discoverFromOpenStreetMap(req);
      sourceResults.push(r);
      rawCollected.push(...r.items);
    } else if (src === 'yelp') {
      const r = await discoverFromYelp(req);
      sourceResults.push(r);
      rawCollected.push(...r.items);
    } else if (src === 'bing_places') {
      const r = await discoverFromBingPlaces(req);
      sourceResults.push(r);
      rawCollected.push(...r.items);
    } else if (src === 'sample_suite') {
      const sampleItems = getFiveSampleBusinesses();
      if (req.includeControlBusiness) {
        sampleItems.push(getExistingWebsiteControlBusiness());
      }
      sourceResults.push({
        source: 'Phase 11 Five-Business Verification Suite',
        status: 'ok',
        foundCount: sampleItems.length,
        message: `Loaded ${sampleItems.length} multi-industry verification businesses (Aamir Awan Real Estate in Bahria Safari Valley, Rawalpindi + 4 industries across Rawalpindi & Islamabad${req.includeControlBusiness ? ' + 1 existing-website control business' : ''}).`,
        items: sampleItems,
      });
      rawCollected.push(...sampleItems);
    }
  }

  // Deduplicate against existing database leads + across multiple sources
  const existingLeads = listLeads();
  const seenKeys = new Set(existingLeads.map((l) => normalizeKey(l.businessName, l.city)));
  const insertedLeads: Lead[] = [];
  let duplicatesSkipped = 0;

  for (const candidate of rawCollected) {
    if (insertedLeads.length >= req.targetLeads) break;
    const key = normalizeKey(candidate.businessName, candidate.city);
    if (seenKeys.has(key)) {
      duplicatesSkipped += 1;
      continue;
    }
    seenKeys.add(key);

    const lead = insertLead({
      campaignId: campaign.id,
      businessName: candidate.businessName,
      ownerName: candidate.ownerName ?? null,
      industry: candidate.industry,
      businessCategory: candidate.businessCategory,
      country: candidate.country,
      city: candidate.city,
      area: candidate.area ?? null,
      address: candidate.address ?? null,
      phone: candidate.phone ?? null,
      whatsappPhone: candidate.whatsappPhone ?? null,
      gbpUrl: candidate.gbpUrl ?? null,
      linkedinUrl: candidate.linkedinUrl ?? null,
      facebookUrl: candidate.facebookUrl ?? null,
      instagramUrl: candidate.instagramUrl ?? null,
      description: candidate.description ?? null,
      servicesOffered: candidate.servicesOffered ?? [],
      email: candidate.email ?? null,
      emailSource: candidate.emailSource ?? null,
      websiteUrlFound: candidate.websiteUrlFound ?? null,
      recommendedService: candidate.recommendedService || req.preferredService,
      dataProvenance: candidate.dataProvenance,
      websiteStatus: 'WEBSITE_STATUS_UNCLEAR',
      outreachStatus: 'DISCOVERED',
    });
    insertedLeads.push(lead);
    logActivity(lead.id, 'LEAD_DISCOVERED', `Discovered ${lead.businessName} (${lead.city}, ${lead.country})`, {
      campaignId: campaign.id,
    });
  }

  return {
    campaign,
    insertedLeads,
    duplicatesSkipped,
    sourceResults,
  };
}
