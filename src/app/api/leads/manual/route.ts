import { NextResponse } from 'next/server';
import { z } from 'zod';
import { insertLead, listLeads, logActivity } from '@/lib/db';
import { runFullPipelineForLead } from '@/lib/pipeline';
import type { DataProvenanceMap } from '@/lib/types';

const ManualLeadSchema = z.object({
  businessName: z.string().min(2),
  ownerName: z.string().optional().nullable(),
  industry: z.string().min(2),
  businessCategory: z.string().optional(),
  country: z.string().min(2),
  city: z.string().min(2),
  area: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  whatsappPhone: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  gbpUrl: z.string().optional().nullable(),
  linkedinUrl: z.string().optional().nullable(),
  facebookUrl: z.string().optional().nullable(),
  instagramUrl: z.string().optional().nullable(),
  websiteUrlFound: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  servicesOffered: z.array(z.string()).optional(),
  sourceName: z.string().default('Manual Public Directory Entry'),
  recommendedService: z.string().default('Website Design & Development'),
  autoRunPipeline: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = ManualLeadSchema.parse(body);

    const existing = listLeads().find(
      (l) =>
        l.businessName.toLowerCase().trim() === data.businessName.toLowerCase().trim() &&
        l.city.toLowerCase().trim() === data.city.toLowerCase().trim()
    );
    if (existing) {
      return NextResponse.json(
        { error: `A lead for "${data.businessName}" in ${data.city} already exists in the CRM.` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const prov: DataProvenanceMap = {
      businessName: { source: data.sourceName, collectedAt: now, verified: true },
    };
    if (data.address) prov.address = { source: data.sourceName, collectedAt: now, verified: true };
    if (data.phone) prov.phone = { source: data.sourceName, collectedAt: now, verified: true };
    if (data.email) prov.email = { source: data.sourceName, collectedAt: now, verified: false };
    if (data.gbpUrl) prov.gbpUrl = { source: data.sourceName, collectedAt: now, verified: true };
    if (data.linkedinUrl) prov.linkedinUrl = { source: data.sourceName, collectedAt: now, verified: true };
    if (data.facebookUrl) prov.facebookUrl = { source: data.sourceName, collectedAt: now, verified: true };
    if (data.instagramUrl) prov.instagramUrl = { source: data.sourceName, collectedAt: now, verified: true };
    if (data.websiteUrlFound) prov.websiteUrlFound = { source: data.sourceName, collectedAt: now, verified: true };

    const phoneClean = (data.whatsappPhone || data.phone || '').replace(/[^\d+]/g, '') || null;

    const lead = insertLead({
      businessName: data.businessName.trim(),
      ownerName: data.ownerName?.trim() || null,
      industry: data.industry.trim(),
      businessCategory: data.businessCategory?.trim() || data.industry.trim(),
      country: data.country.trim(),
      city: data.city.trim(),
      area: data.area?.trim() || null,
      address: data.address?.trim() || null,
      phone: data.phone?.trim() || null,
      whatsappPhone: phoneClean,
      email: data.email?.trim() || null,
      emailSource: data.email?.trim() ? data.sourceName : null,
      gbpUrl:
        data.gbpUrl?.trim() ||
        `https://maps.google.com/?q=${encodeURIComponent(`${data.businessName} ${data.city} ${data.country}`)}`,
      linkedinUrl: data.linkedinUrl?.trim() || null,
      facebookUrl: data.facebookUrl?.trim() || null,
      instagramUrl: data.instagramUrl?.trim() || null,
      websiteUrlFound: data.websiteUrlFound?.trim() || null,
      description: data.description?.trim() || null,
      servicesOffered: data.servicesOffered?.filter(Boolean) || [],
      recommendedService: data.recommendedService,
      dataProvenance: prov,
      websiteStatus: 'WEBSITE_STATUS_UNCLEAR',
      outreachStatus: 'DISCOVERED',
    });

    logActivity(lead.id, 'LEAD_ADDED_MANUALLY', `Added ${lead.businessName} (${lead.city}, ${lead.country}) from ${data.sourceName}`, {
      source: data.sourceName,
    });

    if (data.autoRunPipeline) {
      const pipelineResult = await runFullPipelineForLead(lead.id);
      return NextResponse.json({ lead: pipelineResult.lead, pipelineResult });
    }

    return NextResponse.json({ lead, pipelineResult: null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to add business lead' },
      { status: 400 }
    );
  }
}
