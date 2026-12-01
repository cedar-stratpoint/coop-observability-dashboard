// "Not on Reconcile yet" (owner QA, Dec 1). Pure: turns the month's unlinked Watsons SKUs and the
// SKU linking rows into the list Reconcile shows under its table, and the strip's figures.
import type {SkuLinkRow} from './goldline-sku-links-data';

export type UnlinkedSku = {
  sku: string;
  name: string;
  units: number;
  stores: number;
  /** Coop's guess, as SKU linking shows it (none after a reject, until a new one). */
  guess: {itemCode: string; label: string; tier: 'high' | 'medium' | 'low'} | null;
  rejected: boolean;
};
export type RecoUnlinked = {month: string; storeCode: string | null; totalUnits: number; units: number; skus: UnlinkedSku[]; writtenIn: WrittenInGroup[]};

export type RawUnlinked = {units: number; skus: Array<{sku: string; units: number; stores: number}>};

/** Units sold on unlinked SKUs as a share of the month's units, rounded, never shown as 0% when some. */
export function unlinkedShare(units: number, total: number): number {
  if (!units || !total) return 0;
  return Math.max(1, Math.round((units / total) * 100));
}

export function recoUnlinked(
  month: string,
  storeCode: string | null,
  raw: RawUnlinked,
  rows: SkuLinkRow[],
  label: (itemCode: string, productLine: string | null, variant: string | null) => string,
): RecoUnlinked {
  const bySku = new Map(rows.map((r) => [r.skuCode, r]));
  const skus: UnlinkedSku[] = [];
  for (const s of raw.skus) {
    const r = bySku.get(s.sku);
    // Linked since the sales were read (the catalog cache lags a moment): not missing any more.
    if (r?.linked) continue;
    const g = r?.suggestion ?? null;
    skus.push({
      sku: s.sku,
      name: r?.name ?? s.sku,
      units: Number(s.units) || 0,
      stores: Number(s.stores) || 0,
      guess: g ? {itemCode: g.itemCode, label: label(g.itemCode, g.productLine, g.variant), tier: g.tier} : null,
      rejected: !g && r?.review?.action === 'rejected',
    });
  }
  return {month, storeCode, totalUnits: Number(raw.units) || 0, units: skus.reduce((n, s) => n + s.units, 0), skus, writtenIn: []};
}

// ── Written-in products (P2) ─────────────────────────────────────────────────────────────────
// Products a BA wrote by hand that the catalog doesn't have. Spellings of one product are grouped
// so one link covers them all ("So Natural (Final Powder)" and "SO NATURAL"; "Soft Black" and
// "Soft black"), and Coop guesses the product from the words in its name.

export type WrittenInLite = {
  id: number;
  name: string;
  storeCode: string;
  periodStart: string;
  periodEnd: string;
  stockroom: number | null;
  drawer: number | null;
  selling_area: number | null;
  ending_on_hand: number | null;
  status: string;
};
export type CatalogLite = {item_code: string; product_line: string | null; variant: string | null; retired_at?: string | null};
export type WrittenInGroup = {
  key: string;
  /** The spelling written most often (first seen on a tie). */
  name: string;
  /** Other spellings in the group. */
  also: string[];
  entries: Array<{id: number; name: string; storeCode: string; periodStart: string; periodEnd: string; onHand: number | null}>;
  onHand: number;
  stores: number;
  guess: {itemCode: string; label: string; sure: boolean} | null;
};

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
const setKey = (ws: string[]) => [...new Set(ws)].sort().join(' ');

/** Keys two spellings of one product share: every word in any order, and (when it leaves at
 *  least two words) the name without its bracketed note. Pure. */
export function spellingKeys(name: string): string[] {
  const all = setKey(words(name));
  const bare = words(name.replace(/\([^)]*\)/g, ' '));
  return bare.length >= 2 && setKey(bare) !== all ? [all, setKey(bare)] : [all];
}

