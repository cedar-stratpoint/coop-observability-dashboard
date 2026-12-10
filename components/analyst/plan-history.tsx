'use client';

import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {POP_BTN} from './cell-popover';
import {FOLLOWS_TEXT, groupByDay, type CellRef, type HistoryItem} from '@/src/plan-history';

// BHR-10 Slice B: the History drawer (right side, an overlay: the grid never moves) and the little status line with Undo that follows a save.
// Approved look and copy: the owner's mockup (2026-12-03). Entries newest first by day; Revert puts the old number back as a NEW entry.

/** What the drawer hands the page for one entry: the cell's value now (what Revert expects), and the two actions. */
export interface HistoryActions {
  canEdit: boolean;
  /** Pesos the cell holds now, null = empty (what the revert save expects). */
  currentOf: (cell: CellRef) => number | null;
  show: (item: HistoryItem) => void;
  revert: (item: HistoryItem) => void;
  /** The entry being reverted right now (its button waits). */
  busy: string | null;
}

const BADGE = 'ml-1.5 inline-flex items-center rounded-full bg-[var(--amber-bg)] px-2 py-px align-middle text-[10.5px] font-medium text-[var(--bhr-warn)]';

/** The entries, grouped by day. Presentational: the drawer shell and the tests both render it. */
export function HistoryList({items, now, actions, filterLabel}: {items: HistoryItem[]; now?: number; actions: HistoryActions; filterLabel?: string}) {
  const groups = groupByDay(items, now);
  if (groups.length === 0) return <p data-testid="history-empty" className="px-4 py-6 text-sm text-muted-foreground">{filterLabel ? 'No changes to this cell yet.' : 'No changes yet.'}</p>;
  return (
    <div>
      {groups.map((g) => (
        <section key={g.day} aria-label={g.label}>
          <h3 className="sticky top-0 z-10 border-b border-border bg-muted px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.07em] text-muted-foreground">{g.label}</h3>
          <ul>
            {g.items.map((it) => {
              const cur = it.cell ? actions.currentOf(it.cell) : null;
              const canRevert = actions.canEdit && it.revertible && !it.closedMonth && !it.superseded && it.cell && cur !== it.oldValue;
              return (
                <li key={it.key} data-history-entry={it.cell ? `${it.cell.metric}|${it.cell.month}` : it.action} className="flex gap-3 border-b border-border px-4 py-3">
                  <span aria-hidden className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">{it.who.initials}</span>
                  <div className="grid min-w-0 flex-1 gap-1 text-[13px] leading-snug">
                    <div className="font-medium [overflow-wrap:anywhere]">{it.what}{it.badge && <span className={BADGE}>{it.badge}</span>}</div>
                    <div className="text-xs text-muted-foreground">{it.who.name} · {it.time}</div>
                    {it.cell && (
                      <div className="tabular-nums">
                        {it.oldText ? <s className="text-muted-foreground">{it.oldText}</s> : <span className="text-muted-foreground">empty</span>} → <b className="font-semibold">{it.newText ?? 'empty'}</b>
                      </div>
                    )}
                    {it.adjusted && <div data-history-adjusted className="tabular-nums text-[12.5px] text-muted-foreground [overflow-wrap:anywhere]">{it.adjusted}</div>}
                    {it.reason && <div className="text-xs text-muted-foreground">“{it.reason}”</div>}
                    {it.cell && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <button type="button" data-history-show className={POP_BTN} onClick={() => actions.show(it)}>Show in grid</button>
                        {canRevert && <button type="button" data-history-revert disabled={actions.busy === it.key} className={POP_BTN} onClick={() => actions.revert(it)}>Revert</button>}
                        {actions.canEdit && it.revertible && it.closedMonth && <span data-history-closed className="inline-flex min-h-7 items-center text-xs text-muted-foreground">Month closed</span>}
                        {actions.canEdit && it.follows && <span data-history-follows className="inline-flex min-h-7 items-center text-xs text-muted-foreground">{FOLLOWS_TEXT}</span>}
                        {actions.canEdit && it.revertible && !it.closedMonth && it.superseded && <span data-history-superseded className="inline-flex min-h-7 items-center text-xs text-muted-foreground">Superseded</span>}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The drawer. An overlay on the right with a scrim: focus moves in on open and is trapped, Escape and the scrim close it, and focus goes back to what
 * opened it. `filter` narrows it to one cell (a chip with a cross clears it).
 */
export function HistoryDrawer({items, filter, filterName, onClearFilter, onClose, actions, returnTo}: {/** What gets focus back on close (the cell button that opened it: its popover is gone by then). Default: what had focus. */ returnTo?: HTMLElement | null; items: HistoryItem[]; filter: CellRef | null; filterName: string | null; onClearFilter: () => void; onClose: () => void; actions: HistoryActions}) {
  const panel = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!mounted) return;
    const opener = returnTo ?? (document.activeElement as HTMLElement | null);
    panel.current?.querySelector<HTMLElement>('[data-history-close]')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const els = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (els.length === 0) return;
      const first = els[0], last = els[els.length - 1], at = document.activeElement;
      if (!panel.current.contains(at)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); opener?.focus?.({preventScroll: true}); };
  }, [mounted]);
  if (!mounted) return null;
  const shown = filter ? items.filter((i) => i.cell?.month === filter.month && i.cell.metric === filter.metric) : items;
  return createPortal(
    <>
      <div data-history-scrim aria-hidden onClick={onClose} className="fixed inset-0 z-[75] bg-foreground/30" />
      <aside ref={panel} role="dialog" aria-modal="true" aria-label="P&L history" data-testid="history-drawer"
        className="fixed inset-y-0 right-0 z-[76] flex w-[min(420px,100vw)] flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="font-serif text-lg font-normal">History</h2>
          <button type="button" data-history-close aria-label="Close history" onClick={onClose} className="inline-flex size-9 items-center justify-center rounded-full hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary max-md:size-11"><X className="size-4" aria-hidden /></button>
        </div>
        <div className="border-b border-border px-4 py-2 text-xs text-muted-foreground">
          {filter && filterName
            ? <span className="flex flex-wrap items-center gap-2">Showing one cell:
              <span className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2.5 pr-1 font-medium text-foreground">{filterName}
                <button type="button" data-history-clear aria-label="Show all changes" onClick={onClearFilter} className="inline-flex size-5 items-center justify-center rounded-full hover:bg-accent max-md:size-8"><X className="size-3" aria-hidden /></button>
              </span></span>
            : 'Every change to the report, newest first. Revert puts the old number back as a new entry; nothing is deleted.'}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto"><HistoryList items={shown} actions={actions} filterLabel={filter ? filterName ?? '' : undefined} /></div>
      </aside>
    </>, document.body);
}

/**
 * The status after a save: one polite live region, with Undo when the save can be taken back. It leaves by itself after a few seconds. Portalled to
 * <body> (BHR-11: inside the page an ancestor can make `position: fixed` relative to itself, which put it thousands of pixels down on a phone), and on a
 * phone it sits above the bottom navigation (h-16 plus the safe area) so Undo can be tapped.
 */
export function SaveToast({text, onUndo, onDone, undoLabel = 'Undo', ms = 6000}: {text: string; onUndo?: () => void; onDone: () => void; /** BHR-11: the action's word ("Back to edit" after "show in grid"). */ undoLabel?: string; ms?: number}) {
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; });
  // Hovering or focusing the toast pauses its timer (WCAG 2.2.1); it restarts, in full, when the pointer or focus leaves. A used Undo cannot be pressed twice.
  const [held, setHeld] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => { setUsed(false); setHeld(false); }, [text, onUndo]);
  useEffect(() => { if (!text || held) return; const t = setTimeout(() => doneRef.current(), ms); return () => clearTimeout(t); }, [text, onUndo, held, ms]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const toast = (
    <div role="status" aria-live="polite" data-testid="save-toast" className={cn('pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px)+0.75rem)] z-[80] flex justify-center px-4 md:bottom-4', !text && 'hidden')}>
      {text && (
        <div onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
          className="pointer-events-auto flex max-w-[min(520px,100%)] items-center gap-3 rounded-2xl border border-border bg-popover py-1.5 pl-4 pr-2 text-[13px] md:rounded-full text-popover-foreground shadow-md">
          <span>{text}</span>
          {onUndo && <button type="button" data-toast-undo disabled={used} className={POP_BTN} onClick={() => { setUsed(true); onUndo(); }}>{undoLabel}</button>}
        </div>
      )}
    </div>
  );
  return mounted ? createPortal(toast, document.body) : toast;
}
