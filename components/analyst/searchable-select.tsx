'use client';

// A searchable dropdown (combobox) that replaces the native <select> product / order
// pickers, which got hard to scan once the catalog grew past ~30 items. A trigger
// button shows the current selection (or a placeholder); clicking opens a panel with
// an autofocus search box and a scrollable, filtered option list. Picking an option,
// Escape, or a click outside closes it. The panel is portalled with fixed positioning
// (like the row · menu) so it escapes the modal's overflow container and flips above
// the trigger when there is no room below. Styled to match the incumbent selects.
//
// Nov 29: the panel is at least 20rem wide (it used to copy the trigger's width, so a narrow
// trigger, like the store picker's "Other…" next to a code box, squeezed every option to
// "1 · CU…"). `allowCustom` turns it into a combobox for free text too: a typed value that
// isn't listed is offered as "Use “…”", and a value that isn't an option still shows on the
// trigger (the BA field: pick from the roster or type a new name).

import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, ChevronsUpDown, CornerDownLeft, Search, X} from 'lucide-react';
import {cn} from '@/lib/utils';

/** The narrowest the panel gets (20rem), so options stay readable under a narrow trigger. */
const PANEL_MIN = 320;

export interface SearchableOption {
  value: string;
  label: string;
  hint?: string;
  /** What the trigger shows when this is picked, if shorter than the list label. */
  short?: string;
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  ariaLabel,
  className,
  allowCustom = false,
  suggest,
  searchPlaceholder = 'Search…',
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  /** Free text too: offer a typed value that isn't listed, and show an unlisted value as is. */
  allowCustom?: boolean;
  /** Close matches for what's typed (spelling slips a plain text filter misses), listed first. */
  suggest?: (query: string) => SearchableOption[];
  searchPlaceholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const selected = options.find((o) => o.value === value);
  const shown = (selected?.short ?? selected?.label) ?? (allowCustom && value ? value : null);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-2 text-left text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring disabled:cursor-default disabled:opacity-60 disabled:hover:border-border',
          !shown && 'text-muted-foreground',
          open && 'border-ring',
          className,
        )}
      >
        <span className="truncate">{shown ?? placeholder}</span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <SearchablePanel
          anchor={btnRef.current}
          options={options}
          value={value}
          allowCustom={allowCustom}
          suggest={suggest}
          searchPlaceholder={searchPlaceholder}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function SearchablePanel({
  anchor,
  options,
  value,
  allowCustom,
  suggest,
  searchPlaceholder,
  onPick,
  onClose,
}: {
  anchor: HTMLElement | null;
  options: SearchableOption[];
  value: string;
  allowCustom: boolean;
  suggest?: (query: string) => SearchableOption[];
  searchPlaceholder: string;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{left: number; top: number; width: number} | null>(null);

  const q = query.trim().toLowerCase();
  const matches = q
    ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q))
    : options;
  const typed = query.trim();
  // Close matches the text filter missed (a misspelling), first: the recorded name is the likely one.
  const close = q && suggest ? suggest(typed).filter((o) => !matches.some((m) => m.value === o.value)) : [];
  // A typed value that isn't exactly an option is offered too: first when nothing else fits (so
  // Enter uses what was typed), after the real names when something does.
  const custom = allowCustom && typed && !options.some((o) => o.label.toLowerCase() === typed.toLowerCase() || o.value.toLowerCase() === typed.toLowerCase());
  const customRow = {value: typed, label: typed, custom: true};
  const named = [...close, ...matches];
  const filtered: Array<SearchableOption & {custom?: boolean}> = custom ? (named.length ? [...named, customRow] : [customRow]) : named;

  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const a = anchor.getBoundingClientRect();
    const m = ref.current.getBoundingClientRect();
    const gap = 6, pad = 8;
    const width = Math.min(Math.max(a.width, PANEL_MIN), window.innerWidth - pad * 2);
    const left = Math.max(pad, Math.min(a.left, window.innerWidth - width - pad));
    let top = a.bottom + gap;
    if (top + m.height > window.innerHeight - pad) {
      const above = a.top - gap - m.height;
      top = above >= pad ? above : Math.max(pad, window.innerHeight - m.height - pad);
    }
    setPos({left, top, width});
  }, [anchor, filtered.length]);

  // Focus the search once the panel is placed: on the first render it is visibility:hidden
  // (waiting for its position), and a hidden input can't take focus.
  const placed = pos != null;
  useEffect(() => {
    if (placed) inputRef.current?.focus({preventScroll: true});
  }, [placed]);

  // Keep wheel scrolling inside the list. overscroll-contain covers the list's own
  // edges, but wheeling over the search row (or a list too short to scroll) would
  // still chain to the modal / page behind, so swallow those here. Needs a native
  // non-passive listener; React's onWheel can't preventDefault.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const list = listRef.current;
      const canScroll = list && list.contains(e.target as Node) && list.scrollHeight > list.clientHeight;
      if (!canScroll) e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, {passive: false});
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && anchor && !anchor.contains(e.target as Node)) onClose();
    };
    // Capture Escape before the surrounding modal's own listener so it only closes
    // this popover, not the whole dialog.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    // Close on scroll of the page / modal body, but ignore scrolling inside our own
    // option list.
    const onScroll = (e: Event) => {
      if (ref.current && ref.current.contains(e.target as Node)) return;
      onClose();
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [anchor, onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={ref}
      style={{position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: pos?.width, visibility: pos ? 'visible' : 'hidden'}}
      className="z-[60] overflow-hidden rounded-md border bg-popover text-left shadow-lg"
      role="listbox"
    >
      <div className="flex items-center gap-2 border-b px-2.5 py-2">
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const o = filtered[active];
              if (o) onPick(o.value);
            }
          }}
          placeholder={searchPlaceholder}
          aria-label="Search options"
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <ul ref={listRef} className="max-h-72 overflow-y-auto overscroll-contain py-1">
        {value && !q && (
          <li>
            <button
              type="button"
              onClick={() => onPick('')}
              className="flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5 shrink-0" /> Clear selection
            </button>
          </li>
        )}
        {filtered.length === 0 ? (
          <li className="px-3 py-2 text-sm text-muted-foreground">No matches.</li>
        ) : (
          filtered.map((o, i) => (
            <li key={o.custom ? `custom:${o.value}` : o.value}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                onClick={() => onPick(o.value)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors',
                  i === active ? 'bg-muted' : 'hover:bg-muted',
                )}
              >
                {o.custom ? (
                  <span className="flex min-w-0 items-center gap-2">
                    <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate">
                      Use <span className="font-medium">“{o.label}”</span>
                    </span>
                  </span>
                ) : (
                  <span className="flex min-w-0 items-center gap-2">
                    <Check className={cn('size-3.5 shrink-0 text-primary', o.value === value ? 'opacity-100' : 'opacity-0')} />
                    <span className="truncate">{o.label}</span>
                  </span>
                )}
                {o.custom ? (
                  <span className="shrink-0 text-[11px] text-muted-foreground">new name</span>
                ) : (
                  o.hint && <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">{o.hint}</span>
                )}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>,
    document.body,
  );
}
