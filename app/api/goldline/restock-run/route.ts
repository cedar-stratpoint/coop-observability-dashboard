import {revalidatePath, revalidateTag} from 'next/cache';
import {goldlineConfigured} from '@/src/goldline-data';
import {pumpSecretOk} from '@/src/goldline-server-upload';
import {makeRestockRun} from '@/src/goldline-restock-writes';
import {glTags} from '@/src/goldline-ref-data';
import {manilaDate} from '@/src/goldline-supply';

// Restock's suggestions, made on a schedule (Dec 9 first-glance plan, D1: "Make run" becomes
// automatic). The goldline-restock-run pg_cron job POSTs here on the 1st and 16th, once per
// company, the same way the scan pump calls read-page: no user session, the shared
// GOLDLINE_PUMP_SECRET guards it. It runs the very same makeRestockRun the Update suggestions
// button runs, so decided lines keep their numbers. Idempotent per half month.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const COMPANY = /^[a-z0-9_-]{1,64}$/;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
}

export async function POST(req: Request): Promise<Response> {
  if (!pumpSecretOk(req.headers.get('x-goldline-pump-secret'), process.env.GOLDLINE_PUMP_SECRET)) {
    return json({error: 'Unauthorized.'}, 401);
  }
  if (!goldlineConfigured()) return json({error: 'Goldline is not configured.'}, 503);
  const body = (await req.json().catch(() => null)) as {company?: unknown} | null;
  const company = typeof body?.company === 'string' && COMPANY.test(body.company) ? body.company : null;
  if (!company) return json({error: 'Which company?'}, 400);

  const runDate = manilaDate();
  try {
    const {id, saved} = await makeRestockRun(company, runDate, 'schedule');
    revalidateTag(glTags.stock(company), {expire: 0});
    revalidatePath('/stock/restock');
    return json({ok: true, id, saved, runDate});
  } catch (e) {
    console.error('restock-run', e);
    return json({error: 'Could not make the suggestions.'}, 500);
  }
}
