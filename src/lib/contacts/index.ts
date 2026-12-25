import dns from 'node:dns/promises';
import { getAppConfig } from '../config';
import { isSuppressed, logActivity, updateLead } from '../db';
import type { EmailVerificationDetail, EmailVerificationStatus, Lead } from '../types';

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'tempmail.com',
  '10minutemail.com',
  'yopmail.com',
  'throwawaymail.com',
  'trashmail.com',
  'sharklasers.com',
  'getnada.com',
  'dispostable.com',
]);

const ROLE_PREFIXES = new Set([
  'info',
  'contact',
  'hello',
  'support',
  'sales',
  'admin',
  'office',
  'desk',
  'reservations',
  'service',
  'bookings',
  'enquiries',
]);

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function calculateLeadScore(lead: Lead): number {
  let score = 0;
  if (lead.websiteStatus === 'NO_WEBSITE_FOUND') score += 35;
  else if (lead.websiteStatus === 'WEBSITE_BROKEN' || lead.websiteStatus === 'WEBSITE_OUTDATED') score += 15;

  if (lead.emailVerificationStatus === 'VALID') score += 25;
  else if (lead.emailVerificationStatus === 'ACCEPT_ALL') score += 10;

  if (lead.phone || lead.whatsappPhone) score += 15;
  if (lead.gbpUrl || lead.facebookUrl || lead.linkedinUrl || lead.instagramUrl) score += 10;
  if (lead.description || lead.servicesOffered.length > 0) score += 10;
  if (lead.ownerName) score += 5;

  return Math.min(100, score);
}

/**
 * Legitimate Email Discovery Engine (Hunter.io / Apollo.io)
 * NEVER invents or guesses email addresses.
 */
export async function discoverBusinessEmail(lead: Lead): Promise<{
  email: string | null;
  ownerName: string | null;
  source: string | null;
  notes: string;
}> {
  if (lead.email) {
    return {
      email: lead.email,
      ownerName: lead.ownerName,
      source: lead.emailSource || 'Existing Public Business Record',
      notes: 'Retained verified public email from lead record.',
    };
  }

  const cfg = getAppConfig();

  // Provider 1: Apollo.io Organization / People Search (requires API key)
  if (cfg.apolloApiKey) {
    try {
      const res = await fetch('https://api.apollo.io/v1/mixed_people/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'X-Api-Key': cfg.apolloApiKey,
        },
        body: JSON.stringify({
          q_organization_name: lead.businessName,
          person_locations: [`${lead.city}, ${lead.country}`],
          page: 1,
          per_page: 3,
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          people?: Array<{ email?: string; name?: string; title?: string }>;
        };
        const found = (data.people || []).find((p) => p.email && !p.email.includes('email_not_unlocked'));
        if (found?.email) {
          return {
            email: found.email,
            ownerName: lead.ownerName || found.name || null,
            source: 'Apollo.io API',
            notes: `Matched contact via Apollo.io (${found.title || 'Business Contact'}).`,
          };
        }
      }
    } catch {
      // Fall through cleanly without fabricating
    }
  }

  // Provider 2: Hunter.io Company Search (requires API key)
  if (cfg.hunterApiKey) {
    try {
      const url = `https://api.hunter.io/v2/domain-search?company=${encodeURIComponent(
        lead.businessName
      )}&api_key=${encodeURIComponent(cfg.hunterApiKey)}&limit=3`;
      const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
      if (res.ok) {
        const data = (await res.json()) as {
          data?: { emails?: Array<{ value: string; first_name?: string; last_name?: string }> };
        };
        const hit = data.data?.emails?.[0];
        if (hit?.value) {
          const fullName = [hit.first_name, hit.last_name].filter(Boolean).join(' ') || null;
          return {
            email: hit.value,
            ownerName: lead.ownerName || fullName,
            source: 'Hunter.io API',
            notes: 'Matched business email via Hunter.io.',
          };
        }
      }
    } catch {
      // Fall through cleanly without fabricating
    }
  }

  return {
    email: null,
    ownerName: lead.ownerName,
    source: null,
    notes:
      cfg.hunterApiKey || cfg.apolloApiKey
        ? 'No public business email returned by configured contact providers. Left empty (zero fabrication policy).'
        : 'No public email on record and HUNTER_API_KEY / APOLLO_API_KEY are not configured. Left empty (never invented).',
  };
}

