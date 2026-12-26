import { NextResponse } from 'next/server';
import { getEmailById } from '@/lib/db';
import {
  approveAndSendEmail,
  editDraftEmail,
  processDueFollowUps,
  recordOutreachOutcome,
  rejectLeadOutreach,
} from '@/lib/outreach';
import type { ReplyStatus } from '@/lib/types';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const email = getEmailById(id);
    if (!email) return NextResponse.json({ error: 'Email not found' }, { status: 404 });

    const body = (await req.json()) as {
      action: 'approve_and_send' | 'edit' | 'reject' | 'send_followup' | 'outcome';
      subject?: string;
      body?: string;
      reason?: string;
      outcome?: Exclude<ReplyStatus, 'NONE'>;
    };

    if (body.action === 'approve_and_send') {
      const result = await approveAndSendEmail(id);
      return NextResponse.json(result);
    }

    if (body.action === 'edit') {
      if (!body.subject || !body.body) {
        return NextResponse.json({ error: 'subject and body are required' }, { status: 400 });
      }
      const updated = editDraftEmail(id, body.subject, body.body);
      return NextResponse.json({ email: updated });
    }

    if (body.action === 'reject') {
      const lead = rejectLeadOutreach(email.leadId, body.reason);
      return NextResponse.json({ lead });
    }

    if (body.action === 'send_followup') {
      const result = await processDueFollowUps(id);
      return NextResponse.json(result);
    }

    if (body.action === 'outcome') {
      if (!body.outcome) return NextResponse.json({ error: 'outcome is required' }, { status: 400 });
      const lead = recordOutreachOutcome(email.leadId, body.outcome);
      return NextResponse.json({ lead });
    }

    return NextResponse.json({ error: 'Unknown email action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Email action failed' }, { status: 400 });
  }
}
