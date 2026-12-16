import 'server-only';
// One answer per chain for a band's price (p21, Dec 16). Justin (Dec 14): a discount is stickered at every store of a
// chain, so confirming Cheeky Blush at ₱99 once should answer the same flag on every form of that chain. Owner (Dec 16):
// every open form of the same chain, remembered for new scans until the paper shows a different price, the printed
// price can be the answer too, and never across chains (Watsons today, Robinsons later).

import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {bandFlagged, chainAnswerFor, cleanBands, paperPriceOf, type ChainAnswer, type PaperBand} from './band-prices';
import {setBandMarkStatus} from './goldline-review-marks-data';

export type Chain = 'watsons' | 'robinsons';
const db = () => nichidoDb();
const money = (n: number) => Math.round(n * 100) / 100;

/** Every store's chain, and the one chain all stores share (null once there are two). */
export async function storeChains(companyId: string): Promise<{byStore: Map<string, Chain>; only: Chain | null}> {
  const rows = (await fetchAllRows('stores', (from, to) =>
    db().from('stores').select('store_code,chain').eq('company_id', companyId).order('store_code').range(from, to),
  )) as unknown as Array<{store_code: string; chain: Chain}>;
  const byStore = new Map(rows.map((r) => [String(r.store_code).trim(), r.chain]));
  const chains = new Set(byStore.values());
  return {byStore, only: chains.size === 1 ? [...chains][0] : null};
}

/** A form's chain: its store's, or (store not known yet: pages 2 to 5 don't print it) the company's only chain. */
export function chainOf(storeCode: string | null | undefined, chains: {byStore: Map<string, Chain>; only: Chain | null}): Chain | null {
  const s = storeCode?.trim();
  return (s && chains.byStore.get(s)) || (s && chains.byStore.size && !chains.byStore.has(s) ? null : chains.only);
}

export async function readChainAnswers(companyId: string, chain: Chain): Promise<ChainAnswer[]> {
  if (!nichidoConfigured()) return [];
  const rows = (await fetchAllRows('chain_band_prices', (from, to) =>
    db().from('chain_band_prices').select('band_group,paper_price,printed_price,price').eq('company_id', companyId).eq('chain', chain).order('band_group').order('paper_price').range(from, to),
  )) as unknown as Array<{band_group: string; paper_price: number; printed_price: number | null; price: number}>;
  return rows.map((r) => ({group: r.band_group as string, paper: Number(r.paper_price), printed: r.printed_price == null ? null : Number(r.printed_price), price: Number(r.price)}));
}

/** Remember the answer for this chain (replaces an earlier one for the same group and paper price). */
export async function saveChainAnswer(companyId: string, chain: Chain, band: PaperBand, price: number, by: string | null, uploadId: string): Promise<ChainAnswer | null> {
  const paper = paperPriceOf(band);
  if (paper == null) return null;
  const row = {company_id: companyId, chain, band_group: band.group, paper_price: money(paper), printed_price: band.printed_price, price: money(price), decided_by: by, decided_at: new Date().toISOString(), source_upload_id: uploadId};
  const res = await db().from('chain_band_prices').upsert(row, {onConflict: 'company_id,chain,band_group,paper_price'});
  if (res.error) throw new Error(`chain_band_prices save failed: ${res.error.message}`);
  return {group: band.group, paper: row.paper_price, printed: band.printed_price, price: row.price};
}

export async function forgetChainAnswer(companyId: string, chain: Chain, answer: ChainAnswer): Promise<void> {
  const res = await db().from('chain_band_prices').delete().eq('company_id', companyId).eq('chain', chain).eq('band_group', answer.group).eq('paper_price', money(answer.paper));
  if (res.error) throw new Error(`chain_band_prices delete failed: ${res.error.message}`);
}

/** Fill in remembered answers on one page's bands (for a new read). Returns the bands, changed or not. */
export function answerBands(bands: readonly PaperBand[], answers: readonly ChainAnswer[], opts: {reanswer?: boolean} = {}): {bands: PaperBand[]; answered: PaperBand[]} {
  const answered: PaperBand[] = [];
  const next = bands.map((b) => {
    const hit = chainAnswerFor(b, answers, opts);
    if (!hit || (b.use_source === 'chain' && b.use_price === hit.price)) return b;
    const out: PaperBand = {...b, use_price: hit.price, use_source: 'chain'};
    answered.push(out);
    return out;
  });
  return {bands: next, answered};
}

type OpenForm = {uploadId: string; page: number; data: Record<string, unknown> & {bands?: unknown; rows?: Array<{item_code?: string}>; store_code?: string | null}};

