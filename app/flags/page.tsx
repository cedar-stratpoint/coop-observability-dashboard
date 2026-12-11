import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {getFlagsData} from '@/src/goldline-flags-data';
import {flagLines} from '@/src/goldline-flag-lines-data';
import {parseFlagFilter} from '@/src/goldline-flag-lines';
import {flagsHubEnabled} from '@/src/goldline-flag-hub';
import {endMomentsEnabled} from '@/src/goldline-scan-filed';
import {GoldlineFlags} from '@/components/analyst/goldline-flags';
import {FlagsHub} from '@/components/analyst/flags-hub';
import {FlagsHubShell} from '@/components/analyst/flags-hub-shell';
import {FlagsTabSkeleton} from '@/components/analyst/skeletons';
import {Suspense} from 'react';

export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;

// Flag queue and adjustments (Goldline · F7, F5). Store-scoped roles see their stores only.
// With GOLDLINE_FLAGS_HUB=1 this is the Flags hub: All flags first (every check, reader and
// reviewer flag), BA scorecard second (?view=ba). Each view reads only what it shows.
export default async function Page(props: {searchParams: Promise<Search>}) {
  const sp = await props.searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">Pick a company you belong to to see its flags.</p>
      </div>
    );
  }
  const scope = Array.isArray(ctx.storeScope) ? ctx.storeScope : null;
  const canEdit = canEditData(ctx.role);
  const hub = flagsHubEnabled();

  const companyId = ctx.companyId;
  if (hub) {
    // The title and tabs render at once; the view streams in behind its own skeleton. Keyed by
    // the view, so switching tabs shows the new view's skeleton instead of the old view's content
    // (owner QA, Dec 1: BA scorecard kept showing All flags for seconds on first load).
    const view = one('view') === 'ba' ? 'ba' : 'all';
    return (
      <FlagsHubShell view={view} company={companyId} canEdit={canEdit}>
        <Suspense key={view} fallback={<FlagsTabSkeleton view={view} />}>
          {view === 'ba' ? <Scorecard companyId={companyId} scope={scope} canEdit={canEdit} openKey={one('open')} month={one('month')} hub /> : <AllFlags companyId={companyId} scope={scope} canEdit={canEdit} one={one} />}
        </Suspense>
      </FlagsHubShell>
    );
  }
  return <Scorecard companyId={companyId} scope={scope} canEdit={canEdit} openKey={one('open')} month={one('month')} hub={false} />;
}

async function AllFlags({companyId, scope, canEdit, one}: {companyId: string; scope: string[] | null; canEdit: boolean; one: (k: string) => string | null}) {
  const data = await flagLines(companyId, scope);
  const initial = parseFlagFilter({store: one('store'), month: one('month'), source: one('source'), status: 'all', q: one('q')});
  // The view (?status=), the open tile (?kind=) and its page (?p=) are read on the client:
  // switching or opening a tile is instant, in the same page, not a new request.
  return <FlagsHub data={data} initial={initial} company={companyId} canEdit={canEdit} endMoments={endMomentsEnabled(companyId)} />;
}

async function Scorecard({companyId, scope, canEdit, openKey, month: m, hub}: {companyId: string; scope: string[] | null; canEdit: boolean; openKey: string | null; month: string | null; hub: boolean}) {
  const data = await getFlagsData(companyId, scope);
  // Deep link from the BA scorecard: ?open=<store|YYYY-MM|BA> opens that tile.
  const open = openKey && data.tiles.some((t) => t.key === openKey) ? openKey : null;
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : (open?.split('|')[1] ?? null);
  // Disregarding a flag (Dec 1) is for a role that can edit and sees every store.
  return <GoldlineFlags company={companyId} data={data} canEdit={canEdit} canDisregard={canEdit && !scope} initialOpen={open} initialMonth={month} embedded={hub} />;
}
