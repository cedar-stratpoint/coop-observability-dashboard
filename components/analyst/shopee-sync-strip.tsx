'use client';

import {useEffect, useId, useRef, useState, useTransition} from 'react';
import {Check, ChevronDown, Minus, X} from 'lucide-react';
import {cancelSyncJob, confirmSyncReview, createSyncJob} from '@/src/shopee-sync-actions';
import {detailText, stripModel, type StripLine, type StripStep} from '@/src/shopee-sync/strip-model';
import type {ActivityItem, ItemMark} from '@/src/shopee-sync/activity-model';
import type {ShopeeSyncStatus} from '@/src/shopee-sync/status';
import {cn} from '@/lib/utils';
import {InfoTip} from './info-tip';
import {RemoteBrowser, TONE} from './shopee-sync-card';

// The Sales week sync strip (SALES-WEEK-01 W2, owner's v9 mock `.sync`): one line under the filter bar. Left: "Loaded through <day>" and
// "Last run <ago>". Middle: the stepper (Requested → Reports → Orders → Done for a worker that sends its plan, else Requested → Exporting →
// Importing → Done), quiet (small muted dots) when idle, live while a sync runs. Each connector is a progress bar for the step before it
// (plan 2026-12-11, owner: "I'd like the line to be a progress bar"): it fills as that phase's items finish, or shimmers slowly when the
// amount is not known. Under it, one activity line (what the worker is on, its clock) and "Show items (N)". Right: Sync now. A thin view: every word and state comes from src/shopee-sync/strip-model.ts, which
// reads the same job states and rules as the Overview card. No password field anywhere: an admin signs in through the remote browser.

const PRESS = 'transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:not-disabled:scale-[0.97] outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

function Dot({step, quiet, index}: {step: StripStep; quiet: boolean; index: number}) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative z-[1] grid place-items-center rounded-full border-2 bg-card text-[11px] font-bold transition-[width,height,background-color,border-color] duration-200',
        quiet ? 'size-3.5 border-0 text-[0px]' : 'size-[22px]',
        step.state === 'done' && 'border-primary bg-primary text-primary-foreground',
        step.state === 'now' && 'border-primary text-primary motion-safe:animate-[sync-step-pulse_1.4s_cubic-bezier(0.23,1,0.32,1)_infinite]',
        step.state === 'wait' && 'border-[var(--amber-fg)] bg-[var(--amber-bg)] text-[var(--bhr-warn)]',
        step.state === 'bad' && 'border-destructive bg-destructive text-background',
        step.state === 'todo' && (quiet ? 'bg-border' : 'border-[color-mix(in_oklab,var(--border)_60%,var(--muted-foreground))] text-muted-foreground'),
      )}
    >
      {!quiet && (step.state === 'done' ? <Check className="size-3" strokeWidth={3} /> : step.state === 'bad' ? <X className="size-3" strokeWidth={3} /> : step.state === 'wait' ? '!' : index + 1)}
    </span>
  );
}

/** The connector into a step: a progress bar for the work of the step before it. Fill is transform-only (scaleX), 300 ms ease-out; the
 *  global reduced-motion rule makes it a jump. Indeterminate = a slow sweep, a faint full line under reduced motion. */
function Connector({line, quiet}: {line: StripLine; quiet: boolean}) {
  const bar = line.kind === 'fill' ? line.bar : null;
  const live = line.kind === 'indeterminate';
  return (
    <span
      {...(bar ? {role: 'progressbar', 'aria-valuemin': 0, 'aria-valuenow': bar.now, 'aria-valuemax': bar.max, 'aria-valuetext': bar.text, 'aria-label': bar.text} : live ? {role: 'progressbar', 'aria-label': 'Working, size not known yet'} : {'aria-hidden': true})}
      className={cn(
        'absolute right-1/2 z-0 w-full overflow-hidden rounded-full bg-[var(--border)]',
        quiet ? 'top-1.5 h-0.5' : 'top-[9px] h-1',
      )}
    >
      {line.kind === 'fill' ? (
        <span className="absolute inset-0 origin-left rounded-full bg-primary transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]" style={{transform: `scaleX(${line.ratio})`}} />
      ) : (
        <span className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-primary/70 motion-safe:animate-[review-sweep_2.4s_cubic-bezier(0.65,0,0.35,1)_infinite] motion-reduce:w-full motion-reduce:opacity-45" />
      )}
    </span>
  );
}

