import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runDiscoveryCampaign } from '@/lib/discovery';
import { runFullPipelineForLead } from '@/lib/pipeline';

const DiscoverSchema = z.object({
  campaignName: z.string().optional(),
  country: z.string().min(2).default('United Kingdom'),
  city: z.string().min(2).default('London'),
  industry: z.string().min(2).default('Real Estate'),
  businessCategory: z.string().optional(),
  targetLeads: z.number().int().min(1).max(200).default(25),
  preferredService: z.string().default('Website Design & Development'),
  businessSize: z.string().optional().default('SMB'),
  sources: z
    .array(z.enum(['google_places', 'openstreetmap', 'yelp', 'bing_places', 'sample_suite']))
    .min(1)
    .default(['openstreetmap']),
  includeControlBusiness: z.boolean().optional().default(false),
  autoRunPipeline: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = DiscoverSchema.parse(body);

    const discovery = await runDiscoveryCampaign({
      campaignName: parsed.campaignName,
      country: parsed.country,
      city: parsed.city,
      industry: parsed.industry,
      businessCategory: parsed.businessCategory,
      targetLeads: parsed.targetLeads,
      preferredService: parsed.preferredService,
      businessSize: parsed.businessSize,
      sources: parsed.sources,
      includeControlBusiness: parsed.includeControlBusiness,
    });

    const pipelineResults = [];
    if (parsed.autoRunPipeline) {
      // Safety cap: process up to 10 leads synchronously per request (follow prompt rule: test first five before scaling to hundreds!)
      const batch = discovery.insertedLeads.slice(0, 10);
      for (const lead of batch) {
        const res = await runFullPipelineForLead(lead.id);
        pipelineResults.push({
          leadId: lead.id,
          businessName: lead.businessName,
          websiteStatus: res.lead.websiteStatus,
          emailStatus: res.lead.emailVerificationStatus,
          prototypeSlug: res.prototype?.slug || null,
          qaScore: res.prototype?.qualityCheckScore || null,
          emailId: res.email?.id || null,
          gatedReason: res.gatedReason,
        });
      }
    }

    return NextResponse.json({
      campaign: discovery.campaign,
      insertedCount: discovery.insertedLeads.length,
      duplicatesSkipped: discovery.duplicatesSkipped,
      sourceResults: discovery.sourceResults.map(({ items, ...meta }) => ({ ...meta, previewCount: items.length })),
      pipelineResults,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Discovery failed' },
      { status: 400 }
    );
  }
}