/**
 * Multi-Layer Email Verification Engine:
 * 1. Suppression list check
 * 2. Strict RFC-5322 syntax & disposable domain check
 * 3. Live DNS MX lookup via Node.js dns.resolveMx
 * 4. Optional ZeroBounce / NeverBounce / Bouncer API mailbox verification
 */
export async function verifyBusinessEmail(email: string | null | undefined): Promise<EmailVerificationDetail> {
  const checkedAt = new Date().toISOString();

  if (!email || !email.trim()) {
    return {
      provider: 'SactanX Verifier',
      status: 'NOT_FOUND',
      syntaxValid: false,
      mxRecordsFound: false,
      mxHosts: [],
      disposable: false,
      roleAccount: false,
      suppressed: false,
      reason: 'No email address available for this business.',
      checkedAt,
    };
  }

  const clean = email.trim().toLowerCase();
  const suppressed = isSuppressed(clean);
  if (suppressed) {
    return {
      provider: 'SactanX Suppression Guard',
      status: 'INVALID',
      syntaxValid: EMAIL_REGEX.test(clean),
      mxRecordsFound: false,
      mxHosts: [],
      disposable: false,
      roleAccount: false,
      suppressed: true,
      reason: 'Email address is on the SactanX unsubscribe/suppression list and is permanently blocked from outreach.',
      checkedAt,
    };
  }

  const syntaxValid = EMAIL_REGEX.test(clean);
  if (!syntaxValid) {
    return {
      provider: 'SactanX RFC-5322 Syntax Check',
      status: 'INVALID',
      syntaxValid: false,
      mxRecordsFound: false,
      mxHosts: [],
      disposable: false,
      roleAccount: false,
      suppressed: false,
      reason: 'Email address failed RFC-5322 syntax validation.',
      checkedAt,
    };
  }

  const [localPart, domain] = clean.split('@');
  const disposable = DISPOSABLE_DOMAINS.has(domain);
  const roleAccount = ROLE_PREFIXES.has(localPart.split('.')[0]);

  if (disposable) {
    return {
      provider: 'SactanX Disposable Filter',
      status: 'INVALID',
      syntaxValid: true,
      mxRecordsFound: false,
      mxHosts: [],
      disposable: true,
      roleAccount,
      suppressed: false,
      reason: `Disposable email domain (${domain}) rejected.`,
      checkedAt,
    };
  }

  // Real DNS MX Lookup
  let mxHosts: string[] = [];
  let mxRecordsFound = false;
  try {
    const records = await dns.resolveMx(domain);
    mxHosts = records
      .sort((a, b) => a.priority - b.priority)
      .map((r) => r.exchange)
      .slice(0, 5);
    mxRecordsFound = mxHosts.length > 0;
  } catch {
    mxRecordsFound = false;
  }

  if (!mxRecordsFound) {
    return {
      provider: 'Live DNS MX Verifier',
      status: 'INVALID',
      syntaxValid: true,
      mxRecordsFound: false,
      mxHosts: [],
      disposable: false,
      roleAccount,
      suppressed: false,
      reason: `Domain "${domain}" has no reachable DNS MX mail server records.`,
      checkedAt,
    };
  }

  const cfg = getAppConfig();

  // Optional Provider 1: ZeroBounce
  if (cfg.zerobounceApiKey) {
    try {
      const url = `https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(
        cfg.zerobounceApiKey
      )}&email=${encodeURIComponent(clean)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
      if (res.ok) {
        const data = (await res.json()) as { status?: string; sub_status?: string };
        const zb = (data.status || '').toLowerCase();
        const mapped: EmailVerificationStatus =
          zb === 'valid'
            ? 'VALID'
            : zb === 'catch-all'
              ? 'ACCEPT_ALL'
              : zb === 'invalid' || zb === 'spamtrap' || zb === 'abuse' || zb === 'do_not_mail'
                ? 'INVALID'
                : 'UNKNOWN';
        return {
          provider: 'ZeroBounce API + DNS MX',
          status: mapped,
          syntaxValid: true,
          mxRecordsFound,
          mxHosts,
          disposable: false,
          roleAccount,
          suppressed: false,
          reason: `ZeroBounce classified as "${data.status}"${data.sub_status ? ` (${data.sub_status})` : ''}.`,
          checkedAt,
        };
      }
    } catch {
      // Fallback to next verifier
    }
  }

  // Optional Provider 2: NeverBounce
  if (cfg.neverbounceApiKey) {
    try {
      const url = `https://api.neverbounce.com/v4/single/check?key=${encodeURIComponent(
        cfg.neverbounceApiKey
      )}&email=${encodeURIComponent(clean)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
      if (res.ok) {
        const data = (await res.json()) as { result?: string };
        const nb = (data.result || '').toLowerCase();
        const mapped: EmailVerificationStatus =
          nb === 'valid'
            ? 'VALID'
            : nb === 'catchall'
              ? 'ACCEPT_ALL'
              : nb === 'invalid' || nb === 'disposable'
                ? 'INVALID'
                : 'UNKNOWN';
        return {
          provider: 'NeverBounce API + DNS MX',
          status: mapped,
          syntaxValid: true,
          mxRecordsFound,
          mxHosts,
          disposable: false,
          roleAccount,
          suppressed: false,
          reason: `NeverBounce result: "${data.result}".`,
          checkedAt,
        };
      }
    } catch {
      // Fallback to next verifier
    }
  }

  // Optional Provider 3: Bouncer
  if (cfg.bouncerApiKey) {
    try {
      const url = `https://api.usebouncer.com/v1.1/email/verify?email=${encodeURIComponent(clean)}`;
      const res = await fetch(url, {
        headers: { 'x-api-key': cfg.bouncerApiKey },
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const data = (await res.json()) as { status?: string; reason?: string };
        const b = (data.status || '').toLowerCase();
        const mapped: EmailVerificationStatus =
          b === 'deliverable'
            ? 'VALID'
            : b === 'risky'
              ? 'ACCEPT_ALL'
              : b === 'undeliverable'
                ? 'INVALID'
                : 'UNKNOWN';
        return {
          provider: 'Bouncer API + DNS MX',
          status: mapped,
          syntaxValid: true,
          mxRecordsFound,
          mxHosts,
          disposable: false,
          roleAccount,
          suppressed: false,
          reason: `Bouncer classified as "${data.status}" (${data.reason || 'checked'}).`,
          checkedAt,
        };
      }
    } catch {
      // Fallback to DNS MX result
    }
  }

  // Layer 1 Built-in Result: Verified Syntax + Non-Disposable + Live DNS MX
  return {
    provider: 'Live DNS MX & RFC Verifier',
    status: 'VALID',
    syntaxValid: true,
    mxRecordsFound: true,
    mxHosts,
    disposable: false,
    roleAccount,
    suppressed: false,
    reason: `Passed RFC syntax, non-disposable filter, and live DNS MX verification (${mxHosts[0]}). Configure ZeroBounce/NeverBounce/Bouncer for SMTP mailbox ping.`,
    checkedAt,
  };
}

