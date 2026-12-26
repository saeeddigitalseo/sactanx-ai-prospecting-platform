import { NextResponse } from 'next/server';
import { runContactDiscoveryAndVerification } from '@/lib/contacts';
import { getLeadById, updateLead } from '@/lib/db';
import { runWebsiteDetection } from '@/lib/detection';
import { generateWebsitePrototype } from '@/lib/generator';
import { generatePersonalizedEmail, recordOutreachOutcome, rejectLeadOutreach, syncDraftEmailForLead } from '@/lib/outreach';
import { runFullPipelineForLead } from '@/lib/pipeline';
import { runBusinessResearch } from '@/lib/research';
import type { ReplyStatus } from '@/lib/types';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as { action: string; outcome?: Exclude<ReplyStatus, 'NONE'>; reason?: string };
    const lead = getLeadById(id);
    if (!lead) {
      return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    }

    switch (body.action) {
      case 'full': {
        const result = await runFullPipelineForLead(id);
        return NextResponse.json(result);
      }
      case 'detect': {
        const result = await runWebsiteDetection(lead);
        return NextResponse.json(result);
      }
      case 'verify_email': {
        const result = await runContactDiscoveryAndVerification(lead);
        return NextResponse.json(result);
      }
      case 'research': {
        const result = await runBusinessResearch(lead);
        return NextResponse.json(result);
      }
      case 'generate_website': {
        const result = await generateWebsitePrototype(lead, { regenerate: false });
        return NextResponse.json(result);
      }
      case 'regenerate_website': {
        const result = await generateWebsitePrototype(lead, { regenerate: true });
        return NextResponse.json(result);
      }
      case 'draft_email': {
        const email = await generatePersonalizedEmail(lead);
        return NextResponse.json({ email });
      }
      case 'reject': {
        const updated = rejectLeadOutreach(id, body.reason);
        return NextResponse.json({ lead: updated });
      }
      case 'outcome': {
        if (!body.outcome) {
          return NextResponse.json({ error: 'Missing outcome value' }, { status: 400 });
        }
        const updated = recordOutreachOutcome(id, body.outcome);
        return NextResponse.json({ lead: updated });
      }
      default:
        return NextResponse.json({ error: `Unknown pipeline action "${body.action}"` }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Pipeline action failed' },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const lead = getLeadById(id);
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });

    const body = (await req.json()) as {
      ownerName?: string | null;
      email?: string | null;
      emailSource?: string | null;
      phone?: string | null;
      recommendedService?: string;
    };

    const updated = updateLead(id, {
      ownerName: body.ownerName !== undefined ? body.ownerName : lead.ownerName,
      email: body.email !== undefined ? body.email : lead.email,
      emailSource: body.emailSource !== undefined ? body.emailSource : body.email ? 'Manual Verified Entry' : lead.emailSource,
      phone: body.phone !== undefined ? body.phone : lead.phone,
      recommendedService: body.recommendedService || lead.recommendedService,
    })!;

    // Re-verify email immediately if email was updated and sync pending email drafts
    if (body.email !== undefined) {
      const verified = await runContactDiscoveryAndVerification(updated);
      syncDraftEmailForLead(id);
      return NextResponse.json({ lead: verified.lead, verification: verified.verification });
    }

    syncDraftEmailForLead(id);
    return NextResponse.json({ lead: updated });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to update lead' }, { status: 400 });
  }
}
