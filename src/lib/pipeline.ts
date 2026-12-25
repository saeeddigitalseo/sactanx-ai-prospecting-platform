import { runContactDiscoveryAndVerification } from './contacts';
import { getLeadById } from './db';
import { runWebsiteDetection } from './detection';
import { generateWebsitePrototype } from './generator';
import { generatePersonalizedEmail } from './outreach';
import { runBusinessResearch } from './research';
import type { EmailRecord, Lead, Prototype } from './types';

export interface FullLeadPipelineResult {
  lead: Lead;
  prototype: Prototype | null;
  email: EmailRecord | null;
  gatedReason: string | null;
}

/**
 * Runs the complete end-to-end automated intelligence pipeline for a single lead:
 * 1. 6-step Website Detection (Hard Gate: only NO_WEBSITE_FOUND proceeds)
 * 2. Business Contact & Live Email Verification + Lead Scoring
 * 3. AI Business Research Brief
 * 4. Custom Industry Website Prototype Generation + Automated Quality Audit
 * 5. Personalized Cold Email Draft (lands strictly in AWAITING_APPROVAL)
 */
export async function runFullPipelineForLead(leadId: string): Promise<FullLeadPipelineResult> {
  const initial = getLeadById(leadId);
  if (!initial) throw new Error(`Lead "${leadId}" not found.`);

  // Stage 1: Multi-step website detection
  const det = await runWebsiteDetection(initial);
  let lead = det.lead;

  // Stage 2: Contact & email verification + lead scoring
  const contactRes = await runContactDiscoveryAndVerification(lead);
  lead = contactRes.lead;

  // Hard Gate: Only NO_WEBSITE_FOUND businesses enter website prototype generation
  if (lead.websiteStatus !== 'NO_WEBSITE_FOUND') {
    return {
      lead,
      prototype: null,
      email: null,
      gatedReason: `Stopped at Website Detection Gate: "${lead.businessName}" classified as ${lead.websiteStatus}${
        lead.websiteUrlFound ? ` (${lead.websiteUrlFound})` : ''
      }.`,
    };
  }

  // Stage 3: AI Business Research
  const res = await runBusinessResearch(lead);
  lead = res.lead;

  // Stage 4: Custom Website Prototype Generation + Automated QA Audit
  const protoRes = await generateWebsitePrototype(lead);
  lead = protoRes.lead;

  // Stage 5: Personalized Cold Email Draft (strictly AWAITING_APPROVAL)
  const email = await generatePersonalizedEmail(lead, protoRes.prototype);
  lead = getLeadById(lead.id)!;

  return {
    lead,
    prototype: protoRes.prototype,
    email,
    gatedReason: null,
  };
}
