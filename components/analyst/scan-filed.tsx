'use client';

import {useContext, useEffect, useId, useRef, useState, useSyncExternalStore} from 'react';
import Link from 'next/link';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import type {MonthCount, ScanFiledSummary} from '@/src/goldline-scan-filed';
import {scanPulseAction} from '@/app/uploads/actions';
import {CalendarCheck} from 'lucide-react';
import {cn} from '@/lib/utils';
import {NavBadgesContext, refreshNavBadges} from '@/components/analyst/next-step';
import {nextStep} from '@/src/goldline-flow';

// "Scan filed" (peak-end plan P1, Nov 30). The end of a scan is what a reviewer remembers, so
// the last commit gets a moment of its own: the sheets drop into a tray, a "Counted" stamp
// presses down, and the scan's real tally counts up. Seen about once per scan, so it can take
// ~1.2s; a click on the card skips to the end. Under reduced motion it shows finished, no
// movement. The host lives in the /uploads layout (like the commit handoff), so it survives the
// review remounting after the commit.

let current: (ScanFiledSummary & {at: number}) | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function showScanFiled(s: ScanFiledSummary) {
  current = {...s, at: Date.now()};
  emit();
}

function dismiss() {
  current = null;
  emit();
}

export function ScanFiledHost() {
  const s = useSyncExternalStore(subscribe, () => current, () => null);
  if (!s) return null;
  return <ScanFiledCard key={s.at} s={s} />;
}

