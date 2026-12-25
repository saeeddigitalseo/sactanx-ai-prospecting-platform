import { NextResponse } from 'next/server';
import { buildPrototypeZipBuffer } from '@/lib/deployment';

export async function GET(_req: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const zip = await buildPrototypeZipBuffer(slug);
    return new NextResponse(new Uint8Array(zip), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="sactanx-prototype-${slug}.zip"`,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Export failed' }, { status: 404 });
  }
}