/** On hand as the app reads a form row: the written ending, else the shelf counts. Pure. */
export function writtenOnHand(e: Pick<WrittenInLite, 'stockroom' | 'drawer' | 'selling_area' | 'ending_on_hand'>): number | null {
  if (e.ending_on_hand != null) return e.ending_on_hand;
  const parts = [e.stockroom, e.drawer, e.selling_area].filter((v): v is number => v != null);
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
}

/** Coop's guess for a handwritten name. A product only counts as a match when a word of its
 *  shade was written (the line alone, like "Pressed Powder", fits every shade). The best match
 *  covers the most written words, then shares the most words overall; a tie is no guess. "Sure"
 *  when every written word and every shade word match, and no other product has all the written
 *  words (a shade like "Soft Black" on two lines stays a guess to check). Pure. */
export function guessProduct(name: string, catalog: CatalogLite[], label: (p: CatalogLite) => string): WrittenInGroup['guess'] {
  const w = new Set(words(name.replace(/[()]/g, ' ')));
  if (!w.size) return null;
  type Hit = {p: CatalogLite; cover: number; jac: number; whole: boolean; shadeAll: boolean};
  let best: Hit | null = null;
  let tie = false;
  let whole = 0;
  for (const p of catalog) {
    if (p.retired_at) continue;
    const line = new Set(words(p.product_line ?? ''));
    const shade = new Set(words(p.variant ?? '').filter((x) => !line.has(x)));
    if (!shade.size) continue;
    let shadeHit = 0;
    for (const x of shade) if (w.has(x)) shadeHit++;
    if (!shadeHit) continue;
    let hit = 0;
    for (const x of w) if (line.has(x) || shade.has(x)) hit++;
    const all = new Set([...line, ...shade]);
    const h: Hit = {p, cover: hit / w.size, jac: hit / (w.size + all.size - hit), whole: hit === w.size, shadeAll: shadeHit === shade.size};
    if (h.whole) whole++;
    const cmp = best ? h.cover - best.cover || h.jac - best.jac : 1;
    if (cmp > 1e-9) {
      best = h;
      tie = false;
    } else if (Math.abs(cmp) <= 1e-9) tie = true;
  }
  if (!best || best.cover < 0.5 || tie) return null;
  return {itemCode: best.p.item_code, label: label(best.p), sure: best.whole && best.shadeAll && whole === 1};
}

/** The month's open written-in entries (one store, or all), grouped by spelling, largest on hand first. Pure. */
export function writtenInGroups(entries: WrittenInLite[], month: string, storeCode: string | null, catalog: CatalogLite[], label: (p: CatalogLite) => string): WrittenInGroup[] {
  const ym = month.slice(0, 7);
  const open = entries.filter((e) => e.status === 'open' && e.periodStart.slice(0, 7) === ym && (!storeCode || e.storeCode === storeCode));
  // Union-find over shared spelling keys.
  const parent = open.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const owner = new Map<string, number>();
  open.forEach((e, i) => {
    for (const k of spellingKeys(e.name)) {
      const j = owner.get(k);
      if (j == null) owner.set(k, i);
      else parent[find(i)] = find(j);
    }
  });
  const groups = new Map<number, WrittenInLite[]>();
  open.forEach((e, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), e]));
  const out: WrittenInGroup[] = [];
  for (const list of groups.values()) {
    const tally = new Map<string, number>();
    for (const e of list) tally.set(e.name.trim(), (tally.get(e.name.trim()) ?? 0) + 1);
    const names = [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
    const rows = list.map((e) => ({id: e.id, name: e.name, storeCode: e.storeCode, periodStart: e.periodStart, periodEnd: e.periodEnd, onHand: writtenOnHand(e)}));
    out.push({
      key: setKey(words(names[0])),
      name: names[0],
      also: names.slice(1),
      entries: rows,
      onHand: rows.reduce((n, r) => n + (r.onHand ?? 0), 0),
      stores: new Set(rows.map((r) => r.storeCode)).size,
      guess: guessProduct(names[0], catalog, label),
    });
  }
  return out.sort((a, b) => b.onHand - a.onHand || a.name.localeCompare(b.name));
}
