'use client';

import {useEffect, useRef, useState, useTransition} from 'react';
import {Check, X} from 'lucide-react';
import {cancelSyncJob, confirmSyncReview, createSyncJob} from '@/src/shopee-sync-actions';
import {detailText, stripModel, type StripStep} from '@/src/shopee-sync/strip-model';
import type {ShopeeSyncStatus} from '@/src/shopee-sync/status';
import {cn} from '@/lib/utils';
import {InfoTip} from './info-tip';
import {RemoteBrowser, TONE} from './shopee-sync-card';

// The Sales week sync strip (SALES-WEEK-01 W2, owner's v9 mock `.sync`): one line under the filter bar. Left: "Loaded through <day>" and
// "Last run <ago>". Middle: Requested → Exporting → Importing → Done, quiet (small muted dots) when idle, live while a sync runs (the
// step pulses, a timer counts). Right: Sync now. A thin view: every word and state comes from src/shopee-sync/strip-model.ts, which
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
        <ol aria-label="Sync steps" className={cn('relative grid grid-cols-4 transition-opacity duration-200', m.quiet && 'opacity-55')}>
          {m.steps.map((s, i) => (
            <li
              key={s.label}
              aria-current={s.state === 'now' ? 'step' : undefined}
              className={cn(
                'relative flex flex-col items-center gap-1.5 text-center text-xs',
                // the line joining this step to the one before it
                'before:absolute before:right-1/2 before:z-0 before:h-0.5 before:w-full before:transition-colors before:duration-300 first:before:hidden',
                m.quiet ? 'before:top-1.5' : 'before:top-2.5',
                s.state === 'done' || s.state === 'now' ? 'before:bg-primary' : 'before:bg-[var(--border)]',
                s.state === 'todo' ? 'text-muted-foreground' : s.state === 'bad' ? 'text-destructive' : 'text-foreground',
                (s.state === 'now' || s.state === 'wait' || s.state === 'bad') && 'font-semibold',
              )}
            >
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
        {!m.quiet && focus?.sub && <p className="mt-1.5 text-center text-[11px] tabular-nums text-muted-foreground md:hidden">{focus.label}: {focus.sub}</p>}
        </div>
        <p className="sr-only" aria-live="polite">
          {spoken}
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
