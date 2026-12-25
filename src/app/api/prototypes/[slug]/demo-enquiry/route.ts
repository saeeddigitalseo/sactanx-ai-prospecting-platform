import { NextResponse } from 'next/server';
import { recordDemoEnquiry } from '@/lib/db';

export async function POST(req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const body = (await req.json()) as {
      name?: string;
      contact?: string;
      serviceInterest?: string;
      message?: string;
    };
    const saved = recordDemoEnquiry(
      slug,
      body.name || 'Demo Visitor',
      body.contact || 'N/A',
      body.serviceInterest || 'General Enquiry',
      body.message || ''
    );
    return NextResponse.json({ ok: true, enquiry: saved });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to log demo enquiry' }, { status: 400 });
  }
}
