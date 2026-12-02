import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {cachedSalesView} from './goldline-ref-data';
import {getSkuLinkData} from './goldline-sku-links-data';
import {itemDisplayName} from './goldline-item-name';
import {getGlCatalog} from './goldline-ref-data';
import {listWrittenIn} from './goldline-written-in-data';
import {recoUnlinked, writtenInGroups, type RawUnlinked, type RecoUnlinked} from './goldline-reco-unlinked';

// Reads for Reconcile's "Not on Reconcile yet" (owner QA, Dec 1): the month's Watsons SKUs that
// sold with no product (p15 reco_unlinked_skus), joined to SKU linking's rows for names and
// Coop's guess, and (P2) the month's written-in products still waiting for a link, grouped by
// spelling. Company-wide decisions, so only for a role that sees every store (the caller
// checks). Cached with the sales views; a link drops the catalog tag.

export async function getRecoUnlinked(companyId: string, month: string, storeCode: string | null): Promise<RecoUnlinked | null> {
  if (!nichidoConfigured()) return null;
  const first = `${month.slice(0, 7)}-01`;
  const [raw, links, written, catalog] = await Promise.all([
    cachedSalesView(
      companyId,
      ['reco-unlinked', first, storeCode ?? '*'],
      async (): Promise<RawUnlinked> => {
        // pagination-ok: one jsonb value ({units, skus: [...]}), not rows.
        const {data, error} = await nichidoDb().rpc('reco_unlinked_skus', {p_company: companyId, p_month: first, p_stores: storeCode ? [storeCode] : null});
        if (error) throw new Error(`reco_unlinked_skus failed: ${error.message}`);
        return (data ?? {units: 0, skus: []}) as RawUnlinked;
      },
      ['sales', 'catalog'],
    ),
    getSkuLinkData(companyId),
    listWrittenIn(companyId).catch((e) => {
      console.error('reco written-in', e);
      return [];
    }),
    getGlCatalog(companyId),
  ]);
  const r = recoUnlinked(month, storeCode, raw, links.rows, (code, line, variant) => itemDisplayName(line, variant, code));
  return {...r, writtenIn: writtenInGroups(written, month, storeCode, catalog, (p) => itemDisplayName(p.product_line, p.variant, p.item_code))};
}
