import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {getSkuLinkData} from '@/src/goldline-sku-links-data';
import {getGlCatalog} from '@/src/goldline-ref-data';
import {itemDisplayName} from '@/src/goldline-item-name';
import {listWrittenIn} from '@/src/goldline-written-in-data';
import {GoldlineSkuLinks} from '@/components/analyst/goldline-sku-links';

export const dynamic = 'force-dynamic';

// Watsons SKU links (Goldline). Company-wide: a store-scoped role sees it but can't change it.
export default async function Page() {
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">Pick a company you belong to to see its SKU links.</p>
      </div>
    );
  }
  // Products written on forms that aren't in the catalog (owner QA, Nov 30), to link here.
  const [data, writtenIn, catalog] = await Promise.all([
    getSkuLinkData(ctx.companyId),
    listWrittenIn(ctx.companyId).catch((e) => {
      console.error('written-in list', e);
      return [];
    }),
    getGlCatalog(ctx.companyId),
  ]);
  const canEdit = canEditData(ctx.role) && !Array.isArray(ctx.storeScope);
  const products = catalog
    .filter((p) => !p.retired_at)
    .map((p) => ({value: p.item_code, label: `${p.item_code} · ${itemDisplayName(p.product_line, p.variant, p.item_code)}`, short: p.item_code}));
  return <GoldlineSkuLinks company={ctx.companyId} data={data} canEdit={canEdit} writtenIn={writtenIn} products={products} />;
}