export async function runContactDiscoveryAndVerification(lead: Lead): Promise<{
  lead: Lead;
  verification: EmailVerificationDetail;
}> {
  const discovered = await discoverBusinessEmail(lead);
  const verification = await verifyBusinessEmail(discovered.email);

  const provenance = { ...lead.dataProvenance };
  if (discovered.email) {
    provenance.email = {
      source: discovered.source || lead.emailSource || 'Public Record',
      collectedAt: provenance.email?.collectedAt || new Date().toISOString(),
      verified: verification.status === 'VALID',
      notes: verification.reason,
    };
  }

  const candidateForScoring: Lead = {
    ...lead,
    email: discovered.email,
    ownerName: discovered.ownerName,
    emailSource: discovered.source,
    emailVerificationStatus: verification.status,
    emailVerificationDetail: verification,
    dataProvenance: provenance,
  };
  const score = calculateLeadScore(candidateForScoring);

  const updated = updateLead(lead.id, {
    email: discovered.email,
    ownerName: discovered.ownerName,
    emailSource: discovered.source,
    emailVerificationStatus: verification.status,
    emailVerificationDetail: verification,
    dataProvenance: provenance,
    leadScore: score,
  })!;

  logActivity(
    lead.id,
    'EMAIL_VERIFIED',
    `Email verification for ${lead.businessName}: ${verification.status}${discovered.email ? ` (${discovered.email})` : ' (none found)'} — Lead Score: ${score}/100`,
    { status: verification.status, provider: verification.provider, score }
  );

  return { lead: updated, verification };
}
