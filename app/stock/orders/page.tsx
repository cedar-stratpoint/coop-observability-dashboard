import {redirect} from 'next/navigation';
import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {listOrders} from '@/src/goldline-po-data';
import {manilaDate} from '@/src/goldline-supply';
import {GoldlineOrders} from '@/components/analyst/goldline-orders';
import {NO_JOBS, stockJobs} from '@/src/goldline-stock-jobs';

export const dynamic = 'force-dynamic';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// /stock/orders — Goldline purchase orders (F12) as one list, newest first (Dec 9 first-glance plan,
// P3): when each left, when it arrives, what's received, and its job. ?show= filters by status, ?q=
// searches. The old month and date views are gone: ?date= and /stock/orders/date/… come here.
// Company + store-scope fenced in the loader.
export default async function Page(props: {searchParams: Promise<{date?: string}>}) {
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">Pick a company you belong to to see its purchase orders.</p>
      </div>
    );
  }
  const sp = await props.searchParams;
  if (sp.date && ISO_DAY.test(sp.date)) redirect('/stock/orders');
  const today = manilaDate();
  const scope = ctx.storeScope ?? null;
  const [{configured, rows}, jobs] = await Promise.all([listOrders(ctx.companyId, today, scope), stockJobs(ctx.companyId, scope).catch(() => NO_JOBS)]);
  return <GoldlineOrders data={{configured, rows, jobs, today, canEdit: canEditData(ctx.role)}} />;
}
