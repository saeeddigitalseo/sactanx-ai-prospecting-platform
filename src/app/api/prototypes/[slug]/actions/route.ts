import { NextResponse } from 'next/server';
import { getLeadById, getPrototypeBySlug } from '@/lib/db';
import { approvePrototypeForDeployment, deployPrototypeToStaging } from '@/lib/deployment';
import { generateWebsitePrototype } from '@/lib/generator';
import { generatePersonalizedEmail } from '@/lib/outreach';

export async function POST(req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const proto = getPrototypeBySlug(slug);
    if (!proto) return NextResponse.json({ error: 'Prototype not found' }, { status: 404 });

    const body = (await req.json()) as { action: 'approve' | 'deploy_netlify' | 'deploy_vercel' | 'regenerate' };

    if (body.action === 'approve') {
      const updated = approvePrototypeForDeployment(proto.id);
      return NextResponse.json({ prototype: updated });
    }

    if (body.action === 'deploy_netlify' || body.action === 'deploy_vercel') {
      const provider = body.action === 'deploy_netlify' ? 'netlify' : 'vercel';
      const result = await deployPrototypeToStaging(proto.id, provider);
      return NextResponse.json(result);
    }

    if (body.action === 'regenerate') {
      const lead = getLeadById(proto.leadId);
      if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
      const res = await generateWebsitePrototype(lead, { regenerate: true });
      const email = await generatePersonalizedEmail(res.lead, res.prototype);
      return NextResponse.json({ prototype: res.prototype, lead: res.lead, email });
    }

    return NextResponse.json({ error: 'Invalid prototype action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Action failed' }, { status: 400 });
  }
}
