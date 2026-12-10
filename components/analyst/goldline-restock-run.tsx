'use client';

// Goldline Restock · the run (F11). Each line: last year's window, the store's stock on
// hand and on the way, safety, and the units Coop suggests sending, with the working shown.
// The owner approves lines as is (many at once), or edits or rejects one with a remark.
// Score per store = approved as is ÷ decided. All stores = every line with something to
// send; one store = all of its lines, covered and held included.

import {RestockBody} from '@/components/analyst/restock-tab-switch';
import {PageHeader} from '@/components/analyst/page-header';
import {InfoTip} from '@/components/analyst/info-tip';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {Fragment, useMemo, useRef, useState, useTransition} from 'react';
import {reducedMotion, useSlideOnChange, useSlideUp, workMinimum} from '@/components/analyst/leaving';
import {DateField} from '@/components/analyst/date-field';
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {AlertTriangle, ArrowLeft, CalendarClock, CalendarRange, ChartColumn, Check, ChevronRight, ClipboardList, Info, Loader2, PackageCheck, Pencil, RotateCcw, Store, X} from 'lucide-react';
import type {RestockRunData, RunLine} from '@/src/goldline-restock-data';
import type {Decision} from '@/src/goldline-restock';
import {restockItemHref} from '@/src/goldline-restock-item';
import {coverLine} from '@/src/goldline-cover-line';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {keptId, leaveList, ReturnLink, useListParams, useReturnTrip} from '@/components/analyst/back-nav';
import {RestockViewSkeleton} from '@/components/analyst/skeletons';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import {RowProgress} from '@/components/analyst/row-progress';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';
import {Hint} from '@/components/analyst/goldline-combo-chart';
import {Tooltip} from '@base-ui/react/tooltip';

import {Card, CardContent} from '@/components/ui/card';
import {Button, buttonVariants} from '@/components/ui/button';
import {ClearedState} from '@/components/analyst/cleared-state';
import {fmtDay, ToneChip} from '@/components/analyst/goldline-ops-shared';
import {Modal} from '@/components/analyst/goldline-supply-dialogs';
import {HOLD_LABEL, monthLabel, num, span} from '@/components/analyst/goldline-restock-inputs';
import {decideRecommendationsAction, makePurchaseOrdersAction, makeRestockRunAction} from '@/app/stock/actions';
import {MakeOrdersDialog} from '@/components/analyst/make-orders-dialog';
import {Exception, Figure, RowMenu, TableScroll, TodoChip} from '@/components/analyst/table-parts';
import {cn} from '@/lib/utils';
import {GL_PAGE, GL_SCROLL_ROW_MOBILE, titleName} from '@/src/goldline-ui';

export type RestockRunViewData = RestockRunData & {
  company: string | null;
  runDate: string;
  today: string;
  preview: boolean;
  canDecide: boolean;
  canMakeRun: boolean;
  nav: React.ReactNode;
};

type Filter = 'to_decide' | 'decided' | 'ready' | 'send' | 'covered' | 'held' | 'all';
const FILTER_KEYS: Record<Filter, true> = {to_decide: true, decided: true, ready: true, send: true, covered: true, held: true, all: true};
/** Approved or edited with units to send and no purchase order yet: the Ship step's lines (Dec 9). */
/** One store's To decide list: lines to check first, then the ones ready as suggested (Dec 9 mockup). */
const sortForGroups = (lines: RunLine[], on: boolean) => (on ? [...lines].sort((a, b) => Number(Boolean(lookReason(b))) - Number(Boolean(lookReason(a)))) : lines);
const isReady = (l: RunLine) => (l.decision === 'approved' || l.decision === 'edited') && (l.finalQty ?? 0) > 0 && !l.po;

const DECISION: Record<Exclude<Decision, 'pending'>, {label: string; tone: string | null}> = {
  approved: {label: 'Approved', tone: 'var(--status-good)'},
  edited: {label: 'Edited', tone: 'var(--status-warn)'},
  rejected: {label: 'Rejected', tone: 'var(--status-crit)'},
};
// A line that needs a second look before it's approved (Dec 3 UI/UX laws audit, 04 · Von Restorff):
// it gets a filled Check and its reason under the name; every other line gets a quiet Approve, and the
// store's header approves them all at once (Fitts).
export function lookReason(l: RunLine): string | null {
  if (l.state !== 'send') return null;
  if (l.onHand == null) return 'Not counted on the form';
  if (l.lyUnits.length > 0 && l.lyUnits.every((u) => !u)) return 'No sales last year';
  return null;
}
/** The short note by a line's number when it needs a look (Dec 10 simplify pass): what's unusual about it. */
export function noteOf(l: RunLine): string | null {
  const r = lookReason(l);
  if (!r) return null;
  if (l.onHand == null) return 'shelf not counted';
  return 'no sales last year';
}
// A line's name is "Product line · Shade": the shade tells lines apart, so it keeps the ink and the
// repeated product line goes quiet (stock tables audit, Dec 9). Display only.
export function splitName(name: string): {line: string | null; shade: string} {
  const i = name.lastIndexOf(' · ');
  return i > 0 ? {line: name.slice(0, i), shade: name.slice(i + 3)} : {line: null, shade: name};
}
const lastYearParts = (l: RunLine) => l.lyUnits.map((u) => (u == null ? '?' : num(u))).join(' · ');
const half = (cycle: string) => `${cycle.endsWith('a') ? 'first' : 'second'} half of ${monthLabel(cycle.slice(0, 7), {month: 'long'})}`;
const stamp = (iso: string) => new Date(iso).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'});

// Filter + page live in the URL (replaceState) so a line's year-of-sales page returns here as
// you left it. `show` is blank for the scope's own default (All for one store, To decide for all).
const RUN_LIST = {show: '', page: '1'};

