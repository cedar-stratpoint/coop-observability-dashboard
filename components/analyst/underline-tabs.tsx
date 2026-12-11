'use client';

import {createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import Link from 'next/link';
import {cn} from '@/lib/utils';

// One tab bar for a page's views (owner QA, Nov 30: Restock, Flags and BAs each drew tabs their
// own way, and switching snapped). One indicator glides to the tab you pick: at once on click,
// before a linked view has loaded, and it carries on from where it was when the new page mounts
// (the last position is kept for a few seconds per bar), so it never jumps back and forth. A
// soft pill shows the tab under the pointer; every tab keeps the same weight, so labels never
// shift. Pair the content with <TabPanel> for a gentle fade up. Reduced motion: no glide.

export type TabItem = {key: string; label: ReactNode; count?: number; href?: string};

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const MEMORY_MS = 4000;

type Box = {left: number; width: number};

function readMemory(id: string): Box | null {
  try {
    const raw = window.sessionStorage.getItem(`coop:tabs:${id}`);
    if (!raw) return null;
    const m = JSON.parse(raw) as Box & {at: number};
    return Date.now() - m.at < MEMORY_MS ? {left: m.left, width: m.width} : null;
  } catch {
    return null;
  }
}
function writeMemory(id: string, box: Box) {
  try {
    window.sessionStorage.setItem(`coop:tabs:${id}`, JSON.stringify({...box, at: Date.now()}));
  } catch {
    /* ignore */
  }
}
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A page around linked tabs can listen for the clicked tab (Restock shows its skeleton at once). */
export const TabPendingContext = createContext<((key: string) => void) | null>(null);

export function UnderlineTabs({
  id,
  tabs,
  active,
  onChange,
  label,
  className,
}: {
  /** Stable name for this bar ("restock"), so a linked switch glides on across pages. */
  id: string;
  tabs: TabItem[];
  active: string;
  /** In-page tabs. Tabs with `href` navigate instead. */
  onChange?: (key: string) => void;
  label: string;
  className?: string;
}) {
  // The tab shown as current: the clicked one at once, before a linked page has arrived.
  const [shown, setShown] = useState(active);
  const onPending = useContext(TabPendingContext);
  const [lastActive, setLastActive] = useState(active);
  if (active !== lastActive) {
    setLastActive(active);
    setShown(active);
  }
  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<string, HTMLElement>());
  const [box, setBox] = useState<Box | null>(null);
  const [animate, setAnimate] = useState(false);

  const measure = (key: string): Box | null => {
    const el = tabRefs.current.get(key);
    return el ? {left: el.offsetLeft, width: el.offsetWidth} : null;
  };

  // First paint: start where this bar's indicator last was (a linked switch), then glide here.
  useLayoutEffect(() => {
    const target = measure(shown);
    if (!target) return;
    const from = readMemory(id);
    if (from && !reduced() && (from.left !== target.left || from.width !== target.width)) {
      setBox(from);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          setAnimate(true);
          setBox(target);
        }),
      );
    } else {
      setBox(target);
      requestAnimationFrame(() => setAnimate(!reduced()));
    }
    // Mount only: later moves go through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Later switches (and resizes): follow the shown tab.
  useLayoutEffect(() => {
    const follow = () => {
      const b = measure(shown);
      if (b) setBox(b);
    };
    follow();
    const ro = new ResizeObserver(follow);
    if (listRef.current) ro.observe(listRef.current);
    return () => ro.disconnect();
  }, [shown, tabs.length]);

  const pick = (key: string) => {
    const b = measure(key);
    if (b) writeMemory(id, b);
    setShown(key);
  };

  const base =
    'group/tab relative inline-flex h-11 shrink-0 items-center gap-2 px-3.5 text-sm font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:text-foreground';
  return (
    <div ref={listRef} data-tabs role={onChange ? 'tablist' : undefined} aria-label={label} className={cn('relative flex gap-1 border-b border-border', className)}>
      {tabs.map((t) => {
        const on = t.key === shown;
        const inner = (
          <>
            {/* Hover / focus pill, inset from the rule so the indicator stays clean. */}
            <span
              aria-hidden
              className="absolute inset-x-0.5 top-1.5 bottom-1.5 rounded-lg bg-muted/0 transition-colors duration-200 pointer-fine:group-hover/tab:bg-muted/70 group-focus-visible/tab:bg-muted/70 group-focus-visible/tab:ring-2 group-focus-visible/tab:ring-ring/40"
            />
            <span className="relative">{t.label}</span>
            {t.count != null && (
              <span
                className={cn(
                  'relative rounded-full px-1.5 py-px text-[11px] tabular-nums transition-colors duration-200',
                  on ? 'bg-primary/15 text-foreground' : 'bg-muted text-muted-foreground',
                )}
              >
                {t.count}
              </span>
            )}
          </>
        );
        const cls = cn(base, on ? 'text-foreground' : 'text-muted-foreground pointer-fine:hover:text-foreground');
        const ref = (el: HTMLElement | null) => {
          if (el) tabRefs.current.set(t.key, el);
          else tabRefs.current.delete(t.key);
        };
        return t.href ? (
          <Link key={t.key} ref={ref} href={t.href} aria-current={on ? 'page' : undefined} onClick={(e) => {
              pick(t.key);
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) onPending?.(t.key);
            }} className={cls}>
            {inner}
          </Link>
        ) : (
          <button
            key={t.key}
            ref={ref}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => {
              pick(t.key);
              onChange?.(t.key);
            }}
            className={cls}
          >
            {inner}
          </button>
        );
      })}
      {box && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-[-1px] left-0 h-0.5 rounded-full bg-primary"
          style={{
            width: box.width - 12,
            transform: `translateX(${box.left + 6}px)`,
            transition: animate ? `transform 300ms ${EASE}, width 300ms ${EASE}` : 'none',
          }}
        />
      )}
    </div>
  );
}

/** The content under a tab bar: fades up a touch when the tab changes (keyed by `tab`). */
export function TabPanel({tab, className, children}: {tab: string; className?: string; children: ReactNode}) {
  return (
    <div key={tab} className={cn('tab-panel-in', className)}>
      {children}
    </div>
  );
}
