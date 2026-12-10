'use client';

// All flags (Flags hub, Nov 26; To do and Handled, Nov 30): every check, reader and reviewer
// flag for the company. Plans: knowledge/tasks/2026-11-26-nichido-flags-hub.md,
// knowledge/tasks/2026-11-30-flags-todo-handled.md.
//
// - One switch, To do or Handled (Hick's law). To do opens first: what still needs a look on
//   pages in review. A committed page hands its flags to Handled (owner, Nov 30); Coop's checks
//   are raised on committed counts, so they live in Handled and on the BA scorecard.
// - Categories named for the job (Prices to pick, Counts don't add up, ...), each with a color
//   rail and one square tile per kind. Prices to pick is the only tinted one (Von Restorff), and
//   Worth knowing (notes) starts collapsed.
// - A tile opens in place (same page): `?kind=<kind>` is pushed, so the browser's Back returns
//   to the tiles with the scroll kept and the tile marked (useDrillIn). The view (?status=) and
//   the page number (?p=) sit in the URL too (replace, not push).
// - Rows are one compact line on desktop: product and why, store and page, BA, actions. Checks
//   take a remark, never a clear: they always count against the BA (Oct 26).
// - Filters live in the URL (replaceState, no server round trip per keystroke); the CSV takes
//   the same filters and view.

import {useCallback, useEffect, useMemo, useRef, useState, useTransition} from 'react';
import type {ReactElement, ReactNode} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {useRouter, useSearchParams} from 'next/navigation';
import {PreviewCard} from '@base-ui/react/preview-card';
import {Tooltip} from '@base-ui/react/tooltip';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calculator,
  ChevronDown,
  Check,
  CircleCheck,
  Columns3,
  Download,
  EyeOff,
  Flag,
  ListPlus,
  PackageX,
  PenLine,
  Search,
  Sigma,
  StickyNote,
  Tag,
  TriangleAlert,
  type LucideIcon,
  X,
} from 'lucide-react';
import {cn} from '@/lib/utils';
import {FilterSelect, type FilterOption} from '@/components/ui/filter-select';
import {Button} from '@/components/ui/button';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {keptId, useDrillIn, useReturnTrip} from '@/components/analyst/back-nav';
import {LEAVE_MS, leaveRow, reducedMotion, rowWorking, useLeaving, workMinimum} from '@/components/analyst/leaving';
import {RowProgress} from '@/components/analyst/row-progress';
import {ClearedState} from '@/components/analyst/cleared-state';
import {FLAG_SOURCES, SOURCE_LABEL, filterLines, handledHow, type FlagFilter, type FlagLine} from '@/src/goldline-flag-lines';
import type {FlagLinesData} from '@/src/goldline-flag-lines-data';
import {
  CATEGORY,
  HUB_CATEGORIES,
  categoryOfKind,
  clearableIds,
  hubTiles,
  isTileKey,
  kindMeta,
  lineMeta,
  linesIn,
  meaningOf,
  pageOf,
  parseHubView,
  sampleLine,
  tileKeyOf,
  tileLines,
  todoCounts,
  type FlagMeta,
  type FlagTone,
  type HubCategory,
  type HubTile,
  type HubView,
} from '@/src/goldline-flag-hub';
import {titleName} from '@/src/goldline-ui';
import {peso} from '@/src/band-prices';
import {remarkFlagAction} from '@/app/flags/actions';
import {clearMarkAction, reopenMarkAction, setMarksAction} from '@/app/uploads/review-marks-actions';
import {setBandPriceAction} from '@/app/uploads/actions';
import {explain} from '@/components/analyst/goldline-flags';
import type {FlagRow} from '@/src/goldline-flags-data';

const EASE = 'ease-[cubic-bezier(0.23,1,0.32,1)]';

const ICON: Record<string, LucideIcon> = {
  'check:unreadable': PenLine,
  'check:row_math': Calculator,
  'check:zero_or_below': TriangleAlert,
  'check:sales_gap': ArrowLeftRight,
  'mark:illegible': EyeOff,
  'mark:note': StickyNote,
  'mark:damage': PackageX,
  'mark:column_changed': Columns3,
  'mark:added_row': ListPlus,
  'mark:price': Tag,
  'mark:total': Sigma,
  'mark:other': Flag,
};
const iconFor = (kind: string | null) => (kind ? (ICON[kind] ?? Flag) : CircleCheck);

// One color per kind of flag (kindMeta), the same on its tile, its list header and every row.
// Info is a slate blue set on the hub's root (--flag-info), so it never reads as the brand green.
const TONE: Record<FlagTone, string> = {
  crit: 'var(--status-crit)',
  warn: 'var(--status-warn)',
  info: 'var(--flag-info)',
  good: 'var(--status-good)',
  neutral: 'var(--muted-foreground)',
};
/** Text on a tint: mixed toward the foreground so it clears AA in both themes. */
const toneInk = (t: FlagTone) => (t === 'neutral' ? 'var(--muted-foreground)' : `color-mix(in oklab, ${TONE[t]} 72%, var(--foreground))`);
const toneBg = (t: FlagTone, pct = 14) => `color-mix(in oklab, ${TONE[t]} ${pct}%, transparent)`;

/** The kind's icon on a tile of its color. */
function IconChip({kind, tone, size = 'md'}: {kind: string | null; tone: FlagTone; size?: 'md' | 'lg'}) {
  const Icon = iconFor(kind);
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center', size === 'lg' ? 'size-11 rounded-xl' : 'size-9 rounded-xl')}
      style={{background: toneBg(tone, tone === 'neutral' ? 10 : 15), color: tone === 'neutral' ? 'var(--muted-foreground)' : TONE[tone]}}
    >
      <Icon aria-hidden className={size === 'lg' ? 'size-5' : 'size-4'} />
    </span>
  );
}

/** What to do next, as a pill filled in the kind's color so each job reads at a glance and the
 *  odd one out stands out; the words carry the meaning. Handled stays a quiet green tint: it is
 *  done, not a job. */
function TodoPill({meta, className}: {meta: FlagMeta; className?: string}) {
  const done = meta.tone === 'good';
  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] leading-4 font-medium whitespace-nowrap', !done && 'text-background', className)}
      style={done ? {color: toneInk(meta.tone), background: toneBg(meta.tone, 13)} : {background: TONE[meta.tone]}}
    >
      {done && <span aria-hidden className="size-1.5 rounded-full" style={{background: TONE[meta.tone]}} />}
      {meta.todo}
    </span>
  );
}

const monthName = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'});
};
const monthShort = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
};
const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;


const VIEW_LABEL: Record<HubView, string> = {todo: 'To do', handled: 'Handled'};

