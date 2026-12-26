import { NextResponse } from 'next/server';
import { processDueFollowUps } from '@/lib/outreach';

export async function POST() {
  try {
    const result = await processDueFollowUps();
    return NextResponse.json({
      ok: true,
      sentCount: result.sent.length,
      cancelledCount: result.cancelledCount,
      sent: result.sent,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Follow-up processor failed' },
      { status: 500 }
    );
  }
}
