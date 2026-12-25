import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getPrototypeSiteDir } from '@/lib/deployment';

export const dynamic = 'force-dynamic';

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

export async function GET(_req: Request, context: { params: Promise<{ slug: string; asset: string[] }> }) {
  const { slug, asset } = await context.params;
  const filename = path.basename(asset.join('/')) || 'index.html';
  const filePath = path.join(getPrototypeSiteDir(slug), filename);

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return NextResponse.json({ error: `Asset "${filename}" not found in prototype "${slug}"` }, { status: 404 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const data = fs.readFileSync(filePath);

  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
    },
  });
}