/** One item's mark: ✓ done (muted), a breathing dot (now), a hollow dot (not started), ✗ failed (the only red), ! review, a dash stopped. */
function Mark({mark}: {mark: ItemMark}) {
  if (mark === 'done') return <Check aria-hidden className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={2.5} />;
  if (mark === 'bad') return <X aria-hidden className="size-3.5 shrink-0 text-destructive" strokeWidth={2.75} />;
  if (mark === 'stopped') return <Minus aria-hidden className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={2.5} />;
  if (mark === 'warn') return <span aria-hidden className="grid size-3.5 shrink-0 place-items-center text-[11px] font-bold text-[var(--bhr-warn)]">!</span>;
  return (
    <span aria-hidden className="grid size-3.5 shrink-0 place-items-center">
      <span className={cn('size-1.5 rounded-full', mark === 'now' ? 'bg-primary motion-safe:animate-[sync-step-pulse_1.4s_cubic-bezier(0.23,1,0.32,1)_infinite]' : 'border border-[color-mix(in_oklab,var(--border)_50%,var(--muted-foreground))]')} />
    </span>
  );
}
const MARK_SR: Record<ItemMark, string> = {done: 'done', bad: 'failed', stopped: 'stopped', warn: 'needs review', now: 'in progress', todo: 'not started'};
const ITEM_TEXT: Record<ItemMark, string> = {done: 'text-muted-foreground', stopped: 'text-muted-foreground', todo: 'text-muted-foreground', bad: 'text-destructive', warn: 'text-[var(--bhr-warn)]', now: 'font-medium text-foreground'};

function ItemText({i, showLabel}: {i: ActivityItem; showLabel: boolean}) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', ITEM_TEXT[i.mark])}>
      <Mark mark={i.mark} />
      <span className="min-w-0">
        {showLabel && <span className={cn(i.mark === 'done' || i.mark === 'stopped' || i.mark === 'todo' ? 'text-foreground/80' : undefined)}>{i.label}</span>}
        {i.reason && (i.mark !== 'done' || !showLabel) && <span className="tabular-nums">{showLabel ? ': ' : ''}{i.reason}</span>}
        <span className="sr-only">, {MARK_SR[i.mark]}</span>
      </span>
    </span>
  );
}

