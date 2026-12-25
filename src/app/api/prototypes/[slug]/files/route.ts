import { NextResponse } from 'next/server';
import { getPrototypeBySlug } from '@/lib/db';
import { listPrototypeFiles, readPrototypeFile, updatePrototypeFile } from '@/lib/deployment';

export async function GET(req: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const proto = getPrototypeBySlug(slug);
  if (!proto) return NextResponse.json({ error: 'Prototype not found' }, { status: 404 });

  const url = new URL(req.url);
  const file = url.searchParams.get('file');
  const files = listPrototypeFiles(slug);

  if (file) {
    const content = readPrototypeFile(slug, file);
    if (content === null) return NextResponse.json({ error: 'File not found' }, { status: 404 });
    return NextResponse.json({ slug, file, content, files, prototype: proto });
  }

  return NextResponse.json({ slug, files, prototype: proto });
}

export async function PUT(req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const proto = getPrototypeBySlug(slug);
    if (!proto) return NextResponse.json({ error: 'Prototype not found' }, { status: 404 });

    const body = (await req.json()) as { file: string; content: string };
    if (!body.file || typeof body.content !== 'string') {
      return NextResponse.json({ error: 'file and content are required' }, { status: 400 });
    }

    const updated = updatePrototypeFile(proto.id, body.file, body.content);
    return NextResponse.json({ prototype: updated });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to save file' }, { status: 400 });
  }
}
