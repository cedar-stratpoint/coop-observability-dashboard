import {getDataContext} from '@/src/active-context';
import {auditData, type AuditParams} from '@/src/goldline-audit-data';
import {AuditMatrix} from '@/components/analyst/audit-matrix';
import {canEditData} from '@/src/company';
import {ALL_STORES} from '@/src/goldline-audit';
import {getRecoUnlinked} from '@/src/goldline-reco-unlinked-data';
import {getGlCatalog} from '@/src/goldline-ref-data';
import {itemDisplayName} from '@/src/goldline-item-name';

export const dynamic = 'force-dynamic';

// Reconciliation · By store (NICH-17): per product per store (or every store), counted vs
// sold vs on the PO form, with the recommendation. Scoped to the active company, and to the
// role's stores when it is limited to some.
export default async function Page(props: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">The reconciliation audit is scoped to a company. Pick one you belong to.</p>
      </div>
    );
  }
  const sp = await props.searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
  const params: AuditParams = {store: one('store'), month: one('month'), state: one('state'), why: one('why'), reco: one('reco'), q: one('q'), sort: one('sort'), dir: one('dir'), page: one('page'), size: one('size')};
  const data = await auditData(ctx.companyId, params, ctx.storeScope ?? null);
  // "Not on Reconcile yet" (Dec 1): Watsons SKUs sold with no product. Linking is a company-wide
  // decision, so a store-limited role doesn't get the list; a role that edits gets Link buttons.
  const everyStore = !Array.isArray(ctx.storeScope);
  const canLink = everyStore && canEditData(ctx.role);
  const sel = data.selected;
  const [unlinked, catalog] = await Promise.all([
    everyStore && sel && data.coverage.loaded
      ? getRecoUnlinked(ctx.companyId, sel.month, sel.code === ALL_STORES ? null : sel.code).catch((e) => {
          console.error('reco-unlinked', e);
          return null;
        })
      : null,
    canLink ? getGlCatalog(ctx.companyId) : [],
  ]);
  const products = catalog
    .filter((p) => !p.retired_at)
    .map((p) => ({value: p.item_code, label: `${p.item_code} · ${itemDisplayName(p.product_line, p.variant, p.item_code)}`, short: p.item_code}));
  // Keyed by store and month: a new selection starts from its own query.
  return <AuditMatrix key={`${sel?.code ?? ''}|${sel?.month ?? ''}`} data={data} company={ctx.companyId} unlinked={unlinked} canLink={canLink} products={products} />;
}
