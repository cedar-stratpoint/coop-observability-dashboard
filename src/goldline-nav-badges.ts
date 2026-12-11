import 'server-only';
import {unstable_cache} from 'next/cache';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {glTags} from './goldline-ref-data';
import {flagLines} from './goldline-flag-lines-data';
import {todoCounts} from './goldline-flag-hub';
import {getSkuLinkData} from './goldline-sku-links-data';
import {listWrittenIn} from './goldline-written-in-data';
import {skuTodo} from './goldline-sku-tags';
import {NO_JOBS, stockJobs, type StockJobs} from './goldline-stock-jobs';

// Live counts beside the drawer's Uploads and Flags (owner decision, Nov 29): pages waiting for
// review, and flags to do (the hub's To do, notes left out; Nov 30), with how many block a
// commit. Cached a minute per company and store scope, and dropped when uploads or flags
// change, so the drawer never slows a page. SKU linking (Dec 1): Watsons SKUs and written-in
// products waiting for a link, with the units those SKUs sold that no product counts yet; only
// for roles that can link (company-wide, so never for a store-limited role). Stock (Dec 9): the
// Count › Decide › Ship › Receive counts from stockJobs(), for Restock's and Orders' counts.

export type NavBadges = {uploads: number; flagsOpen: number; flagsNeeds: number; skus: number; writtenIn: number; unlinkedUnits: number; stock: StockJobs};
export const NO_BADGES: NavBadges = {uploads: 0, flagsOpen: 0, flagsNeeds: 0, skus: 0, writtenIn: 0, unlinkedUnits: 0, stock: NO_JOBS};

export async function navBadges(companyId: string, scope: string[] | null, canLink = false): Promise<NavBadges> {
  if (!nichidoConfigured()) return NO_BADGES;
  const link = canLink && !scope;
  // The stock to-dos (Restock to decide, Orders to record; Dec 9) have their own cache and tag.
  const [base, stock] = await Promise.all([baseBadges(companyId, scope, link), stockJobs(companyId, scope).catch(() => NO_JOBS)]);
  return {...base, stock};
}

async function baseBadges(companyId: string, scope: string[] | null, link: boolean): Promise<Omit<NavBadges, 'stock'>> {
  return unstable_cache(
    async (): Promise<Omit<NavBadges, 'stock'>> => {
      const [uploads, lines, sku] = await Promise.all([
        nichidoDb()
          .from('uploads')
          .select('id', {count: 'exact', head: true})
          .eq('company_id', companyId)
          .eq('kind', 'inventory_pdf')
          .eq('status', 'needs_review')
          .then((r) => (r.error ? 0 : (r.count ?? 0))),
        flagLines(companyId, scope)
          .then((d) => d.lines)
          .catch(() => []),
        link
          ? Promise.all([getSkuLinkData(companyId), listWrittenIn(companyId)])
              .then(([d, w]) => ({...skuTodo(d.rows, w), unlinkedUnits: Math.max(0, d.totals.units - d.totals.linkedUnits)}))
              .catch(() => ({skus: 0, writtenIn: 0, unlinkedUnits: 0}))
          : {skus: 0, writtenIn: 0, unlinkedUnits: 0},
      ]);
      const {todo, blocking} = todoCounts(lines);
      return {uploads, flagsOpen: todo, flagsNeeds: blocking, ...sku};
    },
    ['gl-nav-badges', companyId, scope ? [...scope].sort().join(',') : 'all', link ? 'link' : 'view'],
    // A link or unlink drops the catalog tag; a written-in link drops the uploads tag.
    {tags: [glTags.uploads(companyId), glTags.flags(companyId), glTags.catalog(companyId)], revalidate: 60},
  )();
}
