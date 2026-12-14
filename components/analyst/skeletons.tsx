// Route skeletons (loading.tsx), one per page, each drawn from its page's real layout (Nov 30, owner
// QA: the one generic skeleton was narrower than the pages and the wrong shape, so everything jumped
// when the page arrived). Same container, header, columns and card heights as the page; a single
// light sweep crosses all the bones (.skel-bone), and the shell fades in only after ~180ms
// (.skel-shell) so fast navigations never flash. Server components, no client JS.

import type {CSSProperties, ReactNode} from 'react';
import {cn} from '@/lib/utils';
import {GL_PAGE} from '@/src/goldline-ui';

export function Bone({className, style}: {className?: string; style?: CSSProperties}) {
  return <div aria-hidden className={cn('skel-bone rounded-md', className)} style={style} />;
}

const CARD = 'rounded-xl border border-border bg-card';

function Shell({label, className, children}: {label: string; className?: string; children: ReactNode}) {
  return (
    <div className={cn('skel-shell', className)} role="status" aria-busy="true" aria-label={`Loading ${label}`}>
      {children}
      <span className="sr-only">Loading {label}…</span>
    </div>
  );
}

/** Page title (font-heading text-2xl) with up to two lines under it and something on the right. */
function Head({title = 'w-40', sub = [], right, back}: {title?: string; sub?: string[]; right?: ReactNode; back?: boolean}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-2.5">
        {back && <Bone className="h-3 w-20" />}
        <Bone className={cn('h-8', title)} />
        {sub.map((w, i) => (
          <Bone key={i} className={cn('h-3.5 max-w-full', w)} />
        ))}
      </div>
      {right}
    </div>
  );
}

const pill = (w: string, h = 'h-9') => <Bone className={cn(h, w, 'rounded-full')} />;
const button = (w: string) => <Bone className={cn('h-8 rounded-lg', w)} />;