/** The hub's URL: view, filters, plus the open tile and page when there is one. */
function hubUrl(f: FlagFilter, view: HubView, kind: string | null, page: number): string {
  const sp = new URLSearchParams();
  if (view === 'handled') sp.set('status', 'handled');
  if (f.store) sp.set('store', f.store);
  if (f.month) sp.set('month', f.month);
  if (f.source) sp.set('source', f.source);
  if (f.q) sp.set('q', f.q);
  if (kind) sp.set('kind', kind);
  if (kind && page > 1) sp.set('p', String(page));
  const q = sp.toString();
  return `/flags${q ? `?${q}` : ''}`;
}

type Toast = {id: number; text: string; undo?: () => void};
type Act = {
  clear: (l: FlagLine) => void;
  reopen: (l: FlagLine) => void;
  /** Reopen from the Handled list (Dec 10): the row shows working → "Back in To do" → leaves, with Undo. */
  reopenRow: (l: FlagLine) => void;
  clearAll: (lines: FlagLine[]) => void;
  price: (l: FlagLine, price: number) => void;
  remark: (l: FlagLine, remark: string) => Promise<string | null>;
};

export function FlagsHub({
  data,
  initial,
  company,
  canEdit,
  endMoments = false,
}: {
  data: FlagLinesData;
  initial: FlagFilter;
  company: string;
  canEdit: boolean;
  /** Peak-end plan P1 (GOLDLINE_END_MOMENTS_COMPANIES): designed "cleared" states. */
  endMoments?: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [f, setF] = useState<FlagFilter>({...initial, open: 'all'});
  const [openParam, openTile, closeTile] = useDrillIn('kind');
  // Coming back from a page opened here (our Back link or the browser's): scroll and the row
  // come back, the row marked. `leave` remembers them, with the tile's name for the Back label.
  const {leave} = useReturnTrip('flags');
  const tileKey = isTileKey(openParam) ? openParam : null;
  // The view lives in the URL, so Back and a shared link land on the same one.
  const view = parseHubView(params.get('status'));
  const page = Math.max(1, Number(params.get('p')) || 1);
  // Lines on their way out (fading) and gone (removed until the server agrees).
  const {leaving, gone, working, landed, begin, end, land, remove, restore, reset: forgetRemovals} = useLeaving();
  const [toast, setToast] = useState<Toast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  // Filters write the URL in place, keeping the view and the open tile; a new filter starts at
  // page 1. Only when they differ from the URL's, so a deep link's page (and a Back) is kept.
  useEffect(() => {
    const cur = new URLSearchParams(window.location.search);
    const want: Record<string, string> = {store: f.store ?? '', month: f.month ?? '', source: f.source ?? '', q: f.q};
    if (Object.entries(want).every(([k, v]) => (cur.get(k) ?? '') === v)) return;
    window.history.replaceState(null, '', hubUrl(f, parseHubView(cur.get('status')), cur.get('kind'), 1));
  }, [f]);

  // A server refresh brings lines back in their real state; forget the local removals.
  useEffect(() => forgetRemovals(), [data, forgetRemovals]);

  const setPage = useCallback(
    (p: number) => {
      window.history.replaceState(null, '', hubUrl(f, view, tileKey, p));
      top.current?.scrollIntoView({block: 'start', behavior: 'instant'});
    },
    [f, view, tileKey],
  );
  const setView = (v: HubView) => {
    if (v !== view) window.history.replaceState(null, '', hubUrl(f, v, tileKey, 1));
  };
  const open = (key: string) => {
    openTile(key);
    window.scrollTo({top: 0, behavior: 'instant'});
  };

  const filtered = useMemo(() => filterLines(data.lines, f).filter((l) => !gone.has(l.key)), [data.lines, f, gone]);
  const byView = useMemo(() => ({todo: linesIn(filtered, 'todo'), handled: linesIn(filtered, 'handled')}), [filtered]);
  const inView = byView[view];
  const tiles = useMemo(() => hubTiles(inView), [inView]);
  const tile = tileKey ? (HUB_CATEGORIES.flatMap((c) => tiles[c]).find((t) => t.key === tileKey) ?? null) : null;
  const lines = useMemo(() => (tileKey ? tileLines(inView, tileKey) : []), [inView, tileKey]);
  // Cleared just now, here: To do (or the open tile) went from something to nothing while this
  // page was open, so its empty state can mark the moment. Arriving at an empty list stays calm.
  const todoLeft = byView.todo.length;
  const hadTodo = useRef(todoLeft > 0);
  const [clearedNow, setClearedNow] = useState(false);
  useEffect(() => {
    if (todoLeft > 0) {
      hadTodo.current = true;
      setClearedNow(false);
    } else if (hadTodo.current) setClearedNow(true);
  }, [todoLeft]);
  // One real flag per tile, for its hover card.
  const samples = useMemo(() => {
    const by = new Map<string, FlagLine[]>();
    for (const l of inView) {
      const k = tileKeyOf(l);
      const list = by.get(k);
      if (list) list.push(l);
      else by.set(k, [l]);
    }
    return new Map([...by].map(([k, ls]) => [k, sampleLine(ls, reasonOf)]));
  }, [inView]);

  const say = (text: string, undo?: () => void) => setToast({id: Date.now(), text, undo});
  const fail = (text: string) => {
    setError(text);
    setToast(null);
  };

  // Fresh data only once the row has finished leaving, so a fast refresh can't cut its fold short.
  const refreshAfterLeave = () => window.setTimeout(() => router.refresh(), reducedMotion() ? 0 : LEAVE_MS);

  const act: Act = {
    clear(l) {
      if (!l.id) return;
      setError(null);
      // Process, then leave (Nov 30): the row shows it's working until the server answers.
      const t0 = begin([l.key]);
      start(async () => {
        const res = await clearMarkAction({company, id: l.id as string});
        await workMinimum(t0);
        if (!res.ok) {
          end([l.key]);
          return fail(res.error);
        }
        await land([l.key], 'Cleared');
        remove([l.key]);
        say('Flag cleared, moved to Handled', () => act.reopen(l));
        refreshAfterLeave();
      });
    },
    reopen(l) {
      if (!l.id) return;
      setToast(null);
      restore([l.key]);
      start(async () => {
        // An answered band price: take the pick back too (Dec 1). Clearing the band's price
        // reopens its mark, so the line returns to To do with Use / Keep, as on the page.
        const res =
          l.pickedGroup && l.uploadId
            ? await setBandPriceAction({company, uploadId: l.uploadId, group: l.pickedGroup, price: null})
            : await reopenMarkAction({company, id: l.id as string});
        if (!res.ok) return fail(res.error);
        router.refresh();
      });
    },
    reopenRow(l) {
      if (!l.id) return;
      setError(null);
      const t0 = begin([l.key]);
      start(async () => {
        const res =
          l.pickedGroup && l.uploadId
            ? await setBandPriceAction({company, uploadId: l.uploadId, group: l.pickedGroup, price: null})
            : await reopenMarkAction({company, id: l.id as string});
        await workMinimum(t0);
        if (!res.ok) {
          end([l.key]);
          return fail(res.error);
        }
        await land([l.key], 'Back in To do');
        remove([l.key]);
        // A plain mark can be cleared again; a taken-back price pick is picked again on the page.
        say(
          'Moved back to To do',
          l.pickedGroup
            ? undefined
            : () => {
                setToast(null);
                restore([l.key]);
                start(async () => {
                  const back = await clearMarkAction({company, id: l.id as string});
                  if (!back.ok) return fail(back.error);
                  router.refresh();
                });
              },
        );
        refreshAfterLeave();
      });
    },
    clearAll(all) {
      const marks = all.filter((l) => l.open && l.source !== 'check' && l.id);
      const ids = clearableIds(marks);
      if (!ids.length) return;
      setError(null);
      const keys = marks.map((l) => l.key);
      const t0 = begin(keys);
      start(async () => {
        const res = await setMarksAction({company, ids, open: false});
        await workMinimum(t0);
        if (!res.ok) {
          end(keys);
          return fail(res.error);
        }
        await land(keys, 'Cleared');
        remove(keys);
        say(`${plural(res.count, 'flag')} cleared, moved to Handled`, () => {
          setToast(null);
          restore(marks.map((l) => l.key));
          start(async () => {
            const back = await setMarksAction({company, ids, open: true});
            if (!back.ok) return fail(back.error);
            router.refresh();
          });
        });
        refreshAfterLeave();
      });
    },
    price(l, price) {
      if (!l.uploadId || !l.band) return;
      setError(null);
      const band = l.band;
      const t0 = begin([l.key]);
      start(async () => {
        const res = await setBandPriceAction({company, uploadId: l.uploadId as string, group: band.group, price});
        await workMinimum(t0);
        if (!res.ok) {
          end([l.key]);
          return fail(res.error);
        }
        await land([l.key], `${peso(price)} kept`);
        remove([l.key]);
        say(`${peso(price)} kept for this form. Change it on the page before commit.`, () => {
          setToast(null);
          restore([l.key]);
          start(async () => {
            const back = await setBandPriceAction({company, uploadId: l.uploadId as string, group: band.group, price: null});
            if (!back.ok) return fail(back.error);
            router.refresh();
          });
        });
        refreshAfterLeave();
      });
    },
    async remark(l, remark) {
      if (!l.id) return 'That flag could not be found.';
      const res = await remarkFlagAction({company, id: l.id, remark});
      if (!res.ok) return res.error;
      say('Remark saved. The flag still counts against the BA.');
      router.refresh();
      return null;
    },
  };

  const filtersOn = Boolean(f.store || f.month || f.source || f.q);
  const reset = () => setF({store: null, month: null, source: null, open: 'all', q: ''});
  const csv = `status=${view}${(() => {
    const q = hubUrl(f, 'todo', null, 1).replace(/^\/flags\??/, '');
    return q ? `&${q}` : '';
  })()}`;

  if (!data.configured) return <p className="py-16 text-center text-sm text-muted-foreground">Connect the database to see flags.</p>;

  // Same rule as the drawer badge (Dec 1, owner): notes worth knowing need nothing, so neither
  // number counts them; Worth knowing keeps its own count in its folded section.
  const counts = todoCounts(filtered);
  const blocking = view === 'todo' ? counts.blocking : 0;

  return (
    <Tooltip.Provider delay={300} closeDelay={60}>
    <div ref={top} className="flex w-full min-w-0 max-w-[80rem] scroll-mt-24 flex-col gap-8 [--flag-info:#3d6a99] dark:[--flag-info:#8eb2d9]">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <ViewSwitch view={view} counts={{todo: counts.todo, handled: byView.handled.length}} onChange={setView} />
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {view === 'todo'
              ? blocking
                ? <><span className="font-medium" style={{color: toneInk('crit')}}>{plural(blocking, 'flag')} {blocking === 1 ? 'blocks' : 'block'} a commit.</span> Answer {blocking === 1 ? 'it' : 'them'} first.</>
                : 'Flags on pages still in review.'
              : 'Closed flags and flags on committed pages. Coop’s checks still count on the BA scorecard.'}
          </p>
        </div>
        <Filters data={data} f={f} setF={setF} filtersOn={filtersOn} reset={reset} csv={csv} />
      </div>

      {error && (
        <p role="alert" className="-mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {tileKey ? (
        <TileView
          tileKey={tileKey}
          tile={tile}
          view={view}
          lines={lines}
          page={page}
          setPage={setPage}
          onBack={closeTile}
          leave={leave}
          canEdit={canEdit}
          pending={pending}
          leaving={leaving}
          working={working}
          landed={landed}
          act={act}
          endMoments={endMoments}
        />
      ) : (
        <Overview tiles={tiles} samples={samples} view={view} total={inView.length} other={view === 'todo' ? byView.handled.length : counts.todo} blocking={blocking} filtersOn={filtersOn} reset={reset} onOpen={open} onView={setView} endMoments={endMoments} celebrate={clearedNow} />
      )}

      <ToastBar toast={toast} onDone={() => setToast(null)} />
    </div>
    </Tooltip.Provider>
  );
}

/** A short tooltip saying what a button does before it's pressed (Nov 30). The trigger is a span
 *  around the control, so any button or link works without forwarding a ref. */
function Hint({label, children}: {label: string; children: ReactElement}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={<span className="inline-flex" />}>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={8} collisionPadding={12} className="z-50">
          <Tooltip.Popup className="max-w-[17rem] origin-[var(--transform-origin)] rounded-lg bg-foreground px-2.5 py-1.5 text-xs leading-snug text-pretty text-background shadow-[0_8px_24px_-8px_rgb(0_0_0/0.45)] transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

const amount = (s: string) => s.replace(/[₱,\s]/g, '');

/** A flag's reason with its numbers lifted out of the grey (Nov 30, owner: "more colors so the
 *  users know what to actually do"). On a band price flag the BA's price wears the "Use" button's
 *  green and the printed price the "Keep" button's outline, so the sentence points at the button
 *  that answers it; every other number reads in full ink. */
function ReasonText({l, text}: {l: FlagLine; text: string}) {
  const offer = l.band?.offer ?? null;
  const printed = l.band?.printed ?? null;
  const parts = text.split(/(₱\s?[\d,]+(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\b)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p;
        const v = Number(amount(p));
        if (offer != null && p.startsWith('₱') && v === offer)
          return (
            <span key={i} className="rounded-[0.3rem] bg-primary/14 px-1 font-semibold text-primary tabular-nums">
              {p}
            </span>
          );
        if (printed != null && p.startsWith('₱') && v === printed)
          return (
            <span key={i} className="rounded-[0.3rem] px-1 font-medium text-foreground tabular-nums ring-1 ring-border ring-inset">
              {p}
            </span>
          );
        return (
          <span key={i} className="font-medium text-foreground tabular-nums">
            {p}
          </span>
        );
      })}
    </>
  );
}

