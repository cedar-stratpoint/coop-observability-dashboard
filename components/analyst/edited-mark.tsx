'use client';

import {useCallback, useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {cn} from '@/lib/utils';

const W = 260, GAP = 6, EDGE = 8;

/**
 * BHR-10: the "edited" mark on a typed-over P&L cell. A small amber dot in the cell's corner; the whole corner strip is the button (24px wide, the
 * cell's height: 44px on a phone). It opens a small popover that says what the line would show without the edit ("Edited · Formula gives ₱55.1k")
 * and holds Reset beside it (Proximity). Focus moves to Reset on open; Escape or a tap outside closes it and gives focus back to the dot.
 * `onReset` = null: a viewer, the mark only explains (no Reset). Portalled to <body>, so the grid's sticky and overflow containers never clip it.
 */
export function EditedMark({text, label, onReset, pending = false}: {text: string; label: string; onReset: (() => void) | null; pending?: boolean}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const reset = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{left: number; top: number} | null>(null);
  const close = useCallback((refocus: boolean) => { setOpen(false); if (refocus) btn.current?.focus(); }, []);
  const place = useCallback(() => {
    if (!btn.current || !pop.current) return;
    const r = btn.current.getBoundingClientRect(), h = pop.current.offsetHeight, w = pop.current.offsetWidth;
    const left = Math.min(Math.max(EDGE, r.left), window.innerWidth - w - EDGE);
    const below = r.bottom + GAP + h <= window.innerHeight - EDGE || r.top - GAP - h < EDGE;
    setPos({left, top: below ? r.bottom + GAP : r.top - GAP - h});
  }, []);
  useLayoutEffect(() => { if (open) { place(); reset.current?.focus({preventScroll: true}); } else setPos(null); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } };
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!btn.current?.contains(t) && !pop.current?.contains(t)) close(false); };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open, close, place]);

  return (
    <>
      <button ref={btn} type="button" data-edited-mark aria-label={label} aria-expanded={open} aria-controls={open ? id : undefined} aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        className="group absolute inset-y-0 left-0 z-[1] flex w-6 items-start justify-start pl-1 pt-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
        <span aria-hidden className="block size-1.5 rounded-full bg-[var(--amber-fg)] transition-transform duration-150 ease-out group-hover:scale-125 motion-reduce:transition-none" />
      </button>
      {open && createPortal(
        <div ref={pop} id={id} role="dialog" aria-label={label} style={{position: 'fixed', left: pos?.left ?? 0, top: pos?.top ?? 0, maxWidth: W, visibility: pos ? 'visible' : 'hidden'}}
          onBlur={(e) => { const to = e.relatedTarget as Node | null; if (!to || (!pop.current?.contains(to) && !btn.current?.contains(to))) close(false); }}
          className="z-[70] flex w-max items-center gap-3 rounded-md border border-border bg-popover py-1.5 pl-3 pr-1.5 text-left text-xs font-normal normal-case leading-snug tracking-normal text-popover-foreground shadow-md">
          <span>{text}</span>
          {onReset && (
            <button ref={reset} type="button" data-reset disabled={pending} onClick={() => { close(true); onReset(); }}
              className="min-h-7 shrink-0 rounded-full border border-border bg-card px-3 text-xs font-medium transition-[border-color,transform] duration-150 ease-out enabled:hover:border-primary enabled:active:scale-[0.97] disabled:opacity-50 motion-reduce:transition-none max-md:min-h-11 max-md:px-4">Reset</button>
          )}
        </div>, document.body)}
    </>
  );
}

/** The amber "edited" look of a typed-over cell (style-guide --amber-bg, the "review required" tag colour). */
export const EDITED_CELL = cn('bg-[var(--amber-bg)] text-[var(--bhr-warn)]');
