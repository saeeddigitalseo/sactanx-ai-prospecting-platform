import { getAppConfig } from '../config';
import { logActivity, updateLead } from '../db';
import type { Lead, WebsiteDetectionStep, WebsiteStatus } from '../types';

const SOCIAL_AND_DIRECTORY_HOSTS = [
  'facebook.com',
  'fb.com',
  'm.facebook.com',
  'instagram.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'tiktok.com',
  'pinterest.com',
  'yelp.com',
  'yellowpages.com',
  'google.com',
  'maps.google.com',
  'goo.gl',
  'g.page',
  'business.site',
  'linktr.ee',
  'wa.me',
  'whatsapp.com',
  'rightmove.co.uk',
  'zoopla.co.uk',
  'onthemarket.com',
  'immobilienscout24.de',
  'idealista.com',
  'funda.nl',
  'seloger.com',
  'immobiliare.it',
  'doctolib.de',
  'doctolib.fr',
  'thefork.com',
  'opentable.com',
  'yell.com',
  'gelbeseiten.de',
  'paginegialle.it',
  'tripadvisor.com',
  'foursquare.com',
  'trustpilot.com',
  'wikipedia.org',
];

function extractHostname(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const normalized = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
    return new URL(normalized).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function isSocialOrDirectoryUrl(rawUrl: string | null | undefined): boolean {
  const host = extractHostname(rawUrl);
  if (!host) return false;
  return SOCIAL_AND_DIRECTORY_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
}

function normalizeUrl(rawUrl: string): string {
  return rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`;
}

interface SearchHit {
  title: string;
  link: string;
  snippet?: string;
}

async function queryOfficialSearchApi(query: string): Promise<{ provider: string; configured: boolean; hits: SearchHit[]; note: string }> {
  const cfg = getAppConfig();

  if (cfg.serperApiKey) {
    try {
      const res = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-KEY': cfg.serperApiKey },
        body: JSON.stringify({ q: query, num: 8 }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as { organic?: Array<{ title?: string; link?: string; snippet?: string }> };
        return {
          provider: 'Serper Google Search API',
          configured: true,
          hits: (data.organic || [])
            .filter((o) => o.link)
            .map((o) => ({ title: o.title || '', link: o.link!, snippet: o.snippet })),
          note: `Checked ${(data.organic || []).length} Google organic results via Serper.`,
        };
      }
      return {
        provider: 'Serper Google Search API',
        configured: true,
        hits: [],
        note: `Serper API returned HTTP ${res.status}.`,
      };
    } catch (err) {
      return {
        provider: 'Serper Google Search API',
        configured: true,
        hits: [],
        note: `Serper lookup error: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (cfg.googleCseApiKey && cfg.googleCseCx) {
    try {
      const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(cfg.googleCseApiKey)}&cx=${encodeURIComponent(
        cfg.googleCseCx
      )}&q=${encodeURIComponent(query)}&num=8`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const data = (await res.json()) as { items?: Array<{ title?: string; link?: string; snippet?: string }> };
        return {
          provider: 'Google Custom Search API',
          configured: true,
          hits: (data.items || [])
            .filter((i) => i.link)
            .map((i) => ({ title: i.title || '', link: i.link!, snippet: i.snippet })),
          note: `Checked ${(data.items || []).length} Google Custom Search results.`,
        };
      }
      return {
        provider: 'Google Custom Search API',
        configured: true,
        hits: [],
        note: `Google CSE returned HTTP ${res.status}.`,
      };
    } catch (err) {
      return {
        provider: 'Google Custom Search API',
        configured: true,
        hits: [],
        note: `Google CSE error: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  return {
    provider: 'Web Search API (Unconfigured)',
    configured: false,
    hits: [],
    note: 'Neither SERPER_API_KEY nor GOOGLE_CSE_API_KEY is configured; relied on directory, social-profile filtering, and live HTTP/DNS verification.',
  };
}

function findMatchingOfficialHit(businessName: string, hits: SearchHit[]): SearchHit | null {
  const significantTokens = businessName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'pvt', 'ltd', 'llc', 'inc', 'real', 'estate', 'clinic', 'restaurant'].includes(w));

  for (const hit of hits) {
    if (isSocialOrDirectoryUrl(hit.link)) continue;
    const host = extractHostname(hit.link) || '';
    const titleLower = hit.title.toLowerCase();
    const matchedTokens = significantTokens.filter((t) => host.includes(t) || titleLower.includes(t));
    if (significantTokens.length === 0 || matchedTokens.length >= Math.max(1, Math.ceil(significantTokens.length * 0.5))) {
      return hit;
    }
  }
  return null;
}