// ------------------------------------------------------------------------------ View switch

/** To do or Handled: a two-part switch with a sliding marker (the views are a pair, not a
 *  list), each with its count. The marker moves on transform only; reduced motion snaps. */
function ViewSwitch({view, counts, onChange}: {view: HubView; counts: Record<HubView, number>; onChange: (v: HubView) => void}) {
  return (
    <div role="tablist" aria-label="Which flags" className="relative inline-grid grid-cols-2 rounded-full border border-border bg-muted/60 p-1">
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-background shadow-[0_1px_2px_color-mix(in_oklab,var(--foreground)_12%,transparent),0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)]',
          'transition-transform duration-200 motion-reduce:transition-none',
          EASE,
          view === 'handled' && 'translate-x-full',
        )}
      />
      {(['todo', 'handled'] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={view === v}
          onClick={() => onChange(v)}
          className={cn(
            'relative z-10 inline-flex h-8 min-w-[7.5rem] items-center justify-center gap-2 rounded-full px-4 text-sm font-medium outline-none transition-colors duration-150',
            'focus-visible:ring-3 focus-visible:ring-ring/40',
            view === v ? 'text-foreground' : 'text-muted-foreground pointer-fine:hover:text-foreground',
          )}
        >
          {VIEW_LABEL[v]}
          <span className={cn('text-xs tabular-nums', view === v ? 'text-muted-foreground' : 'text-muted-foreground/80')}>{fmt(counts[v])}</span>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------- Filters

function Filters({data, f, setF, filtersOn, reset, csv}: {data: FlagLinesData; f: FlagFilter; setF: (f: FlagFilter) => void; filtersOn: boolean; reset: () => void; csv: string}) {
  const monthOpts: Array<FilterOption<string>> = [{value: 'all', label: 'Every month'}, ...data.months.map((m) => ({value: m, label: monthName(m)}))];
  const storeOpts: Array<FilterOption<string>> = [{value: 'all', label: 'Every store'}, ...data.stores.map((s) => ({value: s.code, label: s.name ? `${titleName(s.name)} · ${s.code}` : s.code}))];
  const sourceOpts: Array<FilterOption<string>> = [{value: 'all', label: 'Checks and review flags'}, ...FLAG_SOURCES.map((s) => ({value: s, label: SOURCE_LABEL[s]}))];
  return (
    <div className="flex flex-wrap items-center gap-3">
      <FilterSelect label="Month" value={f.month ?? 'all'} defaultValue="all" options={monthOpts} onValueChange={(v) => setF({...f, month: v === 'all' ? null : v})} />
      <FilterSelect label="Store" value={f.store ?? 'all'} defaultValue="all" options={storeOpts} onValueChange={(v) => setF({...f, store: v === 'all' ? null : v})} />
      <FilterSelect label="Raised by" value={f.source ?? 'all'} defaultValue="all" options={sourceOpts} onValueChange={(v) => setF({...f, source: v === 'all' ? null : (v as FlagFilter['source'])})} />
      <label className="relative min-w-48 flex-1 sm:max-w-80">
        <span className="sr-only">Search flags</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={f.q}
          maxLength={80}
          onChange={(e) => setF({...f, q: e.target.value})}
          placeholder="Product, item code, BA or scan"
          className="h-8 w-full rounded-full border border-border bg-background pr-3 pl-8 text-xs outline-none transition-[border-color] duration-150 placeholder:text-muted-foreground pointer-fine:hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
        />
      </label>
      <div className="ml-auto flex items-center gap-4">
        {filtersOn && (
          <button type="button" onClick={reset} className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors duration-150 pointer-fine:hover:text-foreground pointer-fine:hover:underline">
            Clear filters
          </button>
        )}
        <a
          href={`/api/goldline/flag-lines-export${csv ? `?${csv}` : ''}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium transition-[border-color,scale] duration-150 active:scale-[0.97] pointer-fine:hover:border-foreground/25 motion-reduce:active:scale-100"
        >
          <Download aria-hidden className="size-3.5" /> Export CSV
        </a>
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------------- Overview

function Overview({
  tiles,
  samples,
  view,
  total,
  other,
  filtersOn,
  reset,
  onOpen,
  onView,
  blocking,
  endMoments = false,
  celebrate = false,
}: {
  tiles: Record<HubCategory, HubTile[]>;
  samples: Samples;
  view: HubView;
  total: number;
  other: number;
  filtersOn: boolean;
  reset: () => void;
  onOpen: (key: string) => void;
  onView: (v: HubView) => void;
  /** Lines in this view that block a commit (unanswered band prices on pages in review). */
  blocking: number;
  endMoments?: boolean;
  celebrate?: boolean;
}) {
  const [fyiOpen, setFyiOpen] = useState(false);
  const work = HUB_CATEGORIES.filter((c) => c !== 'fyi' && tiles[c].length > 0);
  const fyi = tiles.fyi;
  const fyiCount = fyi.reduce((s, t) => s + t.count, 0);

  if (!total && endMoments && view === 'todo' && !filtersOn) {
    return (
      <ClearedState
        title="Nothing needs you"
        celebrate={celebrate}
        body={celebrate ? 'That was the last one. Every flag is handled; new ones show up here when a page is read.' : 'Every flag is handled. New ones show up here when a page is read.'}
      >
        {other > 0 && (
          <Button size="sm" variant="outline" onClick={() => onView('handled')}>
            See handled ({fmt(other)})
          </Button>
        )}
        <Button size="sm" variant="ghost" render={<Link href="/uploads" />} nativeButton={false}>
          Go to uploads
        </Button>
      </ClearedState>
    );
  }
  if (!total) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        {view === 'todo' && <CircleCheck aria-hidden className="size-6 text-[var(--status-good)]" />}
        <p className="text-sm text-muted-foreground">
          {filtersOn ? (view === 'todo' ? 'Nothing to do in these filters.' : 'Nothing handled in these filters.') : view === 'todo' ? 'Nothing to do. Every flag is handled.' : 'Nothing handled yet. Flags move here once their page is committed.'}
        </p>
        <div className="flex gap-2">
          {other > 0 && (
            <Button size="sm" variant="outline" onClick={() => onView(view === 'todo' ? 'handled' : 'todo')}>
              See {VIEW_LABEL[view === 'todo' ? 'handled' : 'todo'].toLowerCase()} ({fmt(other)})
            </Button>
          )}
          {filtersOn && (
            <Button size="sm" variant="ghost" onClick={reset}>
              Clear filters
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-12">
      {view === 'todo' && work.length === 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl" style={{background: toneBg('good', 14), color: TONE.good}}>
            <CircleCheck aria-hidden className="size-4" />
          </span>
          <p className="text-sm">
            <span className="font-medium">Nothing to fix.</span> <span className="text-muted-foreground">Only notes worth knowing are left on pages in review.</span>
          </p>
        </div>
      )}
      {view === 'todo' && work.length > 0 && blocking === 0 && (
        <p className="-mb-4 flex items-center gap-2.5 text-sm text-muted-foreground">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-[var(--status-good)]" />
          Nothing blocks a commit. Every band price on pages in review is answered.
        </p>
      )}
      {work.length > 0 && (
        <div className="flex flex-col gap-12">
          {work.map((c) => (
            <CategorySection key={c} cat={c} tiles={tiles[c]} samples={samples} view={view} onOpen={onOpen} />
          ))}
        </div>
      )}
      {fyi.length > 0 &&
        (view === 'todo' ? (
          <section aria-labelledby="cat-fyi" className="flex flex-col border-t border-border pt-7">
            <button
              type="button"
              aria-expanded={fyiOpen}
              aria-controls="cat-fyi-tiles"
              onClick={() => setFyiOpen((v) => !v)}
              className="group/fyi flex w-full items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <span className={cn('inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-[rotate,color] duration-200 group-hover/fyi:text-foreground', EASE, fyiOpen ? 'rotate-0' : '-rotate-90')}>
                <ChevronDown aria-hidden className="size-4" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span id="cat-fyi" className="flex items-baseline gap-2.5 font-heading text-base font-semibold tracking-tight">
                  {CATEGORY.fyi.title}
                  <span className="font-sans text-sm font-normal text-muted-foreground tabular-nums">{fmt(fyiCount)}</span>
                </span>
                <span className="text-sm text-muted-foreground">{CATEGORY.fyi.hint}</span>
              </span>
            </button>
            <div id="cat-fyi-tiles" className={cn('grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none', EASE, fyiOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')} inert={!fyiOpen}>
              <div className="min-h-0 overflow-hidden">
                <TileGrid tiles={fyi} samples={samples} view={view} onOpen={onOpen} className="pt-5 pl-9" />
              </div>
            </div>
          </section>
        ) : (
          <CategorySection cat="fyi" tiles={fyi} samples={samples} view={view} onOpen={onOpen} />
        ))}
    </div>
  );
}

/** One category as a row: a color rail, its name, count and hint on the left, its tiles on the
 *  right (stacked on a phone). Rows stack top to bottom in the order of the work. */
function CategorySection({cat, tiles, samples, view, onOpen}: {cat: HubCategory; tiles: HubTile[]; samples: Samples; view: HubView; onOpen: (key: string) => void}) {
  const meta = CATEGORY[cat];
  const count = tiles.reduce((s, t) => s + t.count, 0);
  const blocking = tiles.reduce((s, t) => s + t.blocking, 0);
  const live = view === 'todo';
  return (
    <section aria-labelledby={`cat-${cat}`} className="relative grid grid-cols-1 gap-x-10 gap-y-4 pl-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <span aria-hidden className="absolute inset-y-0.5 left-0 w-[3px] rounded-full" style={{background: live && meta.tone !== 'neutral' ? toneBg(meta.tone, 75) : 'var(--border)'}} />
      <div className="flex flex-col gap-1.5 lg:pt-1">
        <h2 id={`cat-${cat}`} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-heading text-lg font-semibold tracking-tight">
          {live ? meta.title : meta.doneTitle}
          <span className="font-sans text-sm font-normal text-muted-foreground tabular-nums">{fmt(count)}</span>
        </h2>
        {live && blocking > 0 && (
          <span className="inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[0.6875rem] leading-4 font-medium" style={{color: toneInk('crit'), background: toneBg('crit', 13)}}>
            Blocks commit
          </span>
        )}
        <p className="max-w-[34rem] text-sm leading-relaxed text-pretty text-muted-foreground">{live ? meta.hint : meta.doneHint}</p>
      </div>
      <TileGrid tiles={tiles} samples={samples} view={view} onOpen={onOpen} />
    </section>
  );
}

function TileGrid({tiles, samples, view, onOpen, className}: {tiles: HubTile[]; samples: Samples; view: HubView; onOpen: (key: string) => void; className?: string}) {
  return (
    <ul className={cn('grid grid-cols-2 gap-4 sm:flex sm:flex-wrap', className)}>
      {tiles.map((t) => (
        // data-kept-tile + the card's radius: coming back marks it with the rounded tile ring, not
        // the square row tint (owner QA, Nov 30).
        <li key={t.key} data-kept-id={keptId(t.key)} data-kept-tile className="rounded-2xl sm:w-[11.5rem]">
          <TileButton t={t} sample={samples.get(t.key) ?? null} view={view} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

type Samples = Map<string, FlagLine | null>;

/** A square tile: the kind's icon, one big number, its name, and what to do (or Handled).
 *  Hovering it shows what the flag means and one real example from the owners' forms. */
function TileButton({t, sample, view, onOpen}: {t: HubTile; sample: FlagLine | null; view: HubView; onOpen: (key: string) => void}) {
  const handled = view === 'handled';
  const kind = kindMeta(t.key, {blocking: t.blocking > 0});
  const meta: FlagMeta = handled ? {tone: 'good', todo: 'Handled', cause: kind.cause} : kind;
  const loud = !handled && t.blocking > 0;
  const quiet = handled || t.category === 'fyi';
  const where = [t.stores ? plural(t.stores, 'store') : null, t.pages ? plural(t.pages, 'page') : null].filter(Boolean).join(' · ');
  return (
    <PreviewCard.Root>
    <PreviewCard.Trigger
      delay={350}
      closeDelay={100}
      render={<button type="button" />}
      data-row
      onClick={() => onOpen(t.key)}
      className={cn(
        'group/tile relative flex aspect-square w-full flex-col rounded-2xl border p-4.5 text-left outline-none',
        'transition-[border-color,background-color,box-shadow,translate,scale] duration-200',
        EASE,
        'pointer-fine:hover:-translate-y-0.5 pointer-fine:hover:shadow-[0_14px_32px_-18px_color-mix(in_oklab,var(--foreground)_35%,transparent)] active:translate-y-0 active:scale-[0.98] active:duration-100',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'motion-reduce:pointer-fine:hover:translate-y-0 motion-reduce:active:scale-100',
        loud
          ? 'border-[color-mix(in_oklab,var(--status-crit)_30%,transparent)] bg-[color-mix(in_oklab,var(--status-crit)_7%,var(--card))] pointer-fine:hover:border-[color-mix(in_oklab,var(--status-crit)_50%,transparent)]'
          : quiet
            ? 'border-border bg-transparent pointer-fine:hover:border-foreground/25 pointer-fine:hover:bg-card'
            : 'border-border bg-card pointer-fine:hover:border-foreground/25',
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <IconChip kind={t.key} tone={handled ? 'neutral' : kind.tone} />
        <ArrowUpRight
          aria-hidden
          className={cn('size-4 text-muted-foreground/60 transition-[translate,color] duration-200 group-hover/tile:translate-x-0.5 group-hover/tile:-translate-y-0.5 group-hover/tile:text-foreground motion-reduce:group-hover/tile:translate-0', EASE)}
        />
      </span>
      <span className={cn('mt-3 font-heading text-[2.25rem] leading-none font-semibold tracking-tight tabular-nums', quiet && 'text-foreground/70')}>{fmt(t.count)}</span>
      <span className="mt-auto flex min-w-0 flex-col gap-1">
        <span className="line-clamp-2 text-[0.8125rem] leading-snug font-medium text-balance">{t.label}</span>
        <TodoPill meta={meta} className="mt-0.5 self-start" />
      </span>
    </PreviewCard.Trigger>
    <PreviewCard.Portal>
      <PreviewCard.Positioner side="right" align="start" sideOffset={12} collisionPadding={16} className="z-50">
        <PreviewCard.Popup className="flex w-[19.5rem] origin-[var(--transform-origin)] flex-col gap-3 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-[0_16px_40px_-16px_rgb(0_0_0/0.5)] outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
          <FlagTip t={t} sample={sample} tone={handled ? 'good' : kind.tone} where={where} />
        </PreviewCard.Popup>
      </PreviewCard.Positioner>
    </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

/** The hover card: one plain sentence on what the flag means, then one real flag from the
 *  owners' forms (product, what was seen, where), then how many and where to click. Short on
 *  purpose: a glance, not a read. */
function FlagTip({t, sample, tone, where}: {t: HubTile; sample: FlagLine | null; tone: FlagTone; where: string}) {
  const reason = sample ? reasonOf(sample) : null;
  const place = sample
    ? [
        sample.storeName ? titleName(sample.storeName) : sample.storeCode ? `Store ${sample.storeCode}` : null,
        sample.page != null ? `Page ${sample.page}` : null,
        sample.ba ? titleName(sample.ba) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">What it means</p>
        <p className="text-sm leading-snug text-pretty">{meaningOf(t.key)}</p>
      </div>
      {sample && (
        <div className="relative flex flex-col gap-1 overflow-hidden rounded-lg bg-muted/50 py-2.5 pr-3 pl-3.5">
          <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full" style={{background: tone === 'neutral' ? 'var(--border)' : TONE[tone]}} />
          <p className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">Example from your forms</p>
          <p className="line-clamp-1 text-[0.8125rem] font-medium">{sample.product ?? sample.itemCode ?? 'Whole page'}</p>
          {reason && <p className="line-clamp-3 text-[0.8125rem] leading-snug text-foreground/85">{reason}</p>}
          {place && <p className="line-clamp-1 text-xs text-muted-foreground">{place}</p>}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {[plural(t.count, 'flag'), where].filter(Boolean).join(' · ')}. Click to see all.
      </p>
    </>
  );
}

// -------------------------------------------------------------------------------- Tile view

type ViewProps = {canEdit: boolean; pending: boolean; leaving: Set<string>; working: Set<string>; landed: Map<string, string>; act: Act};
type Leave = (rowId: string | null, href: string, label?: string | null) => void;

function TileView({
  tileKey,
  tile,
  view,
  lines,
  page,
  setPage,
  onBack,
  leave,
  endMoments = false,
  ...rest
}: {tileKey: string; tile: HubTile | null; view: HubView; lines: FlagLine[]; page: number; setPage: (p: number) => void; onBack: () => void; leave: Leave; endMoments?: boolean} & ViewProps) {
  const [confirm, setConfirm] = useState(false);
  // This tile emptied while it was open (the reviewer cleared its last flag): mark it.
  const hadLines = useRef(lines.length > 0);
  if (lines.length > 0) hadLines.current = true;
  const clearedHere = lines.length === 0 && hadLines.current;
  const [size, setSize] = usePageSize('flags-lines');
  const paged = pageOf(lines, page, size);
  const handled = view === 'handled';
  const cat = categoryOfKind(tileKey);
  const kind = kindMeta(tileKey, {blocking: (tile?.blocking ?? 0) > 0});
  const meta: FlagMeta = handled ? {tone: 'good', todo: 'Handled', cause: kind.cause} : kind;
  const label = tile?.label ?? lines[0]?.why ?? CATEGORY[cat].title;
  const ids = clearableIds(lines);
  const isCheck = tileKey.startsWith('check:');
  const note = handled
    ? isCheck
      ? 'Coop’s check on committed counts. Handled here, and it still counts against the BA on the scorecard. Add a remark if there is more to it.'
      : 'Cleared, answered, or on a committed page. Reopening a page brings its flags back to To do.'
    : `${CATEGORY[cat].hint}${isCheck ? ' Counts against the BA.' : ' Raised by the reader or a reviewer; never counts against the BA.'}`;

  return (
    <section aria-labelledby="tile-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-fit items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground outline-none transition-colors duration-150 pointer-fine:hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <ArrowLeft aria-hidden className="size-4" /> {VIEW_LABEL[view]}
        </button>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="flex min-w-0 items-start gap-4">
            <IconChip kind={tileKey} tone={handled ? 'neutral' : kind.tone} size="lg" />
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="text-xs font-medium text-muted-foreground">{handled ? CATEGORY[cat].doneTitle : CATEGORY[cat].title}</p>
              <h2 id="tile-title" className="flex flex-wrap items-baseline gap-x-3 font-heading text-xl font-semibold tracking-tight">
                {label}
                <span className="font-sans text-sm font-normal text-muted-foreground tabular-nums">
                  {[plural(lines.length, 'flag'), tile?.stores ? plural(tile.stores, 'store') : null, tile?.pages ? plural(tile.pages, 'page') : null].filter(Boolean).join(' · ')}
                </span>
              </h2>
              <p className="max-w-2xl text-sm text-pretty text-muted-foreground">{tile ? note : `Nothing ${handled ? 'handled' : 'to do'} here with these filters.`}</p>
              {tile && (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <TodoPill meta={meta} />
                  {meta.cause && (
                    <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[0.6875rem] leading-4 font-medium text-muted-foreground">
                      Scorecard: {meta.cause}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          {/* To do only, never on prices: clearing an unanswered price skips the decision it asks for. */}
          {rest.canEdit && !handled && cat !== 'prices' && ids.length > 1 && (
            <div className="flex items-center gap-2">
              {confirm ? (
                <>
                  <span className="text-xs text-muted-foreground">Clear {plural(ids.length, 'flag')}?</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={rest.pending}
                    onClick={() => {
                      setConfirm(false);
                      rest.act.clearAll(lines);
                    }}
                  >
                    Clear
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setConfirm(true)}>
                  Clear all {fmt(ids.length)}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {lines.length === 0 && endMoments && !handled ? (
        <div className="rounded-2xl border border-dashed border-border">
          <ClearedState
            compact
            celebrate={clearedHere}
            title={clearedHere ? `${label}: all clear` : 'All clear here'}
            body={clearedHere ? 'You handled every flag in this group. They are in Handled if you need them again.' : 'Every flag in this group is handled.'}
          >
            <Button size="sm" variant="outline" onClick={onBack}>
              Back to {VIEW_LABEL[view]}
            </Button>
          </ClearedState>
        </div>
      ) : lines.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <CircleCheck aria-hidden className="size-5 text-[var(--status-good)]" />
          <p className="text-sm text-muted-foreground">{handled ? 'Nothing here yet.' : 'All done here.'}</p>
          <Button size="sm" variant="outline" onClick={onBack}>
            Back to {VIEW_LABEL[view]}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* A table to screen readers (ARIA roles on the grid rows, so the leave and fold motion keeps
              working); the header row shows from md up. Table audit, Dec 3. */}
          <div role="table" aria-label={`${label}, ${handled ? 'handled' : 'to do'}`} className="overflow-hidden rounded-2xl border border-border bg-card">
            <div role="rowgroup" className="max-md:sr-only">
              <div role="row" className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,0.75fr)_13rem] gap-6 border-b border-border px-6 py-3 text-xs text-muted-foreground">
                <span role="columnheader">Product</span>
                <span role="columnheader">Store and page</span>
                <span role="columnheader">BA</span>
                <span role="columnheader">
                  <span className="sr-only">To do</span>
                </span>
              </div>
            </div>
            <ul role="rowgroup">
              {paged.rows.map((l) => (
                <Row key={l.key} l={l} listTodo={meta.todo} onOpen={(href) => leave(l.key, href, label)} {...rest} />
              ))}
            </ul>
          </div>
          <PagerBar
            page={paged.page}
            pageCount={paged.pageCount}
            total={lines.length}
            size={size}
            onPage={setPage}
            onSize={(n) => {
              setSize(n);
              setPage(1);
            }}
            noun={lines.length === 1 ? 'flag' : 'flags'}
            label="Flag pages"
          />
        </div>
      )}
    </section>
  );
}

/** What Coop saw for a check, or the reader's or reviewer's words for a mark. */
function reasonOf(l: FlagLine): string | null {
  if (l.source === 'check') return l.details && l.kind ? explain({kind: l.kind, details: l.details} as unknown as FlagRow) : null;
  if (!l.note) return null;
  return l.source === 'reviewer' ? `“${l.note}”` : l.note;
}

/** The page link: from the flag, to its product's row (the review page scrolls there, outlined). */
function pageHref(l: FlagLine): string {
  const q = new URLSearchParams({from: 'flags'});
  if (l.itemCode) q.set('item', l.itemCode);
  if (l.rowIndex != null) q.set('row', String(l.rowIndex));
  return `/uploads/${l.uploadId}?${q}`;
}

/** What "Open page" will do, in words. */
function openHint(l: FlagLine): string {
  const page = l.page != null ? (l.pageOf ? `page ${l.page} of ${l.pageOf}` : `page ${l.page}`) : 'the page';
  return l.itemCode ? `Opens ${page} and scrolls to ${l.product && l.product !== 'Whole page' ? l.product : l.itemCode}, outlined.` : `Opens ${page}.`;
}

function Row({l, listTodo, onOpen, canEdit, pending, leaving, working, landed, act}: {l: FlagLine; listTodo: string; onOpen: (href: string) => void} & ViewProps) {
  const [editing, setEditing] = useState(false);
  const out = leaving.has(l.key);
  const busy = working.has(l.key) && !out;
  const isCheck = l.source === 'check';
  const handled = handledHow(l) != null;
  const reason = reasonOf(l);
  const meta = lineMeta(l);
  const head = l.product ?? (l.itemCode ? l.itemCode : 'Whole page');
  const store = l.storeName ? titleName(l.storeName) : l.storeCode ? `Store ${l.storeCode}` : 'Store not known yet';
  // The page alone; the scan's name (often long, and cut mid-word) is in the hover title.
  const where = l.page != null ? (l.pageOf ? `Page ${l.page} of ${l.pageOf}` : `Page ${l.page}`) : (l.file ?? '');
  const whereTitle = [where, l.file].filter(Boolean).join(' · ');

  return (
    <li role="row" data-kept-id={keptId(l.key)} aria-busy={busy || undefined} className={cn(leaveRow(out), 'border-b border-border/70 last:border-b-0')}>
      <div className={cn('min-h-0 min-w-0 overflow-hidden', rowWorking(busy))}>
        <RowProgress on={busy} />
        <div className="grid grid-cols-1 gap-x-6 gap-y-2.5 px-5 py-4 transition-colors duration-150 pointer-fine:hover:bg-muted/40 sm:px-6 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,0.75fr)_13rem] md:items-center md:py-3.5">
          <div role="rowheader" className="flex min-w-0 flex-col gap-0.5">
            <p className={cn('truncate text-sm font-medium', handled && 'text-foreground/80')} title={head}>
              {head}
            </p>
            <div className="mt-0.5 flex min-w-0 items-start gap-2">
              {/* Only when it differs from the list's own job (the heading above already says it). */}
              {meta.todo !== listTodo && <TodoPill meta={meta} className="mt-px" />}
              {reason && (
                <p className="line-clamp-2 min-w-0 text-[0.8125rem] leading-snug text-muted-foreground">
                  <ReasonText l={l} text={reason} />
                </p>
              )}
            </div>
            {isCheck && l.note && <p className="truncate text-[0.8125rem] text-foreground/75">Remark: {l.note}</p>}
          </div>
          <div role="cell" className="flex min-w-0 flex-col gap-0.5">
            <p className="truncate text-sm" title={l.storeName ?? undefined}>
              {store}
            </p>
            {where && (
              <p className="truncate text-xs text-muted-foreground" title={whereTitle}>
                {where}
              </p>
            )}
          </div>
          <div role="cell" className="flex min-w-0 flex-col gap-0.5 max-md:flex-row max-md:gap-2">
            <p className="truncate text-sm max-md:text-xs max-md:text-muted-foreground">{l.ba ? titleName(l.ba) : <span className="text-muted-foreground">No BA read</span>}</p>
            {l.month && <p className="text-xs text-muted-foreground tabular-nums">{monthShort(l.month)}</p>}
          </div>
          <div role="cell" className="flex items-center gap-2 md:justify-end">
            {landed.has(l.key) ? (
              // Landed (Dec 10): what happened, at full strength, for a beat before the row leaves.
              <span role="status" className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap text-[var(--status-good)] duration-200 animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none" style={{background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}>
                <Check className="size-3.5" aria-hidden /> {landed.get(l.key)}
              </span>
            ) : (
              <Actions l={l} canEdit={canEdit} pending={pending} act={act} editing={editing} setEditing={setEditing} />
            )}
            {l.uploadId && (
              <Hint label={openHint(l)}>
                <Link
                  href={pageHref(l)}
                  onClick={() => onOpen(`/uploads/${l.uploadId}`)}
                  aria-label={openHint(l)}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-[background-color,color,scale] duration-150 pointer-fine:hover:bg-muted pointer-fine:hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.94] motion-reduce:active:scale-100"
                >
                  <ArrowUpRight aria-hidden className="size-4" />
                </Link>
              </Hint>
            )}
          </div>
        </div>
        {isCheck && <RemarkEditor open={editing} l={l} act={act} onClose={() => setEditing(false)} />}
      </div>
    </li>
  );
}

function Actions({l, canEdit, pending, act, editing, setEditing}: {l: FlagLine; canEdit: boolean; pending: boolean; act: Act; editing: boolean; setEditing: (v: boolean) => void}) {
  if (!canEdit) return null;
  if (l.source === 'check') {
    if (!l.open) return null;
    return (
      <Hint label="Add a note for the next person. The flag still counts against the BA.">
        <Button size="sm" variant="ghost" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {l.note ? 'Edit remark' : 'Remark'}
        </Button>
      </Hint>
    );
  }
  if (!l.open) {
    return (
      <Hint label={l.pickedGroup ? 'Moves this flag back to To do and takes back the price picked, so you can pick again.' : 'Moves this flag back to To do.'}>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => act.reopenRow(l)}>
          Reopen
        </Button>
      </Hint>
    );
  }
  // Open, but its page is committed (or set aside): handled by the commit, nothing to clear.
  if (handledHow(l)) return null;
  if (l.band) {
    const b = l.band;
    return (
      <span className="inline-flex items-center rounded-lg border border-border p-0.5">
        <Hint label={`Values this band at ${peso(b.offer)} a piece on this form, the price the BA wrote. The flag moves to Handled; you can still change it on the page before you commit.`}>
        <button
          type="button"
          disabled={pending}
          onClick={() => act.price(l, b.offer)}
          className="h-7 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground tabular-nums transition-[opacity,scale] duration-150 active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100"
        >
          Use {peso(b.offer)}
        </button>
        </Hint>
        <Hint label={`Values this band at the printed ${peso(b.printed)} a piece on this form. The flag moves to Handled; you can still change it on the page before you commit.`}>
        <button
          type="button"
          disabled={pending}
          onClick={() => act.price(l, b.printed)}
          className="h-7 rounded-md px-2.5 text-xs font-medium text-muted-foreground tabular-nums transition-[background-color,color,scale] duration-150 pointer-fine:hover:bg-muted pointer-fine:hover:text-foreground active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100"
        >
          Keep {peso(b.printed)}
        </button>
        </Hint>
      </span>
    );
  }
  return (
    <Hint label="Moves this flag to Handled. Nothing on the page changes, and you can undo it for a few seconds.">
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => act.clear(l)}>
        Clear
      </Button>
    </Hint>
  );
}

/** A remark on a check, inline under its row. It never changes the count. */
function RemarkEditor({open, l, act, onClose}: {open: boolean; l: FlagLine; act: Act; onClose: () => void}) {
  const [text, setText] = useState(l.note ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) ref.current?.focus();
  }, [open]);
  const save = () =>
    start(async () => {
      const e = await act.remark(l, text);
      setErr(e);
      if (!e) onClose();
    });
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows] duration-200 motion-reduce:transition-none', EASE, open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')} inert={!open}>
      <div className="min-h-0 overflow-hidden">
        <form
          className="flex flex-col gap-2 px-5 pb-4 sm:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={ref}
              value={text}
              maxLength={500}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && onClose()}
              placeholder="What you found, for the next person"
              aria-label="Remark"
              className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none transition-[border-color] duration-150 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
            />
            <Button size="sm" type="submit" disabled={saving || !text.trim()}>
              Save remark
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          </div>
          <p className={cn('text-xs', err ? 'text-destructive' : 'text-muted-foreground')}>{err ?? 'The flag still counts against the BA.'}</p>
        </form>
      </div>
    </div>
  );
}

/** One toast at a time, with Undo when the action can be taken back. Floats over the screen
 *  (bottom right on desktop, bottom centre above the phone tab bar), the same place and look as
 *  every other toast (ToastStack). Portalled to <body> (owner QA, Nov 30): rendered in the page,
 *  the animated page wrapper turned `fixed` into "bottom of the page", so a flag answered near the
 *  top of a long list confirmed itself out of sight, far below. */
function ToastBar({toast, onDone}: {toast: Toast | null; onDone: () => void}): ReactNode {
  const [shown, setShown] = useState<Toast | null>(toast);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (toast) setShown(toast);
    if (!toast) return;
    const t = window.setTimeout(onDone, 6000);
    return () => window.clearTimeout(t);
  }, [toast, onDone]);
  if (!mounted) return null;
  return createPortal(
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-50 flex justify-center md:inset-x-auto md:right-6 md:bottom-6 md:justify-end">
      <div
        role="status"
        className={cn(
          'flex w-full max-w-sm items-start gap-2.5 rounded-xl border border-border bg-popover px-3.5 py-3 text-sm text-popover-foreground shadow-lg',
          'transition-[opacity,translate] duration-200 motion-reduce:transition-opacity',
          EASE,
          toast ? 'pointer-events-auto translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
        )}
      >
        <CircleCheck className="mt-0.5 size-4 shrink-0 text-[var(--status-good)]" aria-hidden />
        <span className="min-w-0 flex-1">{shown?.text}</span>
        {shown?.undo && (
          <button
            type="button"
            onClick={shown.undo}
            className="-my-0.5 shrink-0 rounded-md px-2 py-0.5 font-medium text-[color:var(--primary)] transition-[background-color,transform] duration-150 ease-out hover:bg-muted active:scale-[0.97] motion-reduce:transition-none"
          >
            Undo
          </button>
        )}
        <button type="button" aria-label="Dismiss" onClick={onDone} className="-mr-1 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground">
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>,
    document.body,
  );
}
