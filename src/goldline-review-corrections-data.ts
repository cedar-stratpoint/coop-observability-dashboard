import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import type {Correction} from './goldline-review-corrections';

// Writes review corrections (p11_review_corrections.sql). Replaces the page's rows on every commit,
// so a recommit after a reopen doesn't double them. Never throws: logging must never fail a commit.

export async function logCorrections(
  companyId: string,
  uploadId: string,
  input: {
    page: number | null;
    formVersion: string | null;
    store: string | null;
    periodStart: string | null;
    periodEnd: string | null;
    consultant: string | null;
    reviewer: string | null;
    corrections: Correction[];
    source?: 'commit' | 'backfill';
  },
): Promise<void> {
  if (!nichidoConfigured()) return;
  try {
    const db = nichidoDb();
    const del = await db.from('review_corrections').delete().eq('company_id', companyId).eq('upload_id', uploadId);
    if (del.error) throw new Error(del.error.message);
    if (!input.corrections.length) return;
    const ins = await db.from('review_corrections').insert(
      input.corrections.map((c) => ({
        company_id: companyId,
        upload_id: uploadId,
        page: input.page,
        form_version: input.formVersion,
        store_code: input.store,
        period_start: input.periodStart,
        period_end: input.periodEnd,
        consultant: input.consultant,
        item_code: c.item_code,
        field: c.field,
        read_value: c.read_value,
        committed_value: c.committed_value,
        read_confidence: c.read_confidence,
        read_alt: c.read_alt,
        detail: c.detail,
        reviewer: input.reviewer,
        source: input.source ?? 'commit',
      })),
    );
    if (ins.error) throw new Error(ins.error.message);
  } catch (e) {
    console.error('review corrections not logged', uploadId, e instanceof Error ? e.message : e);
  }
}

/** A reopened page is back in review: drop its corrections (the next commit writes them again). */
export async function clearCorrections(companyId: string, uploadId: string): Promise<void> {
  if (!nichidoConfigured()) return;
  const del = await nichidoDb().from('review_corrections').delete().eq('company_id', companyId).eq('upload_id', uploadId);
  if (del.error) console.error('review corrections not cleared', uploadId, del.error.message);
}
