import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getPrototypeSiteDir } from '@/lib/deployment';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '');
  const indexPath = path.join(getPrototypeSiteDir(safeSlug), 'index.html');
  if (!fs.existsSync(indexPath)) {
    return new NextResponse(
      `<!DOCTYPE html><html><body style="font-family:sans-serif;padding:2rem;background:#1E232B;color:#fff;"><h1>Prototype Preview Not Found</h1><p>No generated prototype exists for slug "${safeSlug}".</p></body></html>`,
      { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow' } }
    );
  }

  // Inject <base> only on the root /preview/<slug> route so relative links (styles.css, about.html)
  // resolve cleanly under /preview/<slug>/ while keeping generated static HTML 100% portable for Netlify/Vercel.
  const rawHtml = fs.readFileSync(indexPath, 'utf8');
  const html = rawHtml.replace(/<head>/i, `<head>\n  <base href="/preview/${safeSlug}/" />`);
  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
    },
  });
}
