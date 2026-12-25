import { NextResponse } from 'next/server';
import { addToSuppressionList, listSuppressionEntries, removeFromSuppressionList } from '@/lib/db';

export async function GET() {
  return NextResponse.json({ entries: listSuppressionEntries() });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; reason?: string; source?: string };
    if (!body.email || !body.email.includes('@')) {
      return NextResponse.json({ error: 'Valid email is required' }, { status: 400 });
    }
    const entry = addToSuppressionList(body.email, body.reason || 'Manual suppression entry', body.source || 'ADMIN');
    return NextResponse.json({ entry });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to add suppression entry' }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id query param is required' }, { status: 400 });
  const removed = removeFromSuppressionList(id);
  return NextResponse.json({ removed });
}