/** "Show items": Sales reports (one row per window, its files inline) and Shopee orders (one row per week). */
function ItemList({items, id}: {items: ActivityItem[]; id: string}) {
  const reports = items.filter((i) => i.group === 'reports');
  const orders = items.filter((i) => i.group === 'orders');
  const windows = [...new Set(reports.map((i) => i.window))];
  const head = 'mb-1.5 text-xs font-medium text-muted-foreground';
  return (
    <div id={id} className="mt-3 grid gap-x-10 gap-y-4 border-t border-border pt-3 text-[13px] md:grid-cols-2">
      {reports.length > 0 && (
        <section aria-label="Sales reports">
          <h3 className={head}>Sales reports</h3>
          <ul className="flex flex-col gap-1.5">
            {windows.map((w) => (
              <li key={w} className="grid grid-cols-[minmax(0,11.5rem)_minmax(0,1fr)] gap-3 max-md:grid-cols-1 max-md:gap-0.5">
                <span className="tabular-nums text-foreground">{w}</span>
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  {reports.filter((i) => i.window === w).map((i) => <ItemText key={i.key} i={i} showLabel />)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {orders.length > 0 && (
        <section aria-label="Shopee orders">
          <h3 className={head}>Shopee orders</h3>
          <ul className="flex flex-col gap-1.5">
            {orders.map((i) => (
              <li key={i.key} className="grid grid-cols-[minmax(0,11.5rem)_minmax(0,1fr)] gap-3">
                <span className="tabular-nums text-foreground">{i.window}</span>
                <ItemText i={i} showLabel={false} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const OPEN_KEY = 'coop-sync-items-open';

const SR: Record<StripStep['state'], string> = {done: 'done', now: 'in progress', wait: 'waiting on a person', bad: 'stopped here', todo: 'not started'};

export function ShopeeSyncStrip({status, now, refresh}: {status: ShopeeSyncStatus; now: Date; refresh: () => Promise<void>}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const live = Boolean(status.currentJob);

  // The timer ticks every second only while a sync runs (the poll is every 3 s, the shared clock every 15 s).
  const [tick, setTick] = useState<Date | null>(null);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setTick(new Date()), 1000);
    return () => clearInterval(t);
  }, [live]);
  const clock = live && tick && tick > now ? tick : now;
  const m = stripModel(status, clock);

  // "Loaded through" lights up for a moment when a sync moves it forward.
  const prevLoaded = useRef(status.loadedThrough);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    const was = prevLoaded.current;
    prevLoaded.current = status.loadedThrough;
    if (!was || !status.loadedThrough || status.loadedThrough <= was) return;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 1200);
    return () => clearTimeout(t);
  }, [status.loadedThrough]);

  const run = (fn: () => Promise<{ok: boolean; error?: string}>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? 'Something went wrong. Try again.');
      await refresh();
    });
  const job = status.currentJob ?? status.lastJob;
  const focus = m.steps.find((s) => s.state !== 'done' && s.state !== 'todo');
  // Read out when the step changes, not every timer tick.
  const spoken = live || !m.quiet ? (focus ? `Shopee sync: ${focus.label}, ${SR[focus.state]}.` : '') : '';
  const reason = !live && m.button.disabled && m.button.reason;
  const failedItems = m.items?.filter((i) => i.mark === 'bad').length ?? 0;
  // Read out phase changes and failures, never the clock.
  const spokenFull = spoken && failedItems ? `${spoken} ${failedItems} item${failedItems === 1 ? '' : 's'} failed.` : spoken;

  // The item list is collapsed by default and remembered for the session.
  const listId = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      setOpen(sessionStorage.getItem(OPEN_KEY) === '1');
    } catch {}
  }, []);
  const toggle = () =>
    setOpen((o) => {
      try {
        sessionStorage.setItem(OPEN_KEY, o ? '0' : '1');
      } catch {}
      return !o;
    });
  const below = m.activity ?? (m.end ? {text: m.end, tone: failedItems ? ('fail' as const) : ('muted' as const)} : null);

  return (
    <section aria-label="Shopee data sync" className="mb-6 rounded-[12px] border border-border bg-card py-3 pl-[18px] pr-3.5 max-md:px-4">
      <div className="grid items-center gap-7 md:grid-cols-[auto_minmax(0,1fr)_auto] max-md:grid-cols-1 max-md:gap-3.5">
        <div className="min-w-0">
          <b
            className={cn(
              '-mx-1.5 block w-fit rounded-md px-1.5 py-px text-sm font-semibold text-foreground',
              flash ? 'bg-primary/15' : 'bg-transparent motion-safe:transition-[background-color] motion-safe:duration-[600ms]',
            )}
          >
            {m.loaded}
          </b>
          <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
            {m.lastRun}
            {m.behind && <span className="font-medium text-[var(--bhr-warn)]">· {m.behind}</span>}
            <InfoTip text={detailText(status, clock)} />
          </span>
        </div>

        <div className="min-w-0">
        <ol aria-label="Sync steps" className={cn('relative grid transition-opacity duration-200', m.quiet && 'opacity-55')} style={{gridTemplateColumns: `repeat(${m.steps.length}, minmax(0, 1fr))`}}>
          {m.steps.map((s, i) => (
            <li
              key={s.label}
              aria-current={s.state === 'now' ? 'step' : undefined}
              className={cn(
                'relative flex flex-col items-center gap-1.5 text-center text-xs',
                s.state === 'todo' ? 'text-muted-foreground' : s.state === 'bad' ? 'text-destructive' : 'text-foreground',
                (s.state === 'now' || s.state === 'wait' || s.state === 'bad') && 'font-semibold',
              )}
            >
              {/* the line joining this step to the one before it: the progress of the step before */}
              {i > 0 && m.lines[i - 1] && <Connector line={m.lines[i - 1]} quiet={m.quiet} />}
              <Dot step={s} quiet={m.quiet} index={i} />
              <span>
                {s.label}
                <span className="sr-only">, {SR[s.state]}</span>
                {!m.quiet && <small className="block min-h-3.5 text-[11px] max-md:hidden font-normal tabular-nums text-muted-foreground">{s.sub ?? ''}</small>}
              </span>
            </li>
          ))}
        </ol>
        {/* phone: the step's timer or note on one line under the stepper, instead of wrapping under a narrow step */}
        {!m.quiet && !below && focus?.sub && <p className="mt-1.5 text-center text-[11px] tabular-nums text-muted-foreground md:hidden">{focus.label}: {focus.sub}</p>}
        {(below || m.items) && (
          <div className="mt-2.5 flex items-start justify-between gap-x-4 gap-y-1 max-md:flex-col max-md:items-stretch">
            {below ? (
              <p
                className={cn(
                  'flex min-w-0 items-start gap-2 text-[13px] leading-5 tabular-nums',
                  below.tone === 'live' ? 'text-foreground' : below.tone === 'warn' ? 'font-medium text-[var(--bhr-warn)]' : below.tone === 'fail' ? 'text-foreground/80' : 'text-muted-foreground',
                )}
              >
                {below.tone === 'live' && <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary motion-safe:animate-[sync-step-pulse_1.4s_cubic-bezier(0.23,1,0.32,1)_infinite]" />}
                {below.tone === 'warn' && <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[var(--bhr-warn)]" />}
                <span className="min-w-0">{below.text}</span>
              </p>
            ) : (
              <span />
            )}
            {m.items && m.items.length > 0 && (
              <button
                type="button"
                onClick={toggle}
                aria-expanded={open}
                aria-controls={listId}
                className={cn(PRESS, 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[13px] font-medium text-primary hover:bg-accent max-md:h-11 max-md:w-full max-md:justify-center max-md:rounded-[10px]')}
              >
                {open ? 'Hide items' : `Show items (${m.items.length})`}
                <ChevronDown aria-hidden className={cn('size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]', open && 'rotate-180')} />
              </button>
            )}
          </div>
        )}
        </div>
        <p className="sr-only" aria-live="polite">
          {spokenFull}
        </p>

        <div className="flex items-center gap-2 max-md:w-full">
          {m.cancel && job && (
            <button type="button" disabled={pending} onClick={() => run(() => cancelSyncJob(job.id))} className={cn(PRESS, 'h-[38px] rounded-full px-3.5 text-sm font-medium text-muted-foreground hover:not-disabled:bg-accent hover:not-disabled:text-foreground disabled:opacity-50 max-md:h-11')}>
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={m.button.disabled || pending}
            onClick={() => run(() => createSyncJob())}
            aria-describedby={reason ? 'shopee-strip-reason' : undefined}
            className={cn(
              PRESS,
              'h-[38px] whitespace-nowrap rounded-full border border-primary/40 bg-card px-[18px] text-sm font-semibold text-primary hover:not-disabled:bg-accent max-md:h-11 max-md:flex-1',
              live ? 'disabled:cursor-progress disabled:opacity-75' : 'disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            {pending && !live ? 'Starting…' : m.button.label}
          </button>
        </div>
      </div>

      {open && m.items && m.items.length > 0 && <ItemList items={m.items} id={listId} />}

      {(m.notice || reason || error) && (
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
          {m.notice && (
            <div className="flex flex-wrap items-start gap-x-3 gap-y-2" role="status">
              {/* the remote browser box below already says "Shopee needs your sign-in" */}
              {!m.notice.remote && <span className={cn('inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold', TONE[m.notice.tone])}>{m.notice.title}</span>}
              <p className="min-w-0 flex-1 basis-[28ch] text-[13px] text-foreground/75">{m.notice.body}</p>
              {m.notice.actions.includes('confirm') && job && (
                <button type="button" disabled={pending} onClick={() => run(() => confirmSyncReview(job.id))} className={cn(PRESS, 'h-9 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 max-md:h-11 max-md:w-full')}>
                  Confirm and apply
                </button>
              )}
            </div>
          )}
          {m.notice?.remote && <RemoteBrowser status={status} />}
          {reason && (
            <p id="shopee-strip-reason" className="text-[13px] text-muted-foreground">
              {reason}
            </p>
          )}
          {error && (
            <p role="alert" className="text-[13px] font-medium text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
