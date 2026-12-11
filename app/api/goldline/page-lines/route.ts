import {NextResponse} from 'next/server';
import {getDataContext} from '@/src/active-context';
import {pageLines} from '@/src/goldline-page-lines';

// The printed lines of one scanned page (src/goldline-page-lines.ts), for the review's pointer.
// Fetched by the review after the page shows, so it never holds the page up. Under /api/goldline/
// so it ships with the PDF renderer (next.config outputFileTracingIncludes).

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req: Request): Promise<Response> {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId || ctx.companyId === 'zoomy') return NextResponse.json({lines: null}, {status: 403});
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({lines: null}, {status: 400});
  const lines = await pageLines(ctx.companyId, id);
  return NextResponse.json({lines}, {headers: {'Cache-Control': 'private, max-age=3600'}});
}