export function GoldlineRestockRun({data}: {data: RestockRunViewData}) {
  const router = useRouter();
  const pathname = usePathname();
  const {run, store} = data;
  const [lp, setLp] = useListParams(RUN_LIST);
  const {leave} = useReturnTrip('restock');
  // A store opens on what's left to decide, or on all its lines once nothing is (Dec 9 plan, P1).
  const storePending = store ? data.lines.some((l) => l.state === 'send' && l.decision === 'pending') : true;
  // Judged when the store opens, not after each decision (Dec 10 QA stories): deciding the last line used to flip the
  // view to All, so the rows that had just faded out came back and "All N lines decided" never showed.
  const [opened, setOpened] = useState({store, pending: storePending});
  if (opened.store !== store) setOpened({store, pending: storePending});
  const openedPending = opened.store === store ? opened.pending : storePending;
  const defaultFilter: Filter = store && !openedPending ? 'all' : 'to_decide';
  const filter: Filter = (Object.hasOwn(FILTER_KEYS, lp.show) ? lp.show : defaultFilter) as Filter;
  const page = Math.max(1, Number.parseInt(lp.page, 10) || 1);
  const setPage = (n: number) => setLp({page: String(n)});
  const [pageSize, setPageSize] = usePageSize('restock-run');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // A decision that takes rows out of this list (Dec 10, owner: Undo "gets cut in an instant"): the row shows it's
  // working (dimmed, its controls say so), then fades, and the rows below glide up into its place; a toast offers the
  // way back. working → fading → gone, cleared when the refreshed lines arrive (the rows are gone from them by then).
  const [workingIds, setWorkingIds] = useState<Set<string>>(new Set());
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  // What each landed row became, for its chip (Edit and Reject land as themselves, not as "Approved").
  const [doneAs, setDoneAs] = useState<Map<string, Decision>>(new Map());
  const [fadingIds, setFadingIds] = useState<Set<string>>(new Set());
  const [goneIds, setGoneIds] = useState<Set<string>>(new Set());
  const [linesSeen, setLinesSeen] = useState(data.lines);
  if (linesSeen !== data.lines) {
    setLinesSeen(data.lines);
    setGoneIds(new Set());
  }
  const listRef = useRef<HTMLTableSectionElement>(null);
  const cardsRef = useRef<HTMLUListElement>(null);
  const armSlide = useSlideUp(listRef, 260);
  const armCards = useSlideUp(cardsRef, 260);
  // A decision that brings rows INTO this list (Undo back to To decide): when the fresh lines arrive, the returning
  // row fades in and the rest make room, instead of jumping (Dec 10 motion pass, part 3).
  const armReturnRows = useSlideOnChange(listRef, data.lines);
  const armReturnCards = useSlideOnChange(cardsRef, data.lines);
  const [dialog, setDialog] = useState<{line: RunLine; kind: 'edited' | 'rejected'} | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Making the run (Dec 9, owner: "it just loads and the user won't know what's happening"):
  // confirm what it does first, show it working in place, then land it with the result.
  const [making, startMaking] = useTransition();
  const [confirmRun, setConfirmRun] = useState(false);
  // The preview date sits under ⋯ (Dec 9 mockup); it opens here when asked for, or when already previewing.
  const [showDate, setShowDate] = useState(data.preview);
  // Make purchase orders (Dec 9 Motion page): "Making 2 purchase orders…" while it works, then a card that lands.
  // Make purchase orders opens a look-first dialog (Dec 10): every store's ready lines, or one store's.
  const [orderFor, setOrderFor] = useState<{store: string | null} | null>(null);
  const {toasts, push: toast, dismiss} = useToasts();
  // Moving between All stores and one store's lines (Dec 9, owner ask): the header stays put and
  // the view below shows its skeleton at once, until the store's lines arrive.
  const [navPending, startNav] = useTransition();
  const [navTo, setNavTo] = useState<{store: boolean} | null>(null);
  // Coming back to All stores (our link or the browser's Back): the list's scroll returns and the
  // store you opened is marked.
  useReturnTrip(STORES_LIST);

  const hrefFor = (s: string | null, a: string | null) => {
    const q = new URLSearchParams();
    if (s) q.set('store', s);
    if (a && a !== data.today) q.set('asOf', a);
    return q.size ? `${pathname}?${q}` : pathname;
  };
  const allStoresHref = hrefFor(null, data.preview ? data.runDate : null);

  const go = (next: {store?: string | null; asOf?: string | null}) => {
    const s = next.store === undefined ? store : next.store;
    const a = next.asOf === undefined ? (data.preview ? data.runDate : null) : next.asOf;
    setSelected(new Set());
    setNavTo({store: Boolean(s)});
    // The picker and the preview date are filters on this page, not steps: replace keeps Back
    // meaning "leave Restock". The new URL has no show/page, so the list resets to the scope's default.
    startNav(() => router.replace(hrefFor(s ?? null, a ?? null), {scroll: false}));
  };
  // Opening a store from By store is a step (Dec 9): Back, or "All stores", returns to the list.
  const openStore = (code: string) => {
    const href = hrefFor(code, data.preview ? data.runDate : null);
    leaveList(STORES_LIST, keptId(code), href, 'all stores');
    setSelected(new Set());
    setNavTo({store: true});
    startNav(() => router.push(href));
  };

  const counts = useMemo(() => {
    const c: Record<Filter, number> = {to_decide: 0, decided: 0, ready: 0, send: 0, covered: 0, held: 0, all: data.lines.length};
    for (const l of data.lines) {
      c[l.state]++;
      if (isReady(l)) c.ready++;
      if (l.state === 'send') c[l.decision === 'pending' ? 'to_decide' : 'decided']++;
    }
    return c;
  }, [data.lines]);
  const rows = useMemo(
    () =>
      sortForGroups(data.lines.filter((l) =>
        filter === 'all' ? true : filter === 'ready' ? isReady(l) : filter === 'to_decide' ? l.state === 'send' && l.decision === 'pending' : filter === 'decided' ? l.state === 'send' && l.decision !== 'pending' : l.state === filter,
      ), Boolean(store) && filter === 'to_decide'),
    [data.lines, filter, store],
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const at = Math.min(page, pageCount);
  const pageRows = rows.slice((at - 1) * pageSize, at * pageSize).filter((l) => !goneIds.has(l.id));
  const sendUnits = data.stores.reduce((a, s) => a + s.sendUnits, 0);
  // A store's own numbers when one is open (Dec 9 plan, P1: no company figures in a store's view).
  const scoped = store ? (data.stores.find((s) => s.storeCode === store) ?? null) : null;
  const byStore = useMemo(() => {
    const m = new Map<string, {quiet: string[]; check: number}>();
    for (const l of data.lines) {
      if (l.state !== 'send' || l.decision !== 'pending') continue;
      const e = m.get(l.storeCode) ?? {quiet: [], check: 0};
      if (lookReason(l)) e.check++;
      else e.quiet.push(l.id);
      m.set(l.storeCode, e);
    }
    return m;
  }, [data.lines]);
  // The store to open first from Start deciding: the one with the most lines waiting.
  const firstToDecide = [...data.stores].sort((a, b) => b.pending - a.pending)[0]?.pending ? [...data.stores].sort((a, b) => b.pending - a.pending)[0].storeCode : null;
  // One store: the lines Approve N as suggested would send, and how many need a look first.
  const quietIds = store ? (byStore.get(store)?.quiet ?? []) : [];
  const readyUnits = data.lines.reduce((a, l) => (!l.po && (l.decision === 'approved' || l.decision === 'edited') ? a + (l.finalQty ?? l.suggested ?? 0) : a), 0);
  const skipped = run?.skipped;

  const decide = (ids: string[], decision: Decision, extra: {qty?: number; remark?: string} = {}, done?: () => void) => {
    setError(null);
    setNotice(null);
    // Does this decision take the rows out of the list on screen?
    const leaves = (filter === 'to_decide' && decision !== 'pending') || ((filter === 'decided' || filter === 'ready') && decision === 'pending');
    const before = data.lines.filter((l) => ids.includes(l.id));
    const add = (set: (f: (s: Set<string>) => Set<string>) => void) => set((s) => new Set([...s, ...ids]));
    const drop = (set: (f: (s: Set<string>) => Set<string>) => void) => set((s) => new Set([...s].filter((k) => !ids.includes(k))));
    add(setWorkingIds);
    const startedAt = performance.now();
    start(async () => {
      const res = await decideRecommendationsAction({company: data.company, ids, decision, ...extra});
      if (!res.ok) {
        drop(setWorkingIds);
        return setError(res.error);
      }
      setSelected(new Set());
      done?.();
      await workMinimum(startedAt);
      if (leaves) {
        // Land first (the row says what happened, at full strength), then fade, then the rows below glide up.
        setDoneAs((m) => new Map([...m, ...ids.map((id) => [id, decision] as const)]));
        add(setDoneIds);
        drop(setWorkingIds);
        if (!reducedMotion()) await new Promise((r) => setTimeout(r, 380));
        add(setFadingIds);
        if (!reducedMotion()) await new Promise((r) => setTimeout(r, 200 + Math.min(ids.length, 20) * 30));
        armSlide();
        armCards();
        add(setGoneIds);
      }
      if (!leaves) {
        armReturnRows();
        armReturnCards();
      }
      drop(setWorkingIds);
      drop(setDoneIds);
      drop(setFadingIds);
      setDoneAs((m) => new Map([...m].filter(([k]) => !ids.includes(k))));
      const one = before.length === 1 ? before[0] : null;
      if (decision === 'approved') {
        const units = one ? (one.finalQty ?? one.suggested ?? 0) : 0;
        toast({kind: 'ok', text: one ? `Approved ${splitName(one.name).shade} · ${num(units)} ${units === 1 ? 'unit' : 'units'}` : `Approved ${num(res.changed)} ${res.changed === 1 ? 'line' : 'lines'}`, action: {label: 'Undo', onClick: () => decide(ids, 'pending')}});
      } else if (decision === 'pending') {
        // Back to decide: say where it went, and offer the way back when it was a plain approve.
        const wasApproved = before.length > 0 && before.every((l) => l.decision === 'approved');
        toast({
          kind: 'ok',
          text: one ? `${splitName(one.name).shade} is back in To decide` : `${num(res.changed)} lines are back in To decide`,
          ...(wasApproved ? {action: {label: 'Approve again', onClick: () => decide(ids, 'approved')}} : {}),
        });
      } else {
        const label = decision === 'rejected' ? 'Rejected' : `Changed to ${num(extra.qty ?? 0)}`;
        toast({kind: 'ok', text: one ? `${splitName(one.name).shade}: ${label.toLowerCase()}` : `${num(res.changed)} lines ${label.toLowerCase()}`, action: {label: 'Undo', onClick: () => decide(ids, 'pending')}});
      }
      router.refresh();
    });
  };
  const makeRun = () => {
    setError(null);
    setNotice(null);
    setConfirmRun(false);
    const kept = counts.decided;
    startMaking(async () => {
      let res: Awaited<ReturnType<typeof makeRestockRunAction>>;
      try {
        res = await makeRestockRunAction({company: data.company, runDate: data.runDate});
      } catch {
        // The connection dropped: nothing was saved on our side, say so plainly.
        toast({kind: 'error', text: "Couldn't reach Coop, so the suggestions weren't updated. Check your connection and try again."});
        return;
      }
      if (!res.ok) {
        toast({kind: 'error', text: res.error});
        return;
      }
      router.refresh();
      toast({
        kind: 'ok',
        text: `${run ? 'Suggestions updated' : 'Suggestions made'}: ${num(res.saved)} lines from stores with a counted form.${run && kept ? ` Your ${num(kept)} ${kept === 1 ? 'decision stays' : 'decisions stay'} as they were.` : ''}`,
      });
    });
  };
  const makeOrders = (forStore: string | null = null) => {
    setError(null);
    setNotice(null);
    setOrderFor({store: forStore});
  };
  const orderLines = orderFor ? data.toOrderLines.filter((l) => !orderFor.store || l.storeCode === orderFor.store) : [];
  const orderStoreName = orderFor?.store ? (orderLines[0]?.storeName ? titleName(orderLines[0].storeName) : `store ${orderFor.store}`) : null;

  // 'schedule' = made by the 1st/16th job (p17), not a person.
  const madeBy = run?.updatedBy === 'schedule' ? 'Coop, on schedule' : run?.updatedBy ? run.updatedBy.split('@')[0] : null;
  const notInRunTitle = skipped
    ? `Not in this run: ${num(skipped.no_count.stores)} ${skipped.no_count.stores === 1 ? 'store' : 'stores'} with no counted form yet (${num(skipped.no_count.lines)} lines), ${num(skipped.out_of_scope.stores)} paused (${num(skipped.out_of_scope.lines)} lines).`
    : undefined;

  return (
    <div className={PAGE}>
      {/* The shared page header (Dec 9 mockup): icon, title, one line; the next job as the main button
          (Start deciding, or Make purchase orders once lines are approved), the rest under ⋯. */}
      <header className="flex flex-col gap-5">
        <PageHeader
          icon={CalendarRange}
          title="Restock"
          subtitle="What to send each store this half month"
          actions={
            <>
              <RowMenu
                name="Restock"
                items={[
                  {label: showDate ? 'Hide the preview date' : 'Preview another date', icon: CalendarClock, onClick: () => setShowDate((v) => !v)},
                  ...(data.preview ? [{label: 'Back to today', icon: RotateCcw, onClick: () => go({asOf: null})}] : []),
                ]}
              />
              {run && data.canDecide && data.toOrder.lines > 0 && (
                <Button onClick={() => makeOrders(null)} disabled={pending} variant={(!store && data.toDecide > 0 && filter !== 'ready') || (store && filter === 'ready') ? 'outline' : 'default'}>
                  <ClipboardList className="size-4" /> Make purchase orders
                  <span className="tabular-nums opacity-75">· {num(data.toOrder.lines)} {data.toOrder.lines === 1 ? 'line' : 'lines'}</span>
                </Button>
              )}
              {run && data.canDecide && !store && filter !== 'ready' && data.toDecide > 0 && firstToDecide && (
                <Button onClick={() => openStore(firstToDecide)} className="bg-[var(--sheet-2)] text-white hover:bg-[color-mix(in_oklab,var(--sheet-2)_88%,black)] dark:text-[var(--background)]">
                  Start deciding <span className="tabular-nums opacity-80">· {num(data.toDecide)} {data.toDecide === 1 ? 'line' : 'lines'}</span>
                </Button>
              )}
            </>
          }
        />
        {data.nav}
      </header>
      <RestockBody tab="run">
        {/* Hidden the moment a store is opened (Dec 10), so the store's skeleton sits where its page will. */}
        {run && !store && filter !== 'ready' && !(navPending && navTo?.store) && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <Fresh newer={data.newerCounts} canUpdate={data.canMakeRun && !data.preview} busy={making || pending} making={making} onUpdate={() => setConfirmRun(true)} at={stamp(run.updatedAt)} />
              <span className="inline-flex items-center gap-1.5 text-pretty">
                <CoverLine text={coverLine(run.months, run.lastYear)} />
                <InfoTip text={`Suggestions for the ${half(run.cycle)}, made ${stamp(run.updatedAt)}${madeBy ? ` by ${madeBy}` : ''}, for ${fmtDay(run.runDate)}. Coop makes them on the 1st and 16th, and again when a store sends a newer count.`} />
              </span>
            </div>
            <Pills
              items={[
                // Dec 10 (owner: "Does these things provide value?"): "to decide" repeated the step strip and
                // "approved as suggested" is the Accuracy tab's; both went. Stores reads as N of all stores.
                {key: 'units', dot: 'var(--muted-foreground)', value: num(sendUnits), label: 'units to send'},
                {key: 'stores', dot: 'var(--muted-foreground)', value: `${num(data.stores.length)} of ${num(data.stores.length + (skipped?.no_count.stores ?? 0))}`, label: 'stores counted', title: notInRunTitle},
              ]}
            />
          </div>
        )}
        {showDate && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5" aria-hidden />
            <span id="restock-run-date">Preview the suggestions for</span>
            <DateField labelId="restock-run-date" value={data.runDate} onChange={(d) => go({asOf: d})} />
            {data.preview && (
              <button type="button" onClick={() => go({asOf: null})} className="font-medium underline-offset-4 hover:underline">
                Back to today
              </button>
            )}
          </div>
        )}

      {orderFor && run && (
        <MakeOrdersDialog
          lines={orderLines}
          title={orderStoreName ? `Make the order for ${orderStoreName}` : 'Make purchase orders'}
          onClose={() => setOrderFor(null)}
          onMake={async () => {
            const res = await makePurchaseOrdersAction({company: data.company, runId: run.id, stores: orderFor.store ? [orderFor.store] : undefined});
            if (!res.ok) return {ok: false as const, error: res.error};
            router.refresh();
            return {ok: true as const, lines: res.lines, orders: res.orders};
          }}
        />
      )}

      {making && (
        <div role="status" className="relative -mt-2 overflow-hidden rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-[var(--elev-1)]">
          <p className="font-medium">Updating the suggestions for the {half(data.cycle)}…</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Working out each store&apos;s lines from its latest count and last year&apos;s sales. {run && counts.decided ? `Your ${num(counts.decided)} decided ${counts.decided === 1 ? 'line keeps its number' : 'lines keep their numbers'}.` : ''}
          </p>
          <RowProgress on className="absolute inset-x-0 bottom-0" />
        </div>
      )}

      {(error || notice) && (
        <p role={error ? 'alert' : 'status'} className={cn('-mt-2 text-sm', error ? 'text-destructive' : 'text-muted-foreground')}>
          {error ?? notice}
        </p>
      )}

      {!data.configured ? (
        <EmptyCard icon={Info} title="Sales data isn't connected">
          The restock reads the Nichido database, which isn&apos;t set up in this environment.
        </EmptyCard>
      ) : !run ? (
        <EmptyCard icon={PackageCheck} title={`No suggestions for the ${half(data.cycle)} yet`}>
          Coop makes them on the 1st and 16th from each store&apos;s latest count and last year&apos;s sales. Lines that need a check first are on the Data check tab.
          {data.canMakeRun && !data.preview && (
            <span className="mt-4 flex justify-center">
              <Button onClick={makeRun} disabled={making || pending} aria-busy={making || undefined}>
                {making ? <Loader2 className="size-4 animate-spin" /> : <PackageCheck className="size-4" />} {making ? 'Making suggestions…' : 'Make them now'}
              </Button>
            </span>
          )}
        </EmptyCard>
      ) : (
        <>

          {navPending && navTo ? (
            <RestockViewSkeleton store={navTo.store} />
          ) : (
          <>
          {store && (
            <ReturnLink
              listKey={STORES_LIST}
              fallback={allStoresHref}
              className="-mb-2 inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
            >
              <ArrowLeft className="size-3.5" aria-hidden /> All stores
            </ReturnLink>
          )}
          {store && (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-3">
                <h2 className="font-heading text-2xl font-semibold tracking-tight">
                  {scoped?.name ? titleName(scoped.name) : `Store ${store}`} <span className="font-sans text-sm font-normal text-muted-foreground">{store}</span>
                </h2>
                {/* Dec 10 (owner: "why is this saying 47 when there's only 1?"): in the Ship view the store's header
                    follows the view (what's ready to send), not the Decide numbers. */}
                <Pills
                  items={[
                    ...(filter === 'ready'
                      ? [
                          {key: 'ready', dot: 'var(--status-warn)', value: num(counts.ready), label: `${counts.ready === 1 ? 'line' : 'lines'} ready to send`},
                          {key: 'units', dot: 'var(--muted-foreground)', value: num(readyUnits), label: readyUnits === 1 ? 'unit' : 'units'},
                        ]
                      : [
                          {key: 'decide', dot: 'var(--sheet-2)', value: num(counts.to_decide), label: `to decide${counts.decided > 0 ? ` of ${num(counts.to_decide + counts.decided)}` : ''}`}, // this store's lines (was the company's to-decide count)
                          {key: 'units', dot: 'var(--muted-foreground)', value: num(scoped ? scoped.sendUnits : 0), label: 'units to send'},
                        ]),
                    ...(data.newerCounts.includes(store) ? [{key: 'newer', dot: 'var(--status-warn)', value: '', label: 'Sent a newer count', tone: 'warn' as const}] : []),
                  ]}
                />
              </div>
              {filter === 'ready' && (counts.ready > 0 || counts.to_decide > 0) && (
                <span className="flex flex-col items-end gap-1.5">
                  {/* This store's order only (Dec 10, owner): the header button orders every store's lines. */}
                  {data.canDecide && counts.ready > 0 && (
                    <Button onClick={() => makeOrders(store)} disabled={pending}>
                      <ClipboardList className="size-4" /> Make {scoped?.name ? titleName(scoped.name) : `store ${store}`}&apos;s order
                      <span className="tabular-nums opacity-75">· {num(counts.ready)} {counts.ready === 1 ? 'line' : 'lines'}</span>
                    </Button>
                  )}
                  {counts.to_decide > 0 && (
                    <button type="button" onClick={() => setLp({show: '', page: '1'})} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                      {num(counts.to_decide)} still to decide
                    </button>
                  )}
                </span>
              )}
              {filter !== 'ready' && data.canDecide && quietIds.length > 0 && (
                <span className="flex flex-col items-end gap-1">
                  <Button onClick={() => decide(quietIds, 'approved')} disabled={pending} className="bg-[var(--status-good)] text-white hover:bg-[color-mix(in_oklab,var(--status-good)_88%,black)] dark:text-[var(--background)]">
                    <Check className="size-4" /> Approve {num(quietIds.length)} as suggested
                  </Button>
                  {(byStore.get(store)?.check ?? 0) > 0 && (
                    <span className="text-xs text-muted-foreground">Leaves out {num((byStore.get(store)?.check ?? 0))} with a note by the number</span>
                  )}
                </span>
              )}
            </div>
          )}

          {/* Which store first (stock tables audit, Dec 9): above the lines, not under 20 of them and a pager. */}
          {!store && filter !== 'ready' && data.stores.length > 0 && <ScoreTable rows={data.stores} onPick={openStore} />}
          {/* The Ship step on Restock (owner, Dec 9: "clicking Ship should show the appropriate view"): the
              approved lines with no purchase order yet, ready for Make purchase orders. */}
          {!store && filter === 'ready' && counts.ready > 0 && (
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-heading text-xl font-semibold tracking-tight">
                Ready to send <span className="font-sans text-sm font-normal text-muted-foreground">· {num(counts.ready)} {counts.ready === 1 ? 'line' : 'lines'}{data.toOrder.stores ? ` at ${num(data.toOrder.stores)} ${data.toOrder.stores === 1 ? 'store' : 'stores'}` : ''}</span>
              </h2>
              {counts.ready > 0 && <p className="text-sm text-muted-foreground">Approved, with no purchase order yet. Make purchase orders sends them to the stores.</p>}
            </div>
          )}

          {/* All stores shows By store only (Dec 9, owner ask); a store's lines open when you pick it. The Ship
              step's "ready to send" list (?show=ready) is the one all-stores line list. */}
          {(store || filter === 'ready') && (
          <Card className="py-0">
            <CardContent className="flex flex-col gap-0 px-0 pt-0 pb-0">
              {/* Dec 10 (owner: Ship, then All, landed on the store list): the Ship view has no filter row; the step
                  strip moves between Decide and Ship. */}
              {filter !== 'ready' && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-4">
                <div className={GL_SCROLL_ROW_MOBILE}>
                  <SegmentedControl<Filter> pill
                    ariaLabel="Filter lines"
                    tint
                    value={filter}
                    onChange={(v) => setLp({show: v === defaultFilter ? '' : v, page: '1'})}
                    options={[
                      {value: 'to_decide', label: 'To decide', count: counts.to_decide, dot: 'var(--sheet-2)', hint: 'Lines waiting for your approve, edit or reject'},
                      {value: 'decided', label: 'Decided', count: counts.decided, dot: 'var(--status-good)', hint: 'Lines you approved, edited or rejected for this half month'},
                      {value: 'all', label: 'All', count: counts.all, hint: 'Every line for this half month'},
                    ]}
                  />
                </div>
              </div>
              )}

              {rows.length === 0 && filter === 'to_decide' && counts.decided > 0 ? (
                // Peak-end (Dec 3 UI/UX laws audit, 04): the last decision lands on its real totals and the one next step.
                <ClearedState
                  compact
                  title={`All ${num(counts.decided)} ${counts.decided === 1 ? 'line' : 'lines'} decided`}
                  body={
                    // This store's lines and order (Dec 10 QA stories): it mixed the store's units with the company's store
                    // count, and its button ordered every store.
                    counts.ready > 0
                      ? `${num(readyUnits)} ${readyUnits === 1 ? 'unit' : 'units'} ready for ${scoped?.name ? titleName(scoped.name) : `store ${store}`}'s purchase order.`
                      : 'Every approved line is on a purchase order.'
                  }
                >
                  {counts.ready > 0 && data.canDecide ? (
                    <Button onClick={() => makeOrders(store)} disabled={pending}>
                      <ClipboardList className="size-4" /> Make {scoped?.name ? titleName(scoped.name) : `store ${store}`}&apos;s order
                      <span className="tabular-nums opacity-75">· {num(counts.ready)} {counts.ready === 1 ? 'line' : 'lines'}</span>
                    </Button>
                  ) : (
                    <Link href="/stock/orders" className={buttonVariants({variant: 'outline'})}>
                      Open Orders
                    </Link>
                  )}
                </ClearedState>
              ) : rows.length === 0 && filter === 'ready' ? (
                <ClearedState
                  compact
                  title="Nothing to ship"
                  body={counts.decided > 0 ? 'Every approved line is already on a purchase order.' : 'Lines you approve on Decide wait here for their purchase orders.'}
                >
                  {counts.decided > 0 ? (
                    <Link href="/stock/orders" className={buttonVariants({variant: 'outline'})}>
                      Open Orders
                    </Link>
                  ) : (
                    <Link href="/stock/restock" className={buttonVariants({variant: 'outline'})}>
                      Go to Decide
                    </Link>
                  )}
                </ClearedState>
              ) : rows.length === 0 ? (
                <p className="px-6 pt-8 pb-14 text-center text-sm text-muted-foreground">
                  {data.lines.length ? 'Nothing matches this filter.' : 'Every store in this run is covered.'}
                </p>
              ) : (
                <>
                <Tooltip.Provider delay={300} closeDelay={60}>
                <TableScroll label="Restock lines" className="max-md:hidden">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className={THEAD}>
                        <th scope="col" className={cn(TH, 'w-6 pl-6')} aria-hidden />
                        <th scope="col" className={cn(TH, 'min-w-[16rem]')}>Product</th>
                        <th scope="col" className={cn(TH, NUM)}>Sold last {monthLabel(run.lastYear[0], {month: 'short'})} to {monthLabel(run.lastYear[run.lastYear.length - 1], {month: 'short'})}</th>
                        <th scope="col" className={cn(TH, NUM)}>On hand</th>
                        <th scope="col" className={cn(TH, NUM)}>Buffer</th>
                        <th scope="col" className={cn(TH, NUM)}>Send</th>
                        <th scope="col" className={cn(TH, DECIDE)}>Decision</th>
                      </tr>
                    </thead>
                    <tbody ref={listRef}>
                      {pageRows.map((l, idx) => {
                        const canPick = data.canDecide && l.state === 'send' && l.decision === 'pending';
                        // All stores: a store header row opens each store's lines (the Store column repeated
                        // the name on every row). Lines come ordered by store.
                        const newStore = !store && (idx === 0 || pageRows[idx - 1].storeCode !== l.storeCode);
                        const storeLines = newStore ? rows.filter((x) => x.storeCode === l.storeCode).length : 0;
                        const storeUnits = newStore && filter === 'ready' ? rows.filter((x) => x.storeCode === l.storeCode).reduce((a, x) => a + (x.finalQty ?? x.suggested ?? 0), 0) : 0;
                        const busy = workingIds.has(l.id);
                        const fading = fadingIds.has(l.id);
                        // The Ready to send list names each store and its lines, nothing to decide there.
                        const sq = newStore && filter !== 'ready' ? byStore.get(l.storeCode) : undefined;
                        const storeName = l.storeName ? titleName(l.storeName) : `Store ${l.storeCode}`;
                        const reason = lookReason(l);
                        return (
                          <Fragment key={l.id}>
                            {newStore && (
                              // Dec 10 (owner: "make the line breaks (stores) more distinguishable"): each store opens
                              // with a band of page background above it, a store icon and its name in full ink, so the
                              // groups read apart at a glance.
                              <tr data-flip-key={`store-${l.storeCode}`} className={cn('border-b border-border/60 bg-[color-mix(in_oklab,var(--muted)_70%,var(--card))]', idx > 0 && 'border-t-[10px] border-t-background')}>
                                <th scope="colgroup" colSpan={7} className={cn('py-3 pr-6 pl-6 text-left text-sm font-semibold', idx > 0 && 'shadow-[inset_0_1px_0_var(--border)]')}>
                                  <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                                    <span className="inline-flex flex-wrap items-center gap-x-2">
                                      <Store className="size-4 text-muted-foreground" aria-hidden />
                                      {store ? (
                                        storeName
                                      ) : (
                                        <button type="button" onClick={() => go({store: l.storeCode})} className="underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                                          {storeName}
                                        </button>
                                      )}
                                      <span className="text-xs font-normal text-muted-foreground tabular-nums">
                                        {l.storeCode} · {num(storeLines)} {storeLines === 1 ? 'line' : 'lines'}
                                        {filter === 'ready' && ` · ${num(storeUnits)} ${storeUnits === 1 ? 'unit' : 'units'}`}
                                        {sq && (sq.quiet.length > 0 || sq.check > 0) && (
                                          <>
                                            {' '}· {sq.quiet.length > 0 && `${num(sq.quiet.length)} as suggested`}
                                            {sq.quiet.length > 0 && sq.check > 0 && ', '}
                                            {sq.check > 0 && `${num(sq.check)} to check`}
                                          </>
                                        )}
                                      </span>
                                    </span>
                                    {data.canDecide && sq && sq.quiet.length > 0 && (
                                      <TodoChip
                                        label={`Approve ${num(sq.quiet.length)} as suggested`}
                                        tone="var(--status-good)"
                                        hint={`Sends ${num(sq.quiet.length)} ${sq.quiet.length === 1 ? 'line' : 'lines'} for ${storeName} as Coop suggests.${sq.check ? ` The ${num(sq.check)} to check stay for you to decide.` : ''}`}
                                        onClick={() => decide(sq.quiet, 'approved')}
                                        disabled={pending}
                                        srSuffix={`for ${storeName}`}
                                      />
                                    )}
                                  </span>
                                </th>
                              </tr>
                            )}
                            <tr
                              data-kept-id={l.id}
                              data-flip-key={l.id}
                              style={fading ? {transitionDelay: `${Math.min([...fadingIds].indexOf(l.id), 20) * 30}ms`} : undefined}
                              className={cn(
                                'group/row relative cursor-pointer border-b border-border/50 transition-[background-color,opacity] duration-200 ease-out hover:bg-muted/35 has-[button[aria-expanded]:focus-visible]:bg-muted/35 motion-reduce:transition-none',
                                selected.has(l.id) && 'bg-primary/[0.06] hover:bg-primary/[0.09]',
                                busy && !fading && 'pointer-events-none opacity-60',
                                fading && 'pointer-events-none opacity-0',
                              )}
                            >
                              <td className={cn(TD, 'relative z-10 pl-6')}>
                              </td>
                              <th scope="row" className={cn(TD, 'text-left font-normal')}>
                                <LineName
                                  line={l}
                                  reason={null}
                                  working={<Working line={l} months={run.months} lastYear={run.lastYear} />}
                                  chart={
                                    <Link
                                  data-row
                                  href={restockItemHref(l.itemCode, l.storeCode, data.preview ? data.runDate : null)}
                                  onClick={() => leave(l.id, restockItemHref(l.itemCode, l.storeCode, data.preview ? data.runDate : null))}
                                  aria-label={`${l.name}: a year of sales`}
                                  title="A year of sales"
                                  className="ml-1.5 inline-flex after:absolute after:inset-0 after:content-[''] rounded p-0.5 align-[-3px] text-muted-foreground transition-[color,background-color,opacity] hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100"
                                >
                                  <ChartColumn className="size-3.5" aria-hidden />
                                </Link>
                                  }
                                />
                              </th>
                              <td className={cn(TD, NUM)}>
                                <LastYear line={l} />
                              </td>
                              <td className={cn(TD, NUM)}>
                                <OnHand line={l} />
                              </td>
                              <td className={cn(TD, NUM, 'tabular-nums')}>{l.safety == null ? <span className="text-muted-foreground">—</span> : num(l.safety)}</td>
                              <td className={cn(TD, NUM, 'relative z-10 whitespace-nowrap tabular-nums')}>
                                <SendValue line={l} canPick={canPick} pending={pending} onEdit={() => setDialog({line: l, kind: 'edited'})} note={l.decision === 'pending' ? noteOf(l) : null} working={<Working line={l} months={run.months} lastYear={run.lastYear} />} />
                              </td>
                              <td className={cn(TD, DECIDE, 'relative z-10')}>
                                {doneIds.has(l.id) && doneAs.get(l.id) && doneAs.get(l.id) !== 'pending' ? (
                                  <span
                                    className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap"
                                    style={{color: DECISION[doneAs.get(l.id) as Exclude<Decision, 'pending'>].tone ?? 'var(--muted-foreground)', background: `color-mix(in oklab, ${DECISION[doneAs.get(l.id) as Exclude<Decision, 'pending'>].tone ?? 'var(--muted-foreground)'} 12%, transparent)`}}
                                  >
                                    <Check className="size-3.5" aria-hidden /> {DECISION[doneAs.get(l.id) as Exclude<Decision, 'pending'>].label}
                                  </span>
                                ) : doneIds.has(l.id) ? (
                                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-muted px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                                    <RotateCcw className="size-3.5" aria-hidden /> Back to To decide
                                  </span>
                                ) : (
                                <DecisionCell line={l} reason={reason} canDecide={data.canDecide} pending={pending} busy={workingIds.has(l.id)} onApprove={() => decide([l.id], 'approved')} onUndo={() => decide([l.id], 'pending')} onDialog={(kind) => setDialog({line: l, kind})} />
                                )}
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </TableScroll>
                </Tooltip.Provider>
                {/* Phone (stock tables audit, Dec 9): the table was 871px in a 358px box, with Send and
                    Approve off screen. People decide one line at a time, so each line is a card. */}
                <ul ref={cardsRef} aria-label="Restock lines" className="flex flex-col border-t border-border/60 md:hidden">
                  {pageRows.map((l, idx) => {
                    const newStore = idx === 0 || pageRows[idx - 1].storeCode !== l.storeCode;
                    const sq = newStore ? byStore.get(l.storeCode) : undefined;
                    const storeName = l.storeName ? titleName(l.storeName) : `Store ${l.storeCode}`;
                    const reason = lookReason(l);
                    const canPick = data.canDecide && l.state === 'send' && l.decision === 'pending';
                    return (
                      <Fragment key={l.id}>
                        {newStore && !store && (
                          <li className="flex items-center justify-between gap-3 bg-muted/30 px-4 py-2.5 text-xs">
                            <span className="min-w-0">
                              <span className="font-medium">{storeName}</span> <span className="text-muted-foreground">{l.storeCode}</span>
                              {sq && sq.check > 0 && <span className="text-muted-foreground"> · {num(sq.check)} to check</span>}
                            </span>
                            {data.canDecide && sq && sq.quiet.length > 0 && (
                              <TodoChip
                                label={`Approve ${num(sq.quiet.length)} as suggested`}
                                tone="var(--status-good)"
                                hint={`Sends ${num(sq.quiet.length)} ${sq.quiet.length === 1 ? 'line' : 'lines'} for ${storeName} as Coop suggests.`}
                                onClick={() => decide(sq.quiet, 'approved')}
                                disabled={pending}
                                srSuffix={`for ${storeName}`}
                              />
                            )}
                          </li>
                        )}
                        <li data-kept-id={l.id} data-flip-key={l.id} className={cn('relative flex cursor-pointer flex-col gap-2.5 border-b border-border/50 px-4 py-3.5 transition-[background-color,opacity] duration-200 active:bg-muted/40', workingIds.has(l.id) && !fadingIds.has(l.id) && 'pointer-events-none opacity-60', fadingIds.has(l.id) && 'pointer-events-none opacity-0', selected.has(l.id) && 'bg-primary/[0.06]')}>
                          <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1 text-sm">
                              <LineName line={l} reason={null} working={<Working line={l} months={run.months} lastYear={run.lastYear} />} />
                            </div>
                            {/* The card opens the product's year of sales, like the row's chart icon on desktop. */}
                            <Link
                              href={restockItemHref(l.itemCode, l.storeCode, data.preview ? data.runDate : null)}
                              onClick={() => leave(l.id, restockItemHref(l.itemCode, l.storeCode, data.preview ? data.runDate : null))}
                              aria-label={`${l.name}: a year of sales`}
                              className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                            />
                          </div>
                          <div className="relative z-10 flex items-center justify-between gap-3">
                            <span className="inline-flex items-baseline gap-2 text-sm">
                              <span className="text-xs text-muted-foreground">Send</span>
                              <span className="text-lg tabular-nums">
                                <SendValue line={l} canPick={canPick} pending={pending} onEdit={() => setDialog({line: l, kind: 'edited'})} note={l.decision === 'pending' ? noteOf(l) : null} working={<Working line={l} months={run.months} lastYear={run.lastYear} />} />
                              </span>
                            </span>
                            {doneIds.has(l.id) ? (
                              // Phone cards land too (Dec 10 motion pass, part 3).
                              <span role="status" className="inline-flex h-7 items-center gap-1 rounded-full bg-muted px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground">
                                {doneAs.get(l.id) && doneAs.get(l.id) !== 'pending' ? <Check className="size-3.5" aria-hidden /> : <RotateCcw className="size-3.5" aria-hidden />}
                                {doneAs.get(l.id) && doneAs.get(l.id) !== 'pending' ? DECISION[doneAs.get(l.id) as Exclude<Decision, 'pending'>].label : 'Back to To decide'}
                              </span>
                            ) : (
                              <DecisionCell line={l} reason={reason} canDecide={data.canDecide} pending={pending} busy={workingIds.has(l.id)} onApprove={() => decide([l.id], 'approved')} onUndo={() => decide([l.id], 'pending')} onDialog={(kind) => setDialog({line: l, kind})} />
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Last year {l.need == null ? '—' : num(l.need)} · On hand {l.onHand == null ? 'blank' : num(l.onHand)}
                            {l.onTheWay > 0 && ` (+${num(l.onTheWay)} on the way)`} · Buffer {l.safety == null ? '—' : num(l.safety)}
                          </p>
                        </li>
                      </Fragment>
                    );
                  })}
                </ul>
                </>
              )}
              <PagerBar
                page={at}
                pageCount={pageCount}
                total={rows.length}
                size={pageSize}
                onPage={setPage}
                onSize={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
                noun={rows.length === 1 ? 'line' : 'lines'}
                label="Restock pages"
                className="px-6 pb-4"
              />
            </CardContent>
          </Card>
          )}
          </>
          )}

        </>
      )}

      {confirmRun && run && (
        <MakeRunDialog
          stores={data.stores.length}
          toDecide={counts.to_decide}
          decided={counts.decided}
          cycle={half(data.cycle)}
          onCancel={() => setConfirmRun(false)}
          onConfirm={makeRun}
        />
      )}
      <ToastStack toasts={toasts} dismiss={dismiss} />

      {dialog && (
        <DecideDialog
          line={dialog.line}
          kind={dialog.kind}
          pending={pending}
          onClose={() => setDialog(null)}
          onSave={(qty, remark) => decide([dialog.line.id], dialog.kind, dialog.kind === 'edited' ? {qty, remark} : {remark}, () => setDialog(null))}
          error={error}
        />
      )}
      </RestockBody>
    </div>
  );
}

// One container and header for Run, Inputs and Hit or miss (Nov 30): the title and the tab bar sit
// in the same place on all three, so switching tabs never shifts them; `tab-page` fades up
// everything after the tab bar.
// The shared Nichido frame (GL_PAGE), so the title doesn't jump as you move through the drawer (Dec 3 UI/UX laws audit, 09).
export const RESTOCK_PAGE = `tab-page ${GL_PAGE} min-w-0 *:min-w-0`;
const PAGE = RESTOCK_PAGE;
/** The return trip from one store's lines back to By store. */
const STORES_LIST = 'restock-stores';
const THEAD = 'border-b border-border/70 text-left text-xs whitespace-nowrap text-muted-foreground';
const TH = 'py-3 pr-4 font-medium';
const TD = 'py-3.5 pr-4 align-middle';
// Run table: wider gaps between the number columns, and the decision pinned to the
// table's right edge (its actions right-aligned) so the row's spare width sits between
// the data instead of after the buttons.
const NUM = 'pl-4 text-right';
const DECIDE = 'w-px pl-8 pr-6 text-right';
// Row boxes stay out of the way until wanted (stock tables audit, Dec 9): shown on the row's hover or
// focus, always on touch, and for every row once anything is ticked. They keep their space.

/** Whether the suggestions are current (Dec 9 plan, D1): Coop makes them on the 1st and 16th, so there is no
 *  button for that. A store that sent a newer count since turns the chip amber and offers Update suggestions. */
function Fresh({newer, canUpdate, busy, making, onUpdate, at}: {newer: string[]; canUpdate: boolean; busy: boolean; making: boolean; onUpdate: () => void; at: string}) {
  if (!newer.length)
    return (
      <span
        className="inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors duration-300"
        style={{color: 'var(--status-good)', background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}
        title="Coop updates the suggestions on the 1st and 16th, and offers to again when a store sends a newer count."
      >
        <Check className="size-3.5" aria-hidden /> Up to date · {at}
      </span>
    );
  const n = newer.length;
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      <span
        className="inline-flex h-7 items-center gap-1.5 rounded-full px-3 font-medium transition-colors duration-300"
        style={{color: 'color-mix(in oklab, var(--status-warn) 80%, var(--foreground))', background: 'color-mix(in oklab, var(--status-warn) 14%, transparent)'}}
        title={`Stores: ${newer.join(', ')}`}
      >
        <AlertTriangle className="size-3.5" aria-hidden /> {n === 1 ? `Store ${newer[0]} sent a newer count` : `${num(n)} stores sent newer counts`}
      </span>
      {canUpdate && (
        <Button size="sm" variant="outline" onClick={onUpdate} disabled={busy} aria-busy={making || undefined} className="h-7 active:scale-[0.97] motion-reduce:active:scale-100">
          {making ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />} {making ? 'Updating…' : 'Update suggestions'}
        </Button>
      )}
    </span>
  );
}

/** "Enough stock to last until **March**, based on …": the month that matters in bold (Dec 9 mockup). */
function CoverLine({text}: {text: string}) {
  const m = /^(.*until )(\w+)(.*)$/.exec(text);
  return m ? (
    <span>
      {m[1]}
      <b className="font-semibold">{m[2]}</b>
      {m[3]}
    </span>
  ) : (
    <span>{text}</span>
  );
}

/** A row of figure pills (Dec 9 mockup): a dot, the number in bold, what it counts. A pill with a link opens it. */
function Pills({items}: {items: Array<{key: string; dot: string; value: string; label: string; href?: string; title?: string; tone?: 'warn'}>}) {
  return (
    <ul aria-label="At a glance" className="flex flex-wrap items-center gap-2">
      {items.map((p) => {
        const body = (
          <>
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: p.dot}} />
            {p.value && <b className="font-semibold tabular-nums">{p.value}</b>}
            <span className={p.tone ? undefined : 'text-muted-foreground'}>{p.label}</span>
          </>
        );
        const cls = cn(
          'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs',
          p.tone === 'warn'
            ? 'border-transparent font-medium text-[color-mix(in_oklab,var(--status-warn)_85%,var(--foreground))] bg-[color-mix(in_oklab,var(--status-warn)_14%,transparent)]'
            : p.href
              ? 'bg-card shadow-[var(--elev-1)] dark:border-[color-mix(in_oklab,var(--foreground)_22%,transparent)]'
              : 'border-transparent bg-[color-mix(in_oklab,var(--muted)_70%,transparent)]',
        );
        return (
          <li key={p.key} title={p.title}>
            {p.href ? (
              <Link href={p.href} className={cn(cls, 'transition-[border-color,transform] duration-150 hover:border-foreground/25 active:scale-[0.97]')}>
                {body}
              </Link>
            ) : (
              <span className={cls}>{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}



function EmptyCard({icon: Icon, title, children}: {icon: React.ComponentType<{className?: string}>; title: string; children: React.ReactNode}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted ring-1 ring-foreground/5">
          <Icon className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
        <p className="max-w-md text-sm text-muted-foreground text-pretty">{children}</p>
      </CardContent>
    </Card>
  );
}


function DecisionCell({
  line: l,
  reason,
  canDecide,
  pending,
  onApprove,
  onUndo,
  onDialog,
  busy = false,
}: {
  line: RunLine;
  reason: string | null;
  canDecide: boolean;
  pending: boolean;
  /** This row's decision is being saved (Dec 10): the controls say so instead of acting again. */
  busy?: boolean;
  onApprove: () => void;
  onUndo: () => void;
  onDialog: (kind: 'edited' | 'rejected') => void;
}) {
  if (l.state === 'held') {
    return (
      <span className="ml-auto flex max-w-[18rem] flex-wrap items-center justify-end gap-1">
        <ToneChip tone="var(--status-warn)">Needs data</ToneChip>
        {l.holds.map((h) => (
          <span key={h} title={HOLD_LABEL[h].hint} className="text-xs text-muted-foreground">
            {HOLD_LABEL[h].label}
          </span>
        ))}
      </span>
    );
  }
  if (l.state === 'covered') {
    return (
      <span className="flex justify-end whitespace-nowrap" title="Nothing to send.">
        <ToneChip tone={null}>Has enough</ToneChip>
      </span>
    );
  }
  if (busy) {
    return (
      <span role="status" className="flex items-center justify-end gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
        {l.decision === 'pending' ? 'Saving…' : 'Moving back to To decide…'}
      </span>
    );
  }
  if (l.decision !== 'pending') {
    const d = DECISION[l.decision];
    // A line on a PO has shipped. Changing it takes it back off (its shipment is cancelled)
    // until the stock is received or due to have arrived (F12).
    const locked = l.po?.locked ?? false;
    return (
      <span className="flex flex-col items-end gap-1">
        <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          <ToneChip tone={d.tone}>{d.label}</ToneChip>
          {l.po && (
            <Link
              href={`/stock/orders/${l.po.id}`}
              title={l.po.locked ? 'Shipped on this PO and received or due' : 'Shipped on this PO. Undo takes it back off and returns the stock.'}
              className="font-mono text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              {l.po.number}
            </Link>
          )}
          {canDecide && !locked && (
            <button type="button" onClick={onUndo} disabled={pending} className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50">
              <RotateCcw className="size-3" aria-hidden /> Undo
            </button>
          )}
        </span>
        {l.remark && <span className="max-w-[28ch] text-right text-xs text-muted-foreground text-pretty">&ldquo;{l.remark}&rdquo;</span>}
      </span>
    );
  }
  return (
    <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
      {canDecide ? (
        <>
          {reason ? (
            <TodoChip
              quiet
              label="Approve"
              tone="var(--status-good)"
              hint={`Sends ${num(l.suggested ?? 0)} as Coop suggests. ${reason}: hover the note by the number to see how Coop got it. Change or reject it from the ⋯ menu.`}
              onClick={onApprove}
              disabled={pending}
              srSuffix={l.name}
            />
          ) : (
            <TodoChip
              quiet
              label="Approve"
              tone="var(--status-good)"
              hint={`Send ${l.name} as suggested. Use the ⋯ menu to change the number or reject it.`}
              onClick={onApprove}
              disabled={pending}
              srSuffix={l.name}
            />
          )}
          <RowMenu
            name={l.name}
            className="pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100"
            items={[
              {label: 'Change the number…', icon: Pencil, onClick: () => onDialog('edited'), disabled: pending},
              {label: 'Reject this line…', icon: X, onClick: () => onDialog('rejected'), disabled: pending, danger: true},
            ]}
          />
        </>
      ) : (
        <span className="text-xs text-muted-foreground">Waiting for a decision</span>
      )}
    </span>
  );
}

/** The units to send: Coop's number (a button to change it while the line waits), or the decided one. */
function SendValue({line: l, canPick, pending, onEdit, note, working}: {line: RunLine; canPick: boolean; pending: boolean; onEdit: () => void; note?: string | null; working?: React.ReactNode}) {
  return (
    <span className="inline-flex flex-col items-end">
    <span>
      {/* The cap explains the number, so it sits with it, before the digits so they stay
                                    right-aligned (a covered line's chip already says it). */}
                                                                {l.state === 'held' ? (
                                  <span className="text-muted-foreground">—</span>
                                ) : l.decision === 'edited' || l.decision === 'rejected' ? (
                                  <>
                                    <span className="font-semibold">{num(l.finalQty ?? 0)}</span> <span className="text-xs text-muted-foreground line-through">{num(l.suggested ?? 0)}</span>
                                  </>
                                ) : canPick ? (
                                  <button
                                    type="button"
                                    onClick={onEdit}
                                    disabled={pending}
                                    aria-label={`Change the ${num(l.suggested ?? 0)} to send for ${l.name}`}
                                    title="Change the number"
                                    // Dec 10 (owner: "highlight the Send so the user knows what he/she is approving"): a line
                                    // waiting for a decision shows its number in Approve's green, so the button and the
                                    // number it sends read as one.
                                    className={cn(
                                      'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                      l.decision === 'pending'
                                        ? 'bg-[color-mix(in_oklab,var(--status-good)_14%,transparent)] text-base text-[color-mix(in_oklab,var(--status-good)_80%,var(--foreground))] hover:bg-[color-mix(in_oklab,var(--status-good)_22%,transparent)]'
                                        : 'underline decoration-dotted decoration-muted-foreground/60 underline-offset-4 hover:bg-muted hover:decoration-foreground',
                                    )}
                                  >
                                    <Pencil aria-hidden className="size-3 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover/row:opacity-100" />
                                    {num(l.suggested ?? 0)}
                                  </button>
                                ) : (
                                  <span className={cn(l.state === 'send' && 'font-semibold', l.state === 'send' && l.decision === 'pending' && 'rounded-md bg-[color-mix(in_oklab,var(--status-good)_14%,transparent)] px-2 py-0.5 text-base text-[color-mix(in_oklab,var(--status-good)_80%,var(--foreground))]')}>{num(l.suggested ?? 0)}</span>
                                )}
    </span>
      {note && (
        <Hint hint={<span className="block max-w-sm text-left leading-relaxed">{working}</span>}>
          <span className="relative z-10 cursor-help text-[11px] whitespace-nowrap text-[color-mix(in_oklab,var(--status-warn)_85%,var(--foreground))]">{note}</span>
        </Hint>
      )}
    </span>
  );
}

/** The line's name: the repeated product line quiet, the shade in ink, the code a step quieter below. Opens the working. */
function LineName({line: l, reason, working, chart}: {line: RunLine; reason: string | null; working: React.ReactNode; chart?: React.ReactNode}) {
  const {line, shade} = splitName(l.name);
  return (
    // The whole line opens the product's year of sales (the chart link is the row's cover). How Coop got the
    // number is a hover on the reason and on the Send figure (Dec 10, owner: "Check contains a lot of clicks").
    <span className="block text-left">
      <span className="underline-offset-4 decoration-muted-foreground/50 pointer-fine:group-hover/row:underline" title={l.itemCode}>
        {line && <span className="text-muted-foreground">{line} · </span>}
        <span className="font-medium">{shade}</span>
      </span>
      {chart}
      {reason && (
        <Hint hint={<span className="block max-w-sm text-left leading-relaxed">{working}</span>}>
          <span className="relative z-10 block w-fit cursor-help">
            <Exception tone="var(--status-warn)">{reason} · why?</Exception>
          </span>
        </Hint>
      )}
    </span>
  );
}

/** Last year's window: the total leads, the months that make it sit under it. */
function LastYear({line: l}: {line: RunLine}) {
  return <Figure sub={l.lyUnits.length ? lastYearParts(l) : null}>{l.need == null ? <span className="font-normal text-muted-foreground">—</span> : num(l.need)}</Figure>;
}

/** On hand leads; stock already on the way says so under it (it was an unlabelled "+ 5"). */
function OnHand({line: l}: {line: RunLine}) {
  return (
    <Figure sub={l.onTheWay > 0 ? `+${num(l.onTheWay)} on the way` : null}>
      {l.onHand == null ? <span className="font-normal text-muted-foreground">Blank</span> : num(l.onHand)}
    </Figure>
  );
}

/** "Why 53": the line's working, in the meeting's words. */
function Working({line: l, months, lastYear}: {line: RunLine; months: string[]; lastYear: string[]}) {
  if (l.state === 'held') return <>Coop gives no number until this is cleared: {l.holds.map((h) => HOLD_LABEL[h].hint.toLowerCase()).join('; ')}.</>;
  const need = l.need ?? 0;
  const safety = l.safety ?? 0;
  const have = Math.max(0, l.onHand ?? 0) + l.onTheWay;
  const parts = lastYear.map((m, i) => `${monthLabel(m, {month: 'short'})} ${num(l.lyUnits[i] ?? 0)}`).join(' + ');
  const haveText = `${num(l.onHand ?? 0)} on hand (${fmtDay(l.onHandPeriodEnd)} form)${(l.onHand ?? 0) < 0 ? ', counted as 0' : ''}`;
  return (
    <span className="tabular-nums">
      Covers {span(months)}: last year {parts} = {num(need)}. Minus {haveText}
      {l.onTheWay ? ` and ${num(l.onTheWay)} on the way` : ''} = {num(need - have)}. Plus a buffer ({num(safety)}) ={' '}
      <span className="font-medium text-foreground">{num(Math.max(0, need - have + safety))}</span>
      {need - have + safety <= 0 && ', so the store is good for the window'}.
      {l.decidedBy && ` Decided by ${l.decidedBy}${l.decidedAt ? ` on ${stamp(l.decidedAt)}` : ''}.`}
    </span>
  );
}

function ScoreTable({rows, onPick}: {rows: RestockRunData['stores']; onPick: (code: string) => void}) {
  // Most lines still to decide first; done stores last (stock tables audit, Dec 9).
  const sorted = [...rows].sort((a, b) => b.pending - a.pending || a.storeCode.localeCompare(b.storeCode, undefined, {numeric: true}));
  return (
    <section aria-label="Stores" className="flex flex-col gap-3">
      <Card className="py-0">
        <CardContent className="px-0 py-0">
          <TableScroll label="Stores">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className={THEAD}>
                  <th scope="col" className={cn(TH, 'pl-6')}>Store</th>
                  <th scope="col" className={cn(TH, 'text-right')} title="Suggested lines still waiting for your approve, change or reject">
                    To decide
                  </th>
                  <th scope="col" className={cn(TH, 'text-right')}>Units to send</th>
                  <th scope="col" className={cn(TH, 'text-right')} title="Lines the store already has enough for">
                    Has enough
                  </th>
                  <th scope="col" className={cn(TH, 'text-right')}>
                    <span className="inline-flex items-center gap-1">
                      Needs data <InfoTip text="Lines Coop gives no number for until their data is fixed. The Data check tab lists them and why." />
                    </span>
                  </th>
                  <th scope="col" className={cn(TH, 'pl-6 pr-2')}>
                    To do
                  </th>
                  <th scope="col" className="w-8 pr-5" aria-hidden />
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => {
                  const name = r.name ? titleName(r.name) : `Store ${r.storeCode}`;
                  return (
                    <tr
                      key={r.storeCode}
                      data-kept-id={keptId(r.storeCode)}
                      className="group/row relative border-b border-border/50 transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] last:border-b-0 active:scale-[0.995] has-[button:focus-visible]:bg-muted/35 pointer-fine:hover:bg-muted/35 motion-reduce:active:scale-100"
                    >
                      <th scope="row" className={cn(TD, 'pl-6 text-left font-normal')}>
                        <button
                          type="button"
                          data-row
                          onClick={() => onPick(r.storeCode)}
                          aria-label={`Open ${name}'s lines`}
                          className="text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                        >
                          <span className="font-medium">{name}</span> <span className="ml-1 text-xs text-muted-foreground tabular-nums">{r.storeCode}</span>
                        </button>
                      </th>
                      <td className={cn(TD, 'text-right')}>
                        {r.pending ? <span className="text-base font-semibold tabular-nums">{num(r.pending)}</span> : <span className="text-muted-foreground">{r.send ? 'All decided' : '—'}</span>}
                      </td>
                      <td className={cn(TD, 'text-right tabular-nums')}>{num(r.sendUnits)}</td>
                      <td className={cn(TD, 'text-right tabular-nums')}>{num(r.covered)}</td>
                      <td className={cn(TD, 'text-right tabular-nums')}>{num(r.held)}</td>
                      {/* The chip sits above the row's cover button, so its hint opens on hover. */}
                      <td className={cn(TD, 'relative z-10 pl-6 pr-2 whitespace-nowrap')}>
                        {r.pending > 0 ? (
                          <TodoChip
                            label={`Review ${num(r.pending)}`}
                            tone="var(--sheet-2)"
                            hint={`Opens ${name}'s lines, to approve, change or reject the ${num(r.pending)} still waiting.`}
                            onClick={() => onPick(r.storeCode)}
                            srSuffix={name}
                          />
                        ) : r.send > 0 ? (
                          <span className="inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium" style={{color: 'var(--status-good)', background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}>
                            <Check className="size-3.5" aria-hidden /> Decided{r.decided ? ` · ${num(r.approved)} of ${num(r.decided)} as suggested` : ''}
                          </span>
                        ) : null}
                      </td>
                      <td className={cn(TD, 'w-8 pr-5 text-muted-foreground')}>
                        <ChevronRight
                          aria-hidden
                          className="size-4 transition-[transform,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] pointer-fine:group-hover/row:translate-x-[3px] pointer-fine:group-hover/row:text-foreground"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        </CardContent>
      </Card>
    </section>
  );
}

const FIELD =
  'h-9 w-full rounded-md border border-border bg-background px-2.5 text-sm tabular-nums outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60';

function DecideDialog({
  line: l,
  kind,
  pending,
  error,
  onClose,
  onSave,
}: {
  line: RunLine;
  kind: 'edited' | 'rejected';
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (qty: number, remark: string) => void;
}) {
  const [qty, setQty] = useState(String(l.suggested ?? 0));
  const [remark, setRemark] = useState('');
  const n = Number(qty);
  const validQty = kind === 'rejected' || (qty.trim() !== '' && Number.isInteger(n) && n >= 0);
  const valid = validQty && remark.trim().length > 0;
  const where = `${l.name} at ${l.storeName ?? `store ${l.storeCode}`}`;

  return (
    <Modal open onClose={onClose} title={kind === 'edited' ? 'Edit the number' : 'Reject this line'} description={`${where}. Coop suggested ${num(l.suggested ?? 0)}. Your remark is kept so Coop can learn from it later.`}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave(n, remark.trim());
        }}
      >
        {kind === 'edited' && (
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Units to send</span>
            <input id="restock-edit-qty" type="number" inputMode="numeric" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className={FIELD} disabled={pending} autoFocus />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Remark</span>
          <textarea
            id="restock-remark"
            rows={3}
            maxLength={500}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder={kind === 'edited' ? 'Mall sale in December, send more' : 'Store is closing for renovation'}
            className={cn(FIELD, 'h-auto py-2')}
            disabled={pending}
            autoFocus={kind === 'rejected'}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !valid}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            {kind === 'edited' ? 'Save' : 'Reject'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** "Update the suggestions?" with what it changes, in real numbers, before it changes anything. */
function MakeRunDialog({stores, toDecide, decided, cycle, onCancel, onConfirm}: {stores: number; toDecide: number; decided: number; cycle: string; onCancel: () => void; onConfirm: () => void}) {
  const {closing, close} = useModalExit(onCancel);
  const row = (n: number, text: string, tone?: string) => (
    <li className="flex items-baseline gap-3">
      <span className="w-12 shrink-0 text-right font-heading text-xl tabular-nums" style={tone ? {color: tone} : undefined}>
        {num(n)}
      </span>
      <span className="text-sm text-muted-foreground">{text}</span>
    </li>
  );
  return (
    <ModalShell closing={closing} onBackdropClick={close} backdropLabel="Cancel" labelledBy="make-run-title" panelClassName="w-full max-w-md rounded-2xl border bg-popover p-6 shadow-lg">
      <h2 id="make-run-title" className="font-heading text-lg font-semibold">
        Update the suggestions for the {cycle}?
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Coop works out every store&apos;s lines again from the latest counts, including the newer ones.</p>
      <ul className="mt-4 flex flex-col gap-2 rounded-xl bg-muted/40 px-4 py-3">
        {row(stores, stores === 1 ? 'store is worked out again' : 'stores are worked out again')}
        {row(toDecide, toDecide === 1 ? 'line waiting for you gets a fresh number' : 'lines waiting for you get fresh numbers', 'var(--status-warn)')}
        {row(decided, decided === 1 ? 'line you decided keeps its number' : 'lines you decided keep their numbers', 'var(--status-good)')}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">It takes a few seconds. You can keep reading while it works.</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button onClick={onConfirm} autoFocus>
          <PackageCheck className="size-4" /> Update suggestions
        </Button>
      </div>
    </ModalShell>
  );
}
