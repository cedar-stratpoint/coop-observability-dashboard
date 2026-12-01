import {NextResponse} from 'next/server';
import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {NO_BADGES, navBadges} from '@/src/goldline-nav-badges';

// The drawer's live counts (Uploads to review, Flags to act on) for the active company and the
// caller's stores, and SKU linking's to-do for roles that can link. Fetched by the shell after the page shows, so it never holds a page up.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId || ctx.companyId === 'zoomy') return NextResponse.json(NO_BADGES);
  try {
    return NextResponse.json(await navBadges(ctx.companyId, ctx.storeScope ?? null, canEditData(ctx.role) && !Array.isArray(ctx.storeScope)), {headers: {'Cache-Control': 'private, max-age=30'}});
  } catch (e) {
    console.error('nav-badges', e);
    return NextResponse.json(NO_BADGES);
  }
}