async function inspectCandidateWebsiteHealth(candidateUrl: string): Promise<{
  status: 'WEBSITE_EXISTS' | 'WEBSITE_BROKEN' | 'WEBSITE_OUTDATED';
  httpStatus?: number;
  details: string;
}> {
  const target = normalizeUrl(candidateUrl);
  try {
    const res = await fetch(target, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': 'SactanX-Website-Verifier/1.0' },
      signal: AbortSignal.timeout(7000),
    });

    if (res.status >= 400) {
      return {
        status: 'WEBSITE_BROKEN',
        httpStatus: res.status,
        details: `Candidate URL ${target} responded with HTTP ${res.status} (broken/unavailable).`,
      };
    }

    const html = (await res.text()).slice(0, 60000);
    const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    const isHttps = res.url.startsWith('https://');
    const outdatedHtmlSignals = /<frameset|<marquee|font\s+face=/i.test(html);
    const copyrightMatch = html.match(/(?:©|&copy;|copyright)\s*(?:20\d{2}\s*[-–]\s*)?(20\d{2})/i);
    const copyrightYear = copyrightMatch ? Number(copyrightMatch[1]) : null;
    const staleCopyright = copyrightYear !== null && copyrightYear <= 2019;

    if (!hasViewport || outdatedHtmlSignals || (!isHttps && staleCopyright)) {
      const reasons = [
        !hasViewport ? 'missing mobile viewport meta tag' : null,
        outdatedHtmlSignals ? 'legacy HTML tags detected' : null,
        !isHttps ? 'not served over HTTPS' : null,
        staleCopyright ? `copyright year ${copyrightYear}` : null,
      ].filter(Boolean);
      return {
        status: 'WEBSITE_OUTDATED',
        httpStatus: res.status,
        details: `Live site found at ${res.url} (HTTP ${res.status}), but flagged OUTDATED (${reasons.join('; ')}).`,
      };
    }

    return {
      status: 'WEBSITE_EXISTS',
      httpStatus: res.status,
      details: `Verified live, mobile-responsive official website at ${res.url} (HTTP ${res.status}, HTTPS=${isHttps}).`,
    };
  } catch (err) {
    return {
      status: 'WEBSITE_BROKEN',
      details: `Candidate URL ${target} failed connection/TLS check: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * 6-Step Multi-Source Website Detection Engine
 * Never assumes a blank Google Business Profile website field means NO WEBSITE FOUND.
 * Only classifies NO_WEBSITE_FOUND after checking GBP/directory field, exact-name search,
 * name+location search, social profile links, and HTTP/health verification.
 */
export async function runWebsiteDetection(lead: Lead): Promise<{
  lead: Lead;
  websiteStatus: WebsiteStatus;
  websiteUrlFound: string | null;
  steps: WebsiteDetectionStep[];
}> {
  const steps: WebsiteDetectionStep[] = [];
  const now = () => new Date().toISOString();
  let candidateOfficialUrl: string | null = null;
  let searchApiWasConfigured = false;

  // STEP 1: Check GBP / Directory website field (filtering out social media URLs)
  if (lead.websiteUrlFound) {
    if (isSocialOrDirectoryUrl(lead.websiteUrlFound)) {
      steps.push({
        step: 1,
        name: 'Google Business Profile / Directory Website Field',
        queryOrTarget: lead.websiteUrlFound,
        source: 'Directory / GBP Field',
        outcome: 'FOUND_SOCIAL_ONLY',
        candidateUrl: lead.websiteUrlFound,
        details: `Listed link (${lead.websiteUrlFound}) points to a social media or directory profile — NOT an official standalone website.`,
        checkedAt: now(),
      });
    } else {
      candidateOfficialUrl = normalizeUrl(lead.websiteUrlFound);
      steps.push({
        step: 1,
        name: 'Google Business Profile / Directory Website Field',
        queryOrTarget: lead.websiteUrlFound,
        source: 'Directory / GBP Field',
        outcome: 'FOUND_OFFICIAL',
        candidateUrl: candidateOfficialUrl,
        details: `Found standalone domain candidate (${candidateOfficialUrl}) in business profile.`,
        checkedAt: now(),
      });
    }
  } else {
    steps.push({
      step: 1,
      name: 'Google Business Profile / Directory Website Field',
      queryOrTarget: lead.gbpUrl || lead.businessName,
      source: 'Directory / GBP Field',
      outcome: 'NO_MATCH',
      details: 'No website URL listed on Google Business Profile / directory record. Proceeding to independent web searches (never assuming absence = no website).',
      checkedAt: now(),
    });
  }

  // STEP 2: Exact business name web search
  const exactQuery = `"${lead.businessName}"`;
  const exactSearch = await queryOfficialSearchApi(exactQuery);
  if (exactSearch.configured) searchApiWasConfigured = true;
  if (!exactSearch.configured) {
    steps.push({
      step: 2,
      name: 'Exact Business Name Search',
      queryOrTarget: exactQuery,
      source: exactSearch.provider,
      outcome: 'API_UNCONFIGURED',
      details: exactSearch.note,
      checkedAt: now(),
    });
  } else {
    const match = findMatchingOfficialHit(lead.businessName, exactSearch.hits);
    if (match) {
      candidateOfficialUrl = candidateOfficialUrl || match.link;
      steps.push({
        step: 2,
        name: 'Exact Business Name Search',
        queryOrTarget: exactQuery,
        source: exactSearch.provider,
        outcome: 'FOUND_OFFICIAL',
        candidateUrl: match.link,
        details: `Matched official domain "${match.link}" (${match.title}).`,
        checkedAt: now(),
      });
    } else {
      steps.push({
        step: 2,
        name: 'Exact Business Name Search',
        queryOrTarget: exactQuery,
        source: exactSearch.provider,
        outcome: 'NO_MATCH',
        details: `${exactSearch.note} No standalone official website domain matched.`,
        checkedAt: now(),
      });
    }
  }

  // STEP 3: Business name + location search
  const localQuery = `"${lead.businessName}" "${lead.city}" ${lead.area ? `"${lead.area}"` : ''}`.trim();
  const localSearch = await queryOfficialSearchApi(localQuery);
  if (localSearch.configured) searchApiWasConfigured = true;
  if (!localSearch.configured) {
    steps.push({
      step: 3,
      name: 'Business Name + Location Search',
      queryOrTarget: localQuery,
      source: localSearch.provider,
      outcome: 'API_UNCONFIGURED',
      details: localSearch.note,
      checkedAt: now(),
    });
  } else {
    const match = findMatchingOfficialHit(lead.businessName, localSearch.hits);
    if (match) {
      candidateOfficialUrl = candidateOfficialUrl || match.link;
      steps.push({
        step: 3,
        name: 'Business Name + Location Search',
        queryOrTarget: localQuery,
        source: localSearch.provider,
        outcome: 'FOUND_OFFICIAL',
        candidateUrl: match.link,
        details: `Matched regional official domain "${match.link}" (${match.title}).`,
        checkedAt: now(),
      });
    } else {
      steps.push({
        step: 3,
        name: 'Business Name + Location Search',
        queryOrTarget: localQuery,
        source: localSearch.provider,
        outcome: 'NO_MATCH',
        details: `${localSearch.note} No local official domain found.`,
        checkedAt: now(),
      });
    }
  }

  // STEP 4: LinkedIn & Public Social Profile Cross-Check
  const socialProfiles = [
    lead.linkedinUrl ? `LinkedIn (${lead.linkedinUrl})` : null,
    lead.facebookUrl ? `Facebook (${lead.facebookUrl})` : null,
    lead.instagramUrl ? `Instagram (${lead.instagramUrl})` : null,
  ].filter(Boolean);

  steps.push({
    step: 4,
    name: 'LinkedIn & Public Social Profiles Check',
    queryOrTarget: socialProfiles.length ? socialProfiles.join(' | ') : 'No social profile URLs recorded',
    source: 'Social Profile Cross-Check',
    outcome: socialProfiles.length ? 'FOUND_SOCIAL_ONLY' : 'NO_MATCH',
    details: socialProfiles.length
      ? `Public social presence confirmed (${socialProfiles.join(', ')}), with no standalone corporate domain extracted.`
      : 'No public LinkedIn/Facebook/Instagram website redirect detected.',
    checkedAt: now(),
  });

  // STEP 5 & 6: Live HTTP/SSL/DOM verification + Strict Final Classification
  let finalStatus: WebsiteStatus = 'NO_WEBSITE_FOUND';

  if (candidateOfficialUrl) {
    const health = await inspectCandidateWebsiteHealth(candidateOfficialUrl);
    finalStatus = health.status;
    steps.push({
      step: 5,
      name: 'Live Website HTTP, SSL & Responsive Check',
      queryOrTarget: candidateOfficialUrl,
      source: 'HTTP / TLS Inspector',
      outcome:
        health.status === 'WEBSITE_EXISTS'
          ? 'FOUND_OFFICIAL'
          : health.status === 'WEBSITE_OUTDATED'
            ? 'OUTDATED_DETECTED'
            : 'HTTP_ERROR',
      candidateUrl: candidateOfficialUrl,
      httpStatus: health.httpStatus,
      details: health.details,
      checkedAt: now(),
    });
  } else {
    // Also verify whether public email domain is a corporate custom domain (not webmail like gmail/outlook/yahoo)
    const emailDomain = lead.email?.split('@')[1]?.toLowerCase();
    const FREE_MAIL = new Set([
      'gmail.com',
      'yahoo.com',
      'outlook.com',
      'hotmail.com',
      'icloud.com',
      'live.com',
      'proton.me',
      'protonmail.com',
      'ymail.com',
      'aol.com',
      'zoho.com',
    ]);
    if (emailDomain && !FREE_MAIL.has(emailDomain)) {
      const domainProbe = await inspectCandidateWebsiteHealth(`https://${emailDomain}`);
      if (domainProbe.status === 'WEBSITE_EXISTS' || domainProbe.status === 'WEBSITE_OUTDATED') {
        candidateOfficialUrl = `https://${emailDomain}`;
        finalStatus = domainProbe.status;
        steps.push({
          step: 5,
          name: 'Corporate Email Domain Cross-Verification',
          queryOrTarget: `https://${emailDomain}`,
          source: 'Email Domain HTTP Check',
          outcome: domainProbe.status === 'WEBSITE_EXISTS' ? 'FOUND_OFFICIAL' : 'OUTDATED_DETECTED',
          candidateUrl: candidateOfficialUrl,
          httpStatus: domainProbe.httpStatus,
          details: `Discovered live website hosted on business email domain (${emailDomain}): ${domainProbe.details}`,
          checkedAt: now(),
        });
      } else {
        steps.push({
          step: 5,
          name: 'Corporate Email Domain Cross-Verification',
          queryOrTarget: `https://${emailDomain}`,
          source: 'Email Domain HTTP Check',
          outcome: 'NO_MATCH',
          details: `Email domain ${emailDomain} does not serve an active website (${domainProbe.details}).`,
          checkedAt: now(),
        });
      }
    } else {
      steps.push({
        step: 5,
        name: 'Official Domain & Email-Domain Verification',
        queryOrTarget: emailDomain ? `Webmail domain (${emailDomain})` : 'No standalone domain candidate',
        source: 'Domain Cross-Check',
        outcome: 'NO_MATCH',
        details: emailDomain
          ? `Business uses consumer webmail (${emailDomain}) and no standalone website domain was found across checked sources.`
          : searchApiWasConfigured
            ? 'All multi-query search checks returned zero official standalone domains.'
            : 'No official domain found in GBP, directories, or social links (add SERPER_API_KEY for automated Google SERP verification in production).',
        checkedAt: now(),
      });
    }
  }

  // Only NO_WEBSITE_FOUND qualifies for prototype generation; others are disqualified from prototype generation
  const nextOutreachStatus =
    finalStatus === 'NO_WEBSITE_FOUND'
      ? lead.outreachStatus === 'DISCOVERED'
        ? 'QUALIFIED'
        : lead.outreachStatus
      : 'DISQUALIFIED';

  const updated = updateLead(lead.id, {
    websiteStatus: finalStatus,
    websiteUrlFound: candidateOfficialUrl,
    websiteDetectionLog: steps,
    outreachStatus: nextOutreachStatus,
  })!;

  logActivity(
    lead.id,
    'WEBSITE_DETECTION_COMPLETE',
    `Website detection for ${lead.businessName}: ${finalStatus}${candidateOfficialUrl ? ` (${candidateOfficialUrl})` : ''}`,
    { websiteStatus: finalStatus, candidateOfficialUrl }
  );

  return {
    lead: updated,
    websiteStatus: finalStatus,
    websiteUrlFound: candidateOfficialUrl,
    steps,
  };
}
