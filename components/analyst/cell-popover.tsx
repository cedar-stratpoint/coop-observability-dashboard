'use client';

import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {cn} from '@/lib/utils';

const W = 300, GAP = 6, EDGE = 12;

/**
 * BHR-10: the small panel a grid cell opens on click (a synced cell's warning, a computed cell's formula, an edited cell's Reset). An OVERLAY:
 * portalled to <body> with fixed positioning, so it never moves the table and no sticky or overflow container clips it. Placed under the cell,
 * right edges aligned (above it when there is no room). On open the first button takes focus; Escape closes and gives focus back to the cell,
 * a click outside or focus leaving it closes it.
 */
export function CellPopover({anchor, onClose, label, role = 'dialog', initialFocus = 'button', children, className}: {anchor: HTMLElement | null; onClose: (refocus: boolean) => void; label: string; role?: 'dialog' | 'alertdialog'; /** Selector of the element that takes focus on open (default: the first button; a warning focuses its safe choice). */ initialFocus?: string; children: React.ReactNode; className?: string}) {
  // The latest onClose, read by the listeners below, so a new function each render never re-binds them.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{left: number; top: number} | null>(null);
  const place = useCallback(() => {
    if (!anchor || !pop.current) return;
    const td = anchor.closest('td');
    // A cell spanning the whole row (a one-value setting) anchors to its own button, not to the full-width cell.
    const spanning = !!td && td.colSpan > 1;
    const r = (td && !spanning ? td : anchor).getBoundingClientRect(), h = pop.current.offsetHeight, w = pop.current.offsetWidth;
    const left = Math.min(window.innerWidth - w - EDGE, Math.max(EDGE, spanning ? r.left : r.right - w));
    const below = r.bottom + GAP + h <= window.innerHeight - EDGE || r.top - GAP - h < EDGE;
    setPos({left, top: below ? r.bottom + GAP : r.top - GAP - h});
  }, [anchor]);
  useLayoutEffect(() => { place(); }, [place]);
  // Focus once the panel is placed and visible: it first renders hidden (no position yet), and a browser refuses focus on a hidden element.
  const focused = useRef(false);
  useEffect(() => {
    if (!pos || focused.current) return;
    focused.current = true;
    pop.current?.querySelector<HTMLElement>(initialFocus)?.focus({preventScroll: true});
  }, [pos, initialFocus]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(true); } };
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!pop.current?.contains(t) && !anchor?.contains(t)) closeRef.current(false); };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [anchor, place]);
  return createPortal(
    <div ref={pop} role={role} aria-label={label} data-cell-popover style={{position: 'fixed', left: pos?.left ?? 0, top: pos?.top ?? 0, maxWidth: `min(${W}px, calc(100vw - ${EDGE * 2}px))`, visibility: pos ? 'visible' : 'hidden'}}
      onBlur={(e) => { const to = e.relatedTarget as Node | null; if (to && !pop.current?.contains(to) && !anchor?.contains(to)) closeRef.current(false); }}
      className={cn('z-[70] grid w-max gap-2 rounded-lg border border-border bg-popover px-3.5 py-3 text-left text-[13px] font-normal normal-case leading-snug tracking-normal text-popover-foreground shadow-md', className)}>
      {children}
    </div>, document.body);
}

/** A button in a cell popover: 28px tall (44px on a phone), quiet by default, filled for the one action the popover is for. */
export const POP_BTN = 'min-h-7 rounded-full border border-border bg-card px-3 text-xs font-medium transition-[border-color,transform] duration-150 ease-out enabled:hover:border-primary enabled:active:scale-[0.97] disabled:opacity-50 motion-reduce:transition-none max-md:min-h-11 max-md:px-4';
export const POP_BTN_PRIMARY = 'border-primary bg-primary text-primary-foreground enabled:hover:border-primary';