/** A card holding a table: an optional toolbar, a header row and `rows` lines. */
function TableCard({rows = 8, toolbar = true, cols = ['w-48', 'w-20', 'w-16', 'w-16', 'w-14'], tall = false}: {rows?: number; toolbar?: boolean; cols?: string[]; tall?: boolean}) {
  return (
    <div className={cn(CARD, 'overflow-hidden')}>
      {toolbar && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <Bone className="h-7 w-24 rounded-full" />
          <Bone className="h-7 w-24 rounded-full" />
          <Bone className="h-7 w-20 rounded-full max-sm:hidden" />
          <Bone className="ml-auto h-8 w-56 rounded-lg max-sm:w-32" />
        </div>
      )}
      <div className="flex items-center gap-6 border-b border-border px-4 py-2.5">
        {cols.map((w, i) => (
          <Bone key={i} className={cn('h-2.5', i === 0 ? 'w-20' : 'w-12', i > 2 && 'max-md:hidden', i === 1 && 'ml-auto')} />
        ))}
      </div>
      {Array.from({length: rows}, (_, r) => (
        <div key={r} className={cn('flex items-center gap-6 border-b border-border/60 px-4 last:border-b-0', tall ? 'py-3.5' : 'py-3')}>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Bone className={cn('h-3.5', r % 3 === 1 ? 'w-36' : cols[0])} />
            <Bone className="h-2.5 w-28" />
          </div>
          {cols.slice(1).map((w, i) => (
            <Bone key={i} className={cn('h-3.5', w, i > 1 && 'max-md:hidden')} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** A grid of stat cards: a small label, a big figure, a short line. */
function Stats({n, h = 'h-[7.25rem]', cols = 'sm:grid-cols-2 lg:grid-cols-4', icon = false}: {n: number; h?: string; cols?: string; icon?: boolean}) {
  return (
    <div className={cn('grid grid-cols-1 gap-4', cols)}>
      {Array.from({length: n}, (_, i) => (
        <div key={i} className={cn(CARD, h, 'flex flex-col justify-center gap-3 px-5')}>
          <div className="flex items-center gap-2">
            {icon && <Bone className="size-7 rounded-full" />}
            <Bone className="h-3 w-24" />
          </div>
          <Bone className="h-7 w-28" />
          <Bone className="h-3 w-36" />
        </div>
      ))}
    </div>
  );
}

// ─── Pages ──────────────────────────────────────────────────────────────────────────────

/** Home / Overview: greeting and freshness chip, Needs you (Scans, Stock, the step strip), three KPI cards, the 12-month chart beside top categories. */
export function OverviewSkeleton() {
  const bars = [52, 58, 100, 56, 52, 64, 50, 56, 62, 50, 48, 72];
  return (
    <Shell label="overview" className={GL_PAGE}>
      <Head title="w-72" sub={['w-56']} right={pill('w-32', 'h-7')} />
      {/* Needs you: one card, Scans | Stock, the step strip under Stock (Dec 9 mockup). */}
      <div className={cn(CARD, 'flex flex-col gap-3 p-6')}>
        <Bone className="h-3.5 w-56" />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {[3, 2].map((n, g) => (
            <div key={g} className="flex flex-col gap-4">
              <Bone className="h-3 w-14" />
              {Array.from({length: n}, (_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <Bone className="h-5 w-12" />
                  <Bone className="h-3.5 flex-1" />
                  <Bone className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {[168, 168, 168, 168, 168].map((w, i) => (
            <Bone key={i} className="h-8 rounded-full" style={{width: w}} />
          ))}
        </div>
      </div>
      <Stats n={3} cols="md:grid-cols-3" h="h-[7.5rem]" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className={cn(CARD, 'flex h-[26rem] flex-col gap-6 p-6')}>
          <div className="flex justify-between">
            <Bone className="h-5 w-48" />
            <Bone className="h-3 w-56 max-sm:hidden" />
          </div>
          <div className="flex flex-1 items-end gap-3">
            {bars.map((h, i) => (
              <Bone key={i} className="flex-1 rounded-t-lg rounded-b-sm" style={{height: `${h}%`}} />
            ))}
          </div>
          <Bone className="h-3 w-40" />
        </div>
        <div className={cn(CARD, 'flex flex-col gap-5 p-6')}>
          <div className="flex justify-between">
            <Bone className="h-5 w-36" />
            <Bone className="h-3 w-32" />
          </div>
          {Array.from({length: 5}, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="flex justify-between gap-4">
                <Bone className={cn('h-3.5', ['w-28', 'w-44', 'w-64', 'w-40', 'w-36'][i])} />
                <Bone className="h-3.5 w-20" />
              </div>
              <Bone className="h-1.5 rounded-full" style={{width: `${[100, 48, 28, 26, 24][i]}%`}} />
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

/** Uploads: the drop zone card, then the files as a grid of scan tiles. */
export function UploadsSkeleton() {
  return (
    <Shell label="uploads" className={GL_PAGE}>
      {/* Icon header, the step strip (Count lit, Dec 10), the stat pills. */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Bone className="size-11 rounded-xl" />
            <div className="flex flex-col gap-2">
              <Bone className="h-6 w-28" />
              <Bone className="h-3 w-72" />
            </div>
          </div>
          {button('w-28')}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[168, 168, 168, 168, 168].map((w, i) => (
            <Bone key={i} className="h-8 rounded-full" style={{width: w}} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[120, 120, 90, 150].map((w, i) => (
            <Bone key={i} className="h-8 rounded-full" style={{width: w}} />
          ))}
        </div>
      </div>
      <div className={cn(CARD, 'flex flex-col gap-4 p-6')}>
        <Bone className="h-4 w-24" />
        <Bone className="h-3 w-[36rem] max-w-full" />
        <div className="grid h-64 place-items-center rounded-xl border border-dashed border-border">
          <div className="flex flex-col items-center gap-4">
            <Bone className="h-24 w-36 rounded-xl" />
            <Bone className="h-3.5 w-44" />
            <Bone className="h-3 w-72 max-w-[70vw]" />
          </div>
        </div>
      </div>
      <div className={cn(CARD, 'flex flex-col gap-5 p-6')}>
        <div className="flex flex-wrap items-center gap-2">
          <Bone className="h-4 w-14" />
          <Bone className="ml-auto h-8 w-56 rounded-lg max-sm:hidden" />
          {button('w-20')}
          {button('w-24')}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({length: 6}, (_, i) => (
            <div key={i} className="flex h-[8.5rem] flex-col gap-2.5 rounded-xl border border-border p-4">
              <div className="flex items-center gap-2.5">
                <Bone className="size-7 rounded-full" />
                <Bone className="h-3.5 w-44" />
              </div>
              <Bone className="h-2.5 w-40" />
              <Bone className="h-2.5 w-56" />
              <div className="mt-auto flex gap-2">
                <Bone className="h-5 w-10 rounded" />
                <Bone className="h-5 w-24 rounded-full" />
                <Bone className="h-5 w-16 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

/** One scan's board: version tiles, the view switch, filter chips and the page list. */
export function ScanBoardSkeleton() {
  return (
    <Shell label="scan" className={GL_PAGE}>
      <Head back title="w-80" sub={['w-44']} right={<div className="flex gap-2">{button('w-28')}{button('w-28')}</div>} />
      <div className={cn(CARD, 'flex h-[4.75rem] w-full max-w-[28rem] items-center gap-6 px-4')}>
        {Array.from({length: 4}, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Bone className="h-2.5 w-12" />
            <Bone className="h-5 w-14" />
          </div>
        ))}
      </div>
      <Bone className="h-9 w-[17rem] rounded-full" />
      <div className="flex flex-col gap-3">
        <Bone className="h-3 w-36" />
        {[5, 4, 4].map((n, r) => (
          <div key={r} className="flex flex-wrap items-center gap-2">
            <Bone className="h-2.5 w-14" />
            {Array.from({length: n}, (_, i) => (
              <Bone key={i} className={cn('h-7 rounded-full', i === 0 ? 'w-14' : 'w-24')} />
            ))}
          </div>
        ))}
      </div>
      <div className={cn(CARD, 'overflow-hidden')}>
        {Array.from({length: 8}, (_, i) => (
          <div key={i} className="flex h-[4.25rem] items-center gap-4 border-b border-border/60 px-4 last:border-b-0">
            <Bone className="size-8 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Bone className="h-3.5 w-28" />
              <Bone className="h-2.5 w-64 max-w-full" />
            </div>
            <Bone className="h-5 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** One page's review: crumb and stepper, the scan on the left, the document and rows on the right. */
export function PageReviewSkeleton() {
  return (
    <Shell label="this page" className="mx-auto flex w-full max-w-[140rem] flex-col gap-5 px-4 py-6 xl:px-6">
      <div className="flex items-center justify-between gap-4">
        <Bone className="h-3.5 w-48" />
        <div className="flex items-center gap-1.5">
          <Bone className="size-8 rounded-full" />
          <Bone className="h-8 w-32 rounded-full" />
          <Bone className="size-8 rounded-full" />
        </div>
      </div>
      <Bone className="h-1.5 w-full rounded-full" />
      <Bone className="h-7 w-48" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <div className={cn(CARD, 'flex flex-col gap-4 p-4')}>
          <div className="flex justify-between">
            <Bone className="h-4 w-16" />
            <Bone className="h-4 w-14" />
          </div>
          <Bone className="h-[min(70vh,48rem)] w-full rounded-lg" />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <div className={cn(CARD, 'flex flex-col gap-4 p-5')}>
            <div className="flex justify-between">
              <Bone className="h-4 w-24" />
              <Bone className="h-4 w-40" />
            </div>
            <Bone className="h-28 w-full rounded-xl" />
          </div>
          <div className={cn(CARD, 'flex flex-col gap-4 p-5')}>
            <Bone className="h-4 w-56" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {Array.from({length: 3}, (_, i) => (
                <div key={i} className="flex flex-col gap-2">
                  <Bone className="h-3 w-16" />
                  <Bone className="h-10 w-full rounded-lg" />
                </div>
              ))}
            </div>
            <Bone className="h-10 w-full rounded-lg" />
          </div>
          <TableCard rows={9} cols={['w-44', 'w-10', 'w-10', 'w-10', 'w-10', 'w-12']} />
        </div>
      </div>
    </Shell>
  );
}

/** Flags hub: To do / Handled, filter chips, then each category's row of tiles. */
export function FlagsSkeleton() {
  return (
    <Shell label="flags" className={cn(GL_PAGE, 'gap-7')}>
      <Head title="w-24" sub={['w-[30rem]', 'w-72']} right={button('w-28')} />
      <div className="flex gap-6 border-b border-border pb-3">
        <Bone className="h-4 w-16" />
        <Bone className="h-4 w-24" />
      </div>
      <FlagsAllBody />
    </Shell>
  );
}

/** The All flags view under the hub's tabs (its tiles and Needs you strip). */
function FlagsAllBody() {
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Bone className="h-10 w-56 rounded-full" />
        <Bone className="h-3.5 w-60" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {['w-28', 'w-28', 'w-44', 'w-72'].map((w, i) => (
          <Bone key={i} className={cn('h-8 rounded-full', w, i === 3 && 'max-sm:hidden')} />
        ))}
        <Bone className="ml-auto h-8 w-28 rounded-lg" />
      </div>
      {[1, 2].map((n, r) => (
        <div key={r} className="grid grid-cols-1 gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="flex flex-col gap-2.5 border-l-2 border-border pl-4">
            <Bone className="h-5 w-32" />
            <Bone className="h-5 w-24 rounded-full" />
            <Bone className="h-3 w-56" />
            <Bone className="h-3 w-48" />
          </div>
          <div className="flex flex-wrap gap-4">
            {Array.from({length: n}, (_, i) => (
              <div key={i} className={cn(CARD, 'flex h-48 w-[11.5rem] flex-col gap-3 p-4')}>
                <Bone className="size-8 rounded-full" />
                <Bone className="mt-auto h-8 w-16" />
                <Bone className="h-3 w-24" />
                <Bone className="h-4 w-28 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="flex items-center gap-3 border-t border-border pt-6">
        <Bone className="size-4 rounded" />
        <div className="flex flex-col gap-2">
          <Bone className="h-4 w-36" />
          <Bone className="h-3 w-72" />
        </div>
      </div>
    </>
  );
}

/** The Flags hub's content while a tab loads (owner QA, Dec 1: switching to BA scorecard kept
 *  showing All flags for seconds). The title and tabs stay; only the view below is drawn. */
export function FlagsTabSkeleton({view}: {view: 'all' | 'ba'}) {
  return (
    <Shell label={view === 'ba' ? 'the BA scorecard' : 'all flags'} className="flex flex-col gap-7">
      {view === 'ba' ? <BaScorecardBody /> : <FlagsAllBody />}
    </Shell>
  );
}

/** BA scorecard: BAs / Adjustments pills with month and store pickers, the three status tiles,
 *  the month's causes, the sales line, then the 4-up grid of BA tiles. */
function BaScorecardBody() {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {pill('w-20', 'h-7')}
          {pill('w-28', 'h-7')}
        </div>
        <div className="flex gap-2">
          <Bone className="h-8 w-36 rounded-lg" />
          <Bone className="h-8 w-44 rounded-lg max-sm:hidden" />
        </div>
      </div>
      <div className="-mt-1 grid grid-cols-3 gap-2 sm:gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn(CARD, 'flex h-[3.25rem] items-center justify-between px-4')}>
            <Bone className="h-4 w-24" />
            <Bone className="h-6 w-8 max-sm:hidden" />
          </div>
        ))}
      </div>
      <div className="-mt-1 flex flex-col gap-3">
        <Bone className="h-4 w-[30rem] max-w-full" />
        <Bone className="h-3 w-[38rem] max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({length: 8}, (_, i) => (
          <div key={i} className={cn(CARD, 'flex h-[10.25rem] flex-col gap-3 p-4', i > 3 && 'max-sm:hidden')}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-2">
                <Bone className="h-4 w-36" />
                <Bone className="h-3.5 w-28" />
              </div>
              <Bone className="h-5 w-20 rounded-full" />
            </div>
            <Bone className="h-3 w-44" />
            <div className="mt-auto border-t border-border/60 pt-3">
              <Bone className="h-3 w-20" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** Inventory board (Dec 9 first-glance P2): icon header with picker and actions, the step strip, the job pills and value line, the product table. */
export function InventorySkeleton() {
  return (
    <Shell label="inventory" className={GL_PAGE}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Bone className="size-11 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Bone className="h-6 w-36" />
            <Bone className="h-3 w-72" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Bone className="h-9 w-64 rounded-lg" />
          <Bone className="size-9 rounded-lg" />
          {button('w-40')}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {[168, 168, 168, 168, 168].map((w, i) => (
          <Bone key={`${w}-${i}`} className="h-8 rounded-full" style={{width: w}} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {[140, 140, 170, 170].map((w, i) => (
          <Bone key={i} className="h-8 rounded-full" style={{width: w}} />
        ))}
        <Bone className="ml-1 h-3 w-72" />
      </div>
      <TableCard rows={10} cols={['w-48', 'w-12', 'w-12', 'w-14', 'w-16', 'w-10', 'w-12']} />
    </Shell>
  );
}

/**
 * Reconcile views. The title and view switcher stay mounted in the Reconcile frame
 * (app/stock/(reconcile)/layout), so these fill only the view below it.
 * By store: pickers and pills beside the headline figure, the matrix, the table.
 */
export function ReconcileSkeleton() {
  return (
    <Shell label="Reconcile" className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div className="grid items-center gap-x-8 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex flex-wrap items-center gap-3">
            <Bone className="h-10 w-64 rounded-full" />
            <Bone className="h-10 w-52 rounded-full" />
            {['w-28', 'w-36', 'w-44', 'w-36'].map((w, i) => (
              <Bone key={i} className={cn('h-10 rounded-full', w)} />
            ))}
          </div>
          <div className="flex items-center gap-3 max-sm:rounded-xl max-sm:bg-muted/40 max-sm:p-4">
            <div className="flex flex-col items-end gap-2 max-sm:items-start">
              <Bone className="h-10 w-24" />
              <Bone className="h-3 w-40" />
            </div>
            <Bone className="size-8 rounded-full max-sm:ml-auto" />
          </div>
        </div>
        <Bone className="h-3.5 w-[44rem] max-w-full" />
      </div>
      <div className={cn(CARD, 'flex flex-col gap-6 rounded-2xl p-6')}>
        <div className="flex justify-between">
          <Bone className="h-5 w-40" />
          <Bone className="h-4 w-44 max-sm:hidden" />
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[8rem_repeat(4,minmax(0,1fr))]">
          <div className="max-md:hidden" />
          {Array.from({length: 4}, (_, i) => (
            <Bone key={i} className="h-3.5 w-28 max-md:hidden" />
          ))}
          {[0, 1].map((r) => (
            <div key={r} className="contents">
              <div className="flex flex-col justify-center gap-2 max-md:hidden">
                <Bone className="h-4 w-24" />
                <Bone className="h-3 w-20" />
              </div>
              {Array.from({length: 4}, (_, i) => (
                <div key={i} className="flex h-24 flex-col gap-3 rounded-xl border border-border p-4">
                  <Bone className="h-6 w-12" />
                  <Bone className="h-3.5 w-28" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <TableCard rows={8} cols={['w-48', 'w-28', 'w-24', 'w-12', 'w-12', 'w-8']} />
    </Shell>
  );
}

/** Reconcile · By product: month and filters beside the headline figure, then the product list. */
export function ReconcileProductsSkeleton() {
  return (
    <Shell label="products" className="flex flex-col gap-8">
      <div className="grid items-center gap-x-8 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-wrap items-center gap-3">
          <Bone className="h-10 w-52 rounded-full" />
          {['w-28', 'w-36', 'w-44'].map((w, i) => (
            <Bone key={i} className={cn('h-10 rounded-full', w)} />
          ))}
        </div>
        <div className="flex flex-col items-end gap-2 max-sm:items-start">
          <Bone className="h-10 w-24" />
          <Bone className="h-3 w-40" />
        </div>
      </div>
      <TableCard rows={10} cols={['w-56', 'w-40', 'w-16', 'w-16', 'w-12']} />
    </Shell>
  );
}

/** Reconcile · PO form: the active form and the upload side by side, then the products on it. */
export function PoFormSkeleton() {
  return (
    <Shell label="the PO form" className="flex flex-col gap-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className={cn(CARD, 'flex h-52 flex-col gap-4 p-6')}>
          <Bone className="h-3 w-24" />
          <Bone className="h-6 w-64 max-w-full" />
          <Bone className="h-3.5 w-48" />
          <Bone className="mt-auto h-2 w-full rounded-full" />
        </div>
        <div className="flex h-52 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border">
          <Bone className="size-10 rounded-full" />
          <Bone className="h-4 w-56" />
          <Bone className="h-3 w-40" />
        </div>
      </div>
      <TableCard rows={9} cols={['w-56', 'w-28', 'w-20', 'w-16']} />
    </Shell>
  );
}

/** Restock: the page header, the step strip, the tabs, then All stores (Dec 10: drawn from today's page; the old
 *  four-tile summary is gone). */
export function RestockSkeleton() {
  return (
    <Shell label="restock" className={cn(GL_PAGE, 'min-w-0')}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Bone className="size-11 rounded-xl" />
            <div className="flex flex-col gap-2">
              <Bone className="h-6 w-28" />
              <Bone className="h-3 w-64" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Bone className="size-8 rounded-md" />
            <Bone className="h-9 w-44 rounded-full" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[168, 168, 168, 168, 168].map((w, i) => (
            <Bone key={`${w}-${i}`} className="h-8 rounded-full" style={{width: w}} />
          ))}
        </div>
        <div className="flex gap-8 border-b border-border pb-3">
          <Bone className="h-4 w-20" />
          <Bone className="h-4 w-20" />
          <Bone className="h-4 w-16" />
        </div>
      </div>
      <RestockAllBones />
    </Shell>
  );
}

/** All stores (under the header): the freshness chip and the cover line, two figure pills, then one row per store
 *  (Store · To decide · Units to send · Has enough · Needs data · To do). */
function RestockAllBones() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Bone className="h-7 w-48 rounded-full" />
          <Bone className="h-3.5 w-96 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Bone className="h-8 w-40 rounded-full" />
          <Bone className="h-8 w-44 rounded-full" />
        </div>
      </div>
      <div className={cn(CARD, 'overflow-hidden')}>
        <div className="flex items-center gap-6 border-b border-border px-6 py-3.5">
          <Bone className="h-2.5 w-16" />
          <Bone className="ml-auto h-2.5 w-16" />
          <Bone className="h-2.5 w-20 max-md:hidden" />
          <Bone className="h-2.5 w-20 max-md:hidden" />
          <Bone className="h-2.5 w-20 max-md:hidden" />
          <Bone className="h-2.5 w-24" />
        </div>
        {Array.from({length: 5}, (_, i) => (
          <div key={i} className="flex h-[3.3rem] items-center gap-6 border-b border-border/50 px-6 last:border-b-0">
            <Bone className="h-3.5 w-44" />
            <Bone className="ml-auto h-4 w-8" />
            <Bone className="h-3.5 w-14 max-md:hidden" />
            <Bone className="h-3.5 w-12 max-md:hidden" />
            <Bone className="h-3.5 w-12 max-md:hidden" />
            <Bone className="h-7 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** One store's lines (Dec 10, drawn from the page): All stores, the store's name, its two pills and the Approve
 *  button, then the lines card with the To decide · Decided · All filter and the product rows. */
function RestockStoreBones() {
  return (
    <div className="flex flex-col gap-6">
      <Bone className="h-3.5 w-24" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <Bone className="h-7 w-56" />
          <div className="flex flex-wrap items-center gap-2">
            <Bone className="h-8 w-40 rounded-full" />
            <Bone className="h-8 w-36 rounded-full" />
          </div>
        </div>
        <Bone className="h-9 w-52 rounded-full" />
      </div>
      <div className={cn(CARD, 'overflow-hidden rounded-2xl')}>
        <div className="px-6 pt-5 pb-4">
          <Bone className="h-9 w-72 rounded-full" />
        </div>
        <div className="flex items-center gap-6 border-b border-border px-6 py-3">
          <Bone className="h-2.5 w-16" />
          <Bone className="ml-auto h-2.5 w-24 max-md:hidden" />
          <Bone className="h-2.5 w-14 max-md:hidden" />
          <Bone className="h-2.5 w-12 max-md:hidden" />
          <Bone className="h-2.5 w-10" />
          <Bone className="h-2.5 w-16" />
        </div>
        {Array.from({length: 6}, (_, r) => (
          <div key={r} className="flex h-[4.1rem] items-center gap-6 border-b border-border/60 px-6 last:border-b-0">
            <Bone className={cn('h-3.5', r % 3 === 1 ? 'w-52' : r % 3 === 2 ? 'w-80' : 'w-64')} />
            <div className="ml-auto flex flex-col items-end gap-1.5 max-md:hidden">
              <Bone className="h-3.5 w-6" />
              <Bone className="h-2.5 w-14" />
            </div>
            <Bone className="h-3.5 w-6 max-md:hidden" />
            <Bone className="h-3.5 w-6 max-md:hidden" />
            <Bone className="h-7 w-10 rounded-md" />
            <Bone className="h-7 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Restock, while a store's lines (or All stores) load in place under the same header. */
export function RestockViewSkeleton({store}: {store: boolean}) {
  return (
    <Shell label={store ? "the store's lines" : 'all stores'} className="flex flex-col gap-6">
      {store ? <RestockStoreBones /> : <RestockAllBones />}
    </Shell>
  );
}

/** A product's page (Dec 9 redesign): back, name and its line, the store picker on the right,
 *  the answer card (pill, sentence, button, three facts), then the chart card. */
export function ProductSkeleton() {
  return (
    <Shell label="product" className={GL_PAGE}>
      <div className="flex flex-col gap-2">
        <Bone className="h-3 w-20" />
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-2.5">
            <Bone className="h-8 w-72 max-w-full" />
            <Bone className="h-3.5 w-48" />
          </div>
          <Bone className="h-8 w-64 rounded-lg max-md:w-full" />
        </div>
      </div>
      <div className={cn(CARD, 'flex flex-col gap-5 rounded-2xl px-5 py-5 md:h-[19.5rem] md:px-9 md:pt-8')}>
        <div className="flex flex-col gap-5 md:flex-row md:justify-between">
          <div className="flex flex-col gap-3">
            <Bone className="h-3 w-20" />
            <Bone className="h-8 w-80 max-w-full" />
            <Bone className="h-3.5 w-[34rem] max-w-full" />
            <Bone className="h-3.5 w-40" />
          </div>
          <Bone className="h-12 w-60 rounded-xl max-md:w-full" />
        </div>
        <div className="mt-auto grid grid-cols-3 border-t border-border pt-5">
          {Array.from({length: 3}, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Bone className="h-3 w-20" />
              <Bone className="h-6 w-14" />
              <Bone className="h-3 w-32 max-md:hidden" />
            </div>
          ))}
        </div>
      </div>
      <div className={cn(CARD, 'flex h-[26rem] flex-col gap-4 p-6 max-md:h-[19rem]')}>
        <div className="flex justify-between">
          <Bone className="h-5 w-[30rem] max-w-[60%]" />
          <Bone className="h-7 w-44 rounded-full max-md:hidden" />
        </div>
        <Bone className="mt-2 w-full flex-1 rounded-lg" />
      </div>
    </Shell>
  );
}

/** The shared page header's skeleton (Dec 10 page anatomy): icon tile, title and subtitle, an action, a row of pills. */
function PageHead({title = 'w-28', sub = 'w-72', right, pills}: {title?: string; sub?: string; right?: ReactNode; pills?: number[]}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Bone className="size-11 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Bone className={cn('h-6', title)} />
            <Bone className={cn('h-3', sub)} />
          </div>
        </div>
        {right}
      </div>
      {pills && (
        <div className="flex flex-wrap items-center gap-2">
          {pills.map((w, i) => (
            <Bone key={i} className="h-8 rounded-full" style={{width: w}} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Stores (Dec 10 page anatomy): header with the month, the figure pills, the leaderboard. */
export function StoresSkeleton() {
  return (
    <Shell label="stores" className={GL_PAGE}>
      <PageHead sub="w-96" right={<Bone className="h-9 w-40 rounded-md" />} pills={[90, 130, 90, 130]} />
      <TableCard rows={11} cols={['w-48', 'w-16', 'w-14', 'w-20', 'w-20', 'w-10', 'w-12']} />
    </Shell>
  );
}

/** BAs: totals on the right, the "need a BA" note, the tabs, the three tag tiles, the scorecard. */
export function BasSkeleton() {
  // Page anatomy (Dec 10): icon header + Set BAs, one row of pills, the tabs, the month and tag pills, the table.
  return (
    <Shell label="BAs" className={GL_PAGE}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Bone className="size-11 rounded-xl" />
            <div className="flex flex-col gap-2">
              <Bone className="h-6 w-20" />
              <Bone className="h-3 w-72" />
            </div>
          </div>
          {button('w-28')}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[80, 70, 150].map((w, i) => (
            <Bone key={i} className="h-8 rounded-full" style={{width: w}} />
          ))}
        </div>
      </div>
      <div className="flex gap-6 border-b border-border pb-3">
        <Bone className="h-4 w-24" />
        <Bone className="h-4 w-20" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Bone className="h-9 w-36 rounded-lg" />
        {[110, 90, 80].map((w, i) => (
          <Bone key={i} className="h-8 rounded-full" style={{width: w}} />
        ))}
      </div>
      <TableCard rows={5} toolbar={false} cols={['w-48', 'w-20', 'w-10', 'w-40', 'w-24']} />
    </Shell>
  );
}

/** SKU linking: the four queue tiles and the breakdown, recent activity on the right. */
export function SkusSkeleton() {
  return (
    <Shell label="SKU linking" className={GL_PAGE}>
      <Head title="w-36" sub={['w-80']} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({length: 5}, (_, i) => (
              <div key={i} className={cn(CARD, 'flex h-[9.25rem] flex-col justify-center gap-3 px-5')}>
                <Bone className="h-8 w-14" />
                <Bone className="h-4 w-32" />
                <Bone className="h-3 w-36" />
              </div>
            ))}
          </div>
          <TableCard rows={7} toolbar={false} cols={['w-56', 'w-12', 'w-12']} tall />
        </div>
        <div className={cn(CARD, 'flex flex-col gap-5 p-5 max-lg:hidden')}>
          <Bone className="h-4 w-32" />
          {Array.from({length: 6}, (_, i) => (
            <div key={i} className="flex gap-3">
              <Bone className="size-6 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Bone className="h-3 w-full" />
                <Bone className="h-3 w-3/4" />
                <Bone className="h-2.5 w-24" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

// ─── Dec 3 UI/UX laws audit (15 · Doherty): routes that borrowed a parent's skeleton ───────────────

/** Store health (Dec 10 page anatomy): header with Upload forms, the figure pills, the stores table. */
export function HealthSkeleton() {
  return (
    <Shell label="store health" className={GL_PAGE}>
      <PageHead title="w-44" sub="w-56" right={button('w-36')} pills={[170, 130, 100, 140, 140]} />
      <TableCard rows={6} toolbar={false} cols={['w-48', 'w-10', 'w-12', 'w-12', 'w-16', 'w-12', 'w-24']} />
    </Shell>
  );
}

/** Orders (Dec 9 first-glance P3): icon header and search, the step strip, the status filter, one list of orders. */
export function OrdersSkeleton() {
  return (
    <Shell label="orders" className={GL_PAGE}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Bone className="size-11 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Bone className="h-6 w-28" />
            <Bone className="h-3 w-72" />
          </div>
        </div>
        <Bone className="h-9 w-60 rounded-lg" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {[168, 168, 168, 168, 168].map((w, i) => (
          <Bone key={`${w}-${i}`} className="h-8 rounded-full" style={{width: w}} />
        ))}
      </div>
      <Bone className="h-9 w-[34rem] max-w-full rounded-full" />
      <TableCard rows={4} toolbar={false} cols={['w-40', 'w-20', 'w-10', 'w-16', 'w-24', 'w-28']} tall />
    </Shell>
  );
}

/** One purchase order: breadcrumb and print, the paper form card with its header and lines. */
export function PurchaseOrderSkeleton() {
  return (
    <Shell label="purchase order" className={GL_PAGE}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Bone className="h-3.5 w-64" />
        <div className="flex items-center gap-3">
          <Bone className="h-3.5 w-40" />
          {button('w-20')}
        </div>
      </div>
      <div className={cn(CARD, 'flex flex-col gap-5 p-6')}>
        <div className="flex flex-col items-center gap-2">
          <Bone className="h-3 w-40" />
          <Bone className="h-5 w-56" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Bone className="h-12" />
          <Bone className="h-12" />
        </div>
        {Array.from({length: 10}, (_, i) => (
          <div key={i} className="flex items-center gap-6">
            <Bone className="h-4 w-8" />
            <Bone className={cn('h-3.5', i % 3 === 1 ? 'w-48' : 'w-64')} />
            <Bone className="ml-auto h-3.5 w-16" />
            <Bone className="h-3.5 w-14 max-md:hidden" />
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** All forms: breadcrumb, the summary line and store pills, then groups of form cards. */
export function AllFormsSkeleton() {
  return (
    <Shell label="all forms" className={GL_PAGE}>
      <Bone className="h-3.5 w-36" />
      <div className="flex flex-col gap-2.5">
        <Bone className="h-3.5 w-80 max-w-full" />
        <div className="flex flex-wrap gap-2">
          {['w-16', 'w-32', 'w-40', 'w-28', 'w-36'].map((w, i) => (
            <Bone key={i} className={cn('h-8 rounded-full', w)} />
          ))}
        </div>
      </div>
      {[0, 1].map((g) => (
        <div key={g} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Bone className="h-4 w-40" />
            {g === 0 && <Bone className="h-3 w-96 max-w-full" />}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({length: 3}, (_, i) => (
              <div key={i} className={cn('flex h-[13.5rem] flex-col gap-3.5 rounded-2xl border border-border bg-card p-5')}>
                <Bone className="h-4 w-48" />
                <Bone className="h-3 w-36" />
                <Bone className="mt-1 h-3 w-full" />
                <Bone className="h-9 w-full rounded-xl" />
                <Bone className="mt-auto h-9 w-full rounded-xl" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Shell>
  );
}

/** SKU linking activity: back link, title, search, then entries grouped by day. */
export function SkuActivitySkeleton() {
  return (
    <Shell label="SKU linking activity" className={GL_PAGE}>
      <Head back title="w-32" sub={['w-[28rem] max-w-full']} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Bone className="h-9 w-80 max-w-full rounded-md" />
        <Bone className="h-3 w-24" />
      </div>
      {[0, 1].map((d) => (
        <div key={d} className="flex flex-col gap-2">
          <Bone className="h-3 w-28" />
          {Array.from({length: d ? 3 : 5}, (_, i) => (
            <div key={i} className="flex items-start gap-3 py-2">
              <Bone className="size-6 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Bone className={cn('h-3.5', i % 2 ? 'w-2/3' : 'w-1/2')} />
                <Bone className="h-2.5 w-32" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </Shell>
  );
}

/** Restock, the clicked tab's content while it loads under the same title and tabs (Dec 9: tabs
 *  switch with a skeleton at once). Drawn from each tab's real layout. */
export function RestockTabBodySkeleton({tab}: {tab: 'run' | 'inputs' | 'hits'}) {
  if (tab === 'run') {
    return (
      <Shell label="the run" className="flex flex-col gap-6">
        <RestockAllBones />
      </Shell>
    );
  }
  if (tab === 'inputs') {
    return (
      <Shell label="the inputs" className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <Bone className="h-8 w-44 rounded-lg" />
          <Bone className="h-3 w-16" />
          <Bone className="h-8 w-32 rounded-lg" />
        </div>
        <div className={cn(CARD, 'grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-10')}>
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline gap-3">
              <Bone className="h-9 w-20" />
              <Bone className="h-3.5 w-72 max-w-full" />
            </div>
            <Bone className="h-3 w-full rounded-full" />
            <div className="flex gap-4">
              <Bone className="h-3 w-24" />
              <Bone className="h-3 w-28" />
            </div>
          </div>
          <div className="flex gap-6 lg:border-l lg:border-border lg:pl-6">
            {Array.from({length: 2}, (_, i) => (
              <div key={i} className="flex flex-col gap-2 px-2">
                <Bone className="h-2.5 w-20" />
                <Bone className="h-6 w-14" />
                <Bone className="h-3 w-24" />
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex justify-between">
            <Bone className="h-4 w-36" />
            <Bone className="h-3 w-28" />
          </div>
          <div className="flex h-24 items-end gap-1.5 overflow-hidden">
            {[70, 45, 40, 50, 38, 42, 48, 36, 34, 40, 12, 12, 45, 40, 50].map((h, i) => (
              <Bone key={i} className={cn('min-w-0 flex-1 rounded-[3px]', i === 12 && 'ml-2')} style={{height: `${h}%`}} />
            ))}
          </div>
        </div>
        <TableCard rows={8} cols={['w-48', 'w-24', 'w-16', 'w-16']} />
      </Shell>
    );
  }
  return (
    <Shell label="hit or miss" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Bone className="h-9 w-64 rounded-full" />
        <Bone className="h-8 w-32 rounded-lg" />
        <Bone className="h-8 w-44 rounded-lg" />
        <Bone className="ml-auto h-3 w-32" />
      </div>
      <div className={cn(CARD, 'grid gap-6 p-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-12')}>
        <div className="flex flex-col gap-2.5">
          <Bone className="h-2.5 w-16" />
          <Bone className="h-14 w-32" />
          <Bone className="h-3.5 w-48" />
          <Bone className="h-5 w-36 rounded-full" />
        </div>
        <div className="flex flex-col justify-center gap-4">
          <Bone className="h-3 w-44" />
          <Bone className="h-3 w-full rounded-full" />
          <Bone className="h-3 w-72 max-w-full" />
          <Bone className="mt-2 h-3 w-40" />
          <Bone className="h-2.5 w-2/3 rounded-full" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className={cn(CARD, 'flex h-72 flex-col gap-4 p-4')}>
          <div className="flex justify-between">
            <Bone className="h-4 w-24" />
            <Bone className="h-8 w-44 rounded-full" />
          </div>
          <Bone className="flex-1 rounded-lg" />
        </div>
        <div className={cn(CARD, 'flex flex-col gap-4 p-4')}>
          <Bone className="h-4 w-16" />
          {Array.from({length: 3}, (_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Bone className="h-3.5 w-28" />
              <Bone className="ml-auto h-2 w-24 rounded-full" />
              <Bone className="h-3.5 w-8" />
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

/** The title row's action button (Make run, Restock settings) while another tab loads. */
export function RestockActionBone() {
  return <Bone className="h-9 w-36 rounded-lg" />;
}

/** Zoomy's product page (Dec 14 redesign): back, name and meta, the answer card (pill, sentence, line, four
 *  figures), then the chart beside "Where the stock is" and "Stock history". */
export function ZoomyProductSkeleton() {
  return (
    <Shell label="product" className={GL_PAGE}>
      <div className="flex flex-col gap-2">
        <Bone className="h-3 w-20" />
        <Bone className="h-8 w-80 max-w-full" />
        <Bone className="h-3.5 w-72 max-w-full" />
      </div>
      <div className={cn(CARD, 'flex flex-col gap-3 rounded-2xl px-5 py-5 md:h-[17.5rem] md:px-9 md:pt-8')}>
        <Bone className="h-3 w-20" />
        <Bone className="h-8 w-[30rem] max-w-full" />
        <Bone className="h-3.5 w-56" />
        <div className="mt-auto grid grid-cols-2 gap-y-5 border-t border-border pt-5 md:grid-cols-4">
          {Array.from({length: 4}, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Bone className="h-3 w-20" />
              <Bone className="h-6 w-14" />
              <Bone className="h-3 w-32" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className={cn(CARD, 'flex h-[34rem] flex-col gap-4 p-6 max-md:h-[19rem]')}>
          <div className="flex justify-between">
            <Bone className="h-5 w-72 max-w-[60%]" />
            <Bone className="h-7 w-44 rounded-full max-md:hidden" />
          </div>
          <Bone className="mt-2 w-full flex-1 rounded-lg" />
        </div>
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-1">
          <div className={cn(CARD, 'flex h-56 flex-col gap-4 p-5')}>
            <Bone className="h-4 w-40" />
            {Array.from({length: 3}, (_, i) => <Bone key={i} className="h-7 w-full" />)}
          </div>
          <div className={cn(CARD, 'flex h-48 flex-col gap-4 p-5')}>
            <Bone className="h-4 w-32" />
            {Array.from({length: 3}, (_, i) => <Bone key={i} className="h-8 w-full" />)}
          </div>
        </div>
      </div>
    </Shell>
  );
}
