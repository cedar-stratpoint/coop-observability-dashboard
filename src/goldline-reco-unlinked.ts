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
export type RecoUnlinked = {month: string; storeCode: string | null; totalUnits: number; units: number; skus: UnlinkedSku[]};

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
  return {month, storeCode, totalUnits: Number(raw.units) || 0, units: skus.reduce((n, s) => n + s.units, 0), skus};
}
