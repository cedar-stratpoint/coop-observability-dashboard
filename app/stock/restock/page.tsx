import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {getForecastData} from '@/src/goldline-forecast-data';
import {getRestockRun} from '@/src/goldline-restock-data';
import {getHitRate, type HitRange} from '@/src/goldline-hit-rate-data';
import {manilaDate} from '@/src/goldline-supply';
import {GoldlineRestockInputs} from '@/components/analyst/goldline-restock-inputs';
import {GoldlineRestockRun} from '@/components/analyst/goldline-restock-run';
import {GoldlineHitRate} from '@/components/analyst/goldline-hit-rate';
import {UnderlineTabs} from '@/components/analyst/underline-tabs';
import {RestockTabSwitch} from '@/components/analyst/restock-tab-switch';
import {StepStrip} from '@/components/analyst/step-strip';
import {NO_JOBS, stockJobs} from '@/src/goldline-stock-jobs';

export const dynamic = 'force-dynamic';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// Goldline Restock (P3). Three tabs: Run (F11), the half month's saved recommendations with
// the owner's decisions; Inputs (F10), which of last year's months the run reads, which
// lines are ready, and which wait and why; and Hit or miss, how often the owner approved
// Coop's number as is, run after run. ?store= picks a store (company and store scope
// fenced in the loaders); ?asOf=YYYY-MM-DD previews a run on another date;
// ?tab=inputs|hits; ?range=12|all widens Hit or miss past the last 6 runs.
export default async function Page(props: {searchParams: Promise<{store?: string; asOf?: string; tab?: string; range?: string; show?: string}>}) {
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">Pick a company you belong to to see its restock.</p>
      </div>
    );
  }
  const {store, asOf, tab, range, show} = await props.searchParams;
  const today = manilaDate();
  const runDate = asOf && ISO_DAY.test(asOf) && !Number.isNaN(Date.parse(asOf)) ? asOf : today;
  const scope = ctx.storeScope ?? null;
  const inputs = tab === 'inputs';
  const hits = tab === 'hits';
  // Window, safety and the run itself are company-wide: only roles without a store scope change them.
  const companyWide = canEditData(ctx.role) && !scope;
  // The Count › Decide › Ship › Receive strip sits above the tabs on every tab (Dec 9 plan, D4).
  // Loads alongside each tab's data (cached a minute), never before it.
  const jobsP = stockJobs(ctx.companyId, scope).catch(() => NO_JOBS);
  const navFor = (jobs: Awaited<typeof jobsP>) => (
    <div key="restock-nav" className="flex flex-col gap-5">
      <StepStrip page="restock" jobs={jobs} current={!hits && !inputs && show === 'ready' ? 'ship' : 'decide'} />
      <RestockTabs tab={hits ? 'hits' : inputs ? 'inputs' : 'run'} store={store ?? null} asOf={runDate !== today ? runDate : null} />
    </div>
  );

  if (hits) {
    const r: HitRange = range === 'all' ? null : range === '12' ? 12 : 6;
    const [data, jobs] = await Promise.all([getHitRate(ctx.companyId, scope, r), jobsP]);
    return (
      <RestockTabSwitch view="hits">
        <GoldlineHitRate data={{...data, nav: navFor(jobs)}} />
      </RestockTabSwitch>
    );
  }

  if (inputs) {
    const [data, jobs] = await Promise.all([getForecastData(ctx.companyId, runDate, store ?? null, scope), jobsP]);
    return (
      <RestockTabSwitch view="inputs">
        <GoldlineRestockInputs data={{...data, company: ctx.companyId, today, preview: runDate !== today, canEditSettings: companyWide, nav: navFor(jobs)}} />
      </RestockTabSwitch>
    );
  }
  const [data, jobs] = await Promise.all([getRestockRun(ctx.companyId, runDate, store ?? null, scope), jobsP]);
  return (
    <RestockTabSwitch view="run">
      <GoldlineRestockRun
        key={`${store ?? 'all'}|${runDate}`}
        data={{...data, company: ctx.companyId, runDate, today, preview: runDate !== today, canDecide: canEditData(ctx.role), canMakeRun: companyWide, nav: navFor(jobs)}}
      />
    </RestockTabSwitch>
  );
}

function RestockTabs({tab: active, store, asOf}: {tab: 'run' | 'inputs' | 'hits'; store: string | null; asOf: string | null}) {
  const href = (tab: 'run' | 'inputs' | 'hits') => {
    const q = new URLSearchParams();
    if (tab !== 'run') q.set('tab', tab);
    if (store && tab !== 'hits') q.set('store', store);
    if (asOf && tab !== 'hits') q.set('asOf', asOf);
    return q.size ? `/stock/restock?${q}` : '/stock/restock';
  };
  return (
    <UnderlineTabs
      id="restock"
      label="Restock"
      active={active}
      tabs={[
        {key: 'run', label: 'Suggestions', href: href('run')},
        {key: 'inputs', label: 'Data check', href: href('inputs')},
        {key: 'hits', label: 'Accuracy', href: href('hits')},
      ]}
    />
  );
}