/** The open (needs review) form pages of a company with their reads. */
async function openForms(companyId: string): Promise<OpenForm[]> {
  const ups = (await fetchAllRows('uploads', (from, to) =>
    db().from('uploads').select('id').eq('company_id', companyId).eq('kind', 'inventory_pdf').eq('status', 'needs_review').order('id').range(from, to),
  )) as unknown as Array<{id: string}>;
  const out: OpenForm[] = [];
  for (let i = 0; i < ups.length; i += 100) {
    const ids = ups.slice(i, i + 100).map((u) => u.id);
    const res = await db().from('extractions').select('upload_id,page,rows').eq('company_id', companyId).in('upload_id', ids).limit(1000); // pagination-ok: ≤100 pages, one read each
    if (res.error) throw new Error(`extractions read failed: ${res.error.message}`);
    for (const r of res.data ?? []) if (r.rows && typeof r.rows === 'object' && !Array.isArray(r.rows)) out.push({uploadId: r.upload_id as string, page: r.page as number, data: r.rows as OpenForm['data']});
  }
  return out;
}

async function writeBands(companyId: string, f: OpenForm, bands: PaperBand[]): Promise<void> {
  const res = await db().from('extractions').update({rows: {...f.data, bands}}).eq('company_id', companyId).eq('upload_id', f.uploadId).eq('page', f.page);
  if (res.error) throw new Error(`extractions band price update failed: ${res.error.message}`);
}

/** The band's flagged row's code, where its "Price written" mark sits. */
const markCode = (f: OpenForm, b: PaperBand) => f.data.rows?.[b.first_index ?? -1]?.item_code?.trim() || null;

/**
 * Answer the same open band on every other open form of the chain. Each touched band is marked 'chain' (so Undo
 * can find it) and its "Price written" mark is cleared, so Flags and the drawer drop it. Returns the forms touched.
 */
export async function applyChainAnswer(companyId: string, chain: Chain, answer: ChainAnswer, exceptUploadId: string, by: string | null): Promise<string[]> {
  const chains = await storeChains(companyId);
  const touched: string[] = [];
  for (const f of await openForms(companyId)) {
    if (f.uploadId === exceptUploadId || chainOf(f.data.store_code, chains) !== chain) continue;
    const {bands, answered} = answerBands(cleanBands(f.data.bands), [answer], {reanswer: true});
    if (!answered.length) continue;
    await writeBands(companyId, f, bands);
    for (const b of answered) {
      const code = markCode(f, b);
      if (code) await setBandMarkStatus(companyId, f.uploadId, code, false, by).catch((e) => console.error('chain price mark', e));
    }
    touched.push(f.uploadId);
  }
  return touched;
}

/** Undo: forget the answer and take it back off the open forms it answered (only those it answered). */
export async function undoChainAnswer(companyId: string, chain: Chain, answer: ChainAnswer): Promise<string[]> {
  await forgetChainAnswer(companyId, chain, answer);
  const touched: string[] = [];
  for (const f of await openForms(companyId)) {
    let changed = false;
    const reopened: PaperBand[] = [];
    const bands = cleanBands(f.data.bands).map((b) => {
      const paper = paperPriceOf(b);
      if (b.use_source !== 'chain' || b.group !== answer.group || paper == null || Math.abs(paper - answer.paper) > 1 || !bandFlagged(b)) return b;
      changed = true;
      const {use_price: _p, use_source: _s, ...rest} = b;
      reopened.push(rest);
      return rest;
    });
    if (!changed) continue;
    await writeBands(companyId, f, bands);
    for (const b of reopened) {
      const code = markCode(f, b);
      if (code) await setBandMarkStatus(companyId, f.uploadId, code, true, null).catch((e) => console.error('chain price mark', e));
    }
    touched.push(f.uploadId);
  }
  return touched;
}

/**
 * A new read's open bands that the chain already answered get that answer (owner, Dec 16: "remembered for new scans
 * until the paper shows a different price"). Saves the bands on the read and returns the page with them, so the band
 * marks sync as answered. Every read path calls it after saving the read; it never fails the read.
 */
export async function answerNewRead<P extends {store_code?: string | null; bands?: unknown} | null | undefined>(companyId: string, uploadId: string, page: P): Promise<P> {
  try {
    if (!nichidoConfigured() || !page) return page;
    const p = page as {store_code?: string | null; bands?: unknown};
    const bands = cleanBands(p.bands);
    if (!bands.some((b) => bandFlagged(b) && b.use_price == null)) return page;
    const chain = chainOf(p.store_code, await storeChains(companyId));
    if (!chain) return page;
    const {bands: next, answered} = answerBands(bands, await readChainAnswers(companyId, chain));
    if (!answered.length) return page;
    const res = await db().from('extractions').update({rows: {...p, bands: next}}).eq('company_id', companyId).eq('upload_id', uploadId);
    if (res.error) throw new Error(res.error.message);
    return {...p, bands: next} as P;
  } catch (e) {
    console.error('chain band prices on read skipped', uploadId, e instanceof Error ? e.message : e);
    return page;
  }
}