const COUNT_DELAY_MS = 640;
const COUNT_MS = 700;

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Counts 0 → n with an ease-out once the stamp has landed; `skip` jumps to n. */
export function useCountUp(n: number, skip: boolean) {
  const [v, setV] = useState(() => (skip || reducedMotion() ? n : 0));
  useEffect(() => {
    if (skip || reducedMotion()) {
      setV(n);
      return;
    }
    let raf = 0;
    const start = performance.now() + COUNT_DELAY_MS;
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / COUNT_MS));
      setV(Math.round(n * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [n, skip]);
  return v;
}

export const fmt = (n: number) => n.toLocaleString('en-US');
export const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

function monthName(month: string | null): string | null {
  if (!month) return null;
  const d = new Date(`${month}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString('en-US', {month: 'long'});
}

/** One figure of an end card, counting up once the stamp has landed. Shared with SalesFiledPanel. */
export function Tally({n, label, skip}: {n: number; label: string; skip: boolean}) {
  const v = useCountUp(n, skip);
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 rounded-xl bg-muted/60 px-2 py-3">
      <span className="font-heading text-2xl font-semibold tracking-tight tabular-nums">{fmt(v)}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

/** The job after something is filed: SKU linking when there is something to link, else Reconcile. */
export function useNextAfterFiled(reconcileHref = '/stock/audit'): {href: string; label: string} {
  const badges = useContext(NavBadgesContext);
  const next = badges ? nextStep('uploads', {uploads: 0, skus: badges.skus ?? 0, writtenIn: badges.writtenIn ?? 0, flags: badges.flagsOpen}) : null;
  return next && next.step !== 'reconcile' ? {href: next.href, label: next.label} : {href: reconcileHref, label: 'Next: Reconcile'};
}

function ScanFiledCard({s}: {s: ScanFiledSummary}) {
  const titleId = useId();
  const {closing, close} = useModalExit(dismiss);
  const [skip, setSkip] = useState(false);
  const primary = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    primary.current?.focus({preventScroll: true});
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const month = monthName(s.month);
  const reconcileHref = s.month ? `/stock/audit?month=${s.month}` : '/stock/audit';
  // The next job after a filed scan, in the order Justin works (Dec 14): SKU linking when this or an earlier scan
  // left SKUs or written-in products to link, else Reconcile. The commit may have added written-ins, so the drawer's
  // counts are fetched again now; until they arrive the button says Reconcile.
  useEffect(() => refreshNavBadges(), []);
  const {href: nextHref, label: nextLabel} = useNextAfterFiled(reconcileHref);
  const aside = [
    s.setAside ? `${fmt(s.setAside)} set aside (blanks and sales sheets)` : null,
    s.unread ? `${fmt(s.unread)} couldn’t be read` : null,
  ].filter(Boolean);

  return (
    <ModalShell
      closing={closing}
      onBackdropClick={close}
      labelledBy={titleId}
      panelClassName="max-h-[calc(100dvh-2rem)] w-full max-w-[26rem] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover px-6 pt-6 pb-5 text-center text-popover-foreground shadow-[0_24px_60px_-24px_rgb(0_0_0/0.45)]"
    >
      {/* A click on the card while it plays skips to the end (the buttons still work). */}
      <div data-skip={skip || undefined} className="filed group/filed flex flex-col items-center" onPointerDown={() => setSkip(true)}>
        <FiledIllustration />
        <h2 id={titleId} className="mt-2 font-heading text-lg font-semibold tracking-tight text-balance">
          {s.name} is filed
        </h2>
        <p className="mt-1 text-sm text-muted-foreground text-pretty">
          Every page is in Inventory.{month ? ` Reconcile has ${month} now.` : ' Reconcile has it now.'}
        </p>
        <div className="filed-tally mt-5 grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
          <Tally n={s.pages} label={plural(s.pages, 'page')} skip={skip} />
          <Tally n={s.committedPages} label="committed" skip={skip} />
          <Tally n={s.rows} label={plural(s.rows, 'row')} skip={skip} />
          <Tally n={s.stores} label={plural(s.stores, 'store')} skip={skip} />
        </div>
        {s.yourFixes > 0 && (
          <p className="mt-4 text-sm">
            You fixed <span className="font-semibold tabular-nums">{fmt(s.yourFixes)}</span> {plural(s.yourFixes, 'reading')} on this scan.
          </p>
        )}
        {aside.length > 0 && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            {aside.map((a, i) => (
              <span key={a} className="whitespace-nowrap">
                {i > 0 && ' · '}
                {a}
              </span>
            ))}
          </p>
        )}
        {s.monthCount && <MonthBand m={s.monthCount} />}
        {s.dropId && <Pulse dropId={s.dropId} pages={s.pages} />}
        <div className="mt-6 flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/uploads"
            onClick={dismiss}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium transition-[background-color,transform] duration-150 ease-out hover:bg-muted active:scale-[0.97] motion-reduce:active:scale-100"
          >
            Back to uploads
          </Link>
          <Link
            ref={primary}
            href={nextHref}
            onClick={dismiss}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-[background-color,transform] duration-150 ease-out outline-none hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:active:scale-100"
          >
            {nextLabel}
          </Link>
        </div>
      </div>
    </ModalShell>
  );
}

// The tray, three sheets dropping in, and the stamp. Same paper language as the drop zone's
// UploadIllustration: sheets in the card colour with lines mixed from the text colour, so it
// reads in light and dark alike. Motion lives in globals.css (.filed-*), transform + opacity only.
const ink = (pct: number) => `color-mix(in oklab, var(--foreground) ${pct}%, transparent)`;

export function FiledIllustration({stamp = 'Counted', className = 'w-56'}: {stamp?: string; className?: string}) {
  const sheet = (i: number, x: number, rot: number) => (
    <g key={i} className="filed-sheet" style={{['--i' as string]: i, transformOrigin: `${x + 36}px 90px`}}>
      <g transform={`rotate(${rot} ${x + 36} 70)`}>
        <rect x={x} y={22} width={72} height={86} rx={7} fill="var(--card)" stroke={ink(20)} />
        <rect x={x + 9} y={31} width={30} height={5} rx={2.5} fill="var(--primary)" opacity={0.55} />
        {[0, 1, 2, 3, 4].map((r) => (
          <g key={r}>
            <rect x={x + 9} y={44 + r * 10} width={r % 2 ? 22 : 30} height={4} rx={2} fill={ink(14)} />
            <rect x={x + 46} y={43 + r * 10} width={16} height={6} rx={1.5} fill="none" stroke={ink(18)} />
          </g>
        ))}
      </g>
    </g>
  );
  return (
    <svg viewBox="0 0 260 136" aria-hidden className={cn('h-auto', className)} style={{overflow: 'visible'}}>
      {/* back lip of the tray */}
      <path d="M38 96 L58 74 H202 L222 96 Z" fill={ink(7)} />
      {sheet(0, 82, -6)}
      {sheet(1, 96, 3)}
      {sheet(2, 88, -1)}
      {/* front of the tray, over the sheets */}
      <path d="M34 96 H226 L216 128 H44 Z" fill="var(--card)" stroke={ink(22)} strokeLinejoin="round" />
      <rect x={104} y={106} width={52} height={6} rx={3} fill={ink(12)} />
      {/* the stamp */}
      <g className="filed-stamp" style={{transformOrigin: '196px 46px'}}>
        <circle className="filed-ring" cx={196} cy={46} r={30} fill="none" stroke="var(--status-good)" strokeWidth={2} opacity={0} />
        <g transform="rotate(-10 196 46)">
          <circle cx={196} cy={46} r={27} fill="color-mix(in oklab, var(--status-good) 12%, var(--card))" stroke="var(--status-good)" strokeWidth={2.5} />
          <circle cx={196} cy={46} r={22} fill="none" stroke="var(--status-good)" strokeWidth={1} strokeDasharray="2 2.5" opacity={0.7} />
          <path d="M184 44.5l7 7 13.5-14" fill="none" stroke="var(--status-good)" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
          <text x={196} y={63} textAnchor="middle" fontSize={7.5} fontWeight={600} letterSpacing={0.4} fill="var(--status-good)">
            {stamp}
          </text>
        </g>
      </g>
    </svg>
  );
}

/** "Month counted" (P4): the month against its BA stores. Complete is the rare, biggest moment:
 *  a filled band that rises in after the tally. Otherwise the goal in view: who's left. */
function MonthBand({m}: {m: MonthCount}) {
  const name = monthName(m.month) ?? m.month;
  const left = m.missing.slice(0, 2).join(' and ') + (m.missing.length > 2 ? ` and ${m.missing.length - 2} more` : '');
  return (
    <div
      className={cn('filed-month mt-4 flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left', m.complete ? '' : 'bg-muted/60')}
      style={m.complete ? {background: 'color-mix(in oklab, var(--status-good) 14%, transparent)'} : undefined}
    >
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full"
        style={{background: m.complete ? 'var(--status-good)' : 'color-mix(in oklab, var(--foreground) 8%, transparent)', color: m.complete ? 'var(--card)' : 'var(--muted-foreground)'}}
      >
        <CalendarCheck className="size-4.5" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold">
          {m.complete ? `${name} is counted` : `${name}: ${m.counted} of ${m.expected} stores counted`}
        </span>
        <span className="text-xs text-pretty text-muted-foreground">
          {m.complete ? `Every store with a BA sent its form (${m.expected} of ${m.expected}).` : `Still to come: ${left}.`}
        </span>
      </span>
    </div>
  );
}

/** P4: one tap, no form. The answer is saved for this scan and can be changed. */
function Pulse({dropId, pages}: {dropId: string; pages: number}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [saved, setSaved] = useState<boolean | null>(null);
  const pick = (answer: 'smooth' | 'okay' | 'rough') => {
    setPicked(answer);
    setSaved(null);
    scanPulseAction({company: null, dropId, answer, pages})
      .then((r) => setSaved(r.ok))
      .catch(() => setSaved(false));
  };
  const opts = [
    {k: 'smooth', label: 'Smooth'},
    {k: 'okay', label: 'Okay'},
    {k: 'rough', label: 'Rough'},
  ] as const;
  return (
    <div className="mt-4 flex w-full flex-col items-center gap-2">
      <span className="text-xs text-muted-foreground" id={`pulse-${dropId}`}>
        {saved ? 'Thanks. That helps us make the next one smoother.' : saved === false ? 'Couldn’t save that. Try again?' : 'How did this scan go?'}
      </span>
      <div role="group" aria-labelledby={`pulse-${dropId}`} className="flex gap-1.5">
        {opts.map((o) => (
          <button
            key={o.k}
            type="button"
            aria-pressed={picked === o.k}
            onClick={() => pick(o.k)}
            className={cn(
              'h-8 rounded-full border px-3.5 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100',
              picked === o.k ? 'border-transparent bg-foreground text-background' : 'border-border bg-background hover:bg-muted',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
