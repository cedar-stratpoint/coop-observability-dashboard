'use client';

import {useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode} from 'react';
import {Download, Minus, Plus} from 'lucide-react';
import {cn} from '@/lib/utils';
import type {PoMark, PoPaper} from '@/src/goldline-po-form-data';
import type {PoSheet} from '@/src/goldline-po-form-xlsx';

// The PO form as printed (owner QA, Nov 30): the workbook drawn page by page, the way it
// prints (its own column widths, row heights, bold headings, the QTY / DESCRIPTION pairs),
// so a reviewer reads the real form, not a list. Every line Coop read is marked: green when
// its product is on the form, struck through when it was switched off, amber when nothing in
// the catalog matched. Picking a line picks its product in the list beside it; picking a
// product scrolls here to its line. The paper stays white in dark mode: it's a document.

export type MarkState = 'on' | 'off';

// Fixed inks on white paper (the theme tokens flip in dark mode; the paper doesn't).
const INK = {good: '#336C4F', warn: '#8F5E0B', crit: '#A8412B', text: '#1d1b17', muted: '#6b665d'};
const tintOf = (hex: string, a: number) => `color-mix(in oklab, ${hex} ${a}%, transparent)`;

type Props = {
  paper: Extract<NonNullable<PoPaper>, {kind: 'sheet'}>;
  /** On / off for a product's line; null hides the mark (product not in this list). */
  stateOf: (item: string) => MarkState | null;
  nameOf: (item: string) => string;
  selected: string | null;
  /** Bumped when the list asks to show `selected`, so a repeat pick scrolls again. */
  seq: number;
  onPick?: (item: string) => void;
  /** Under the paper: what's picked and its switch. */
  footer?: ReactNode;
  className?: string;
};

export function PoPaperView({paper, stateOf, nameOf, selected, seq, onPick, footer, className}: Props) {
  const pages = paper.sheets;
  const [page, setPage] = useState(pages[0]?.page ?? '');
  const [zoom, setZoom] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);

  const marksBy = useMemo(() => {
    const m = new Map<string, PoMark[]>();
    for (const k of paper.marks) {
      const key = `${k.page}|${k.row}|${k.column}`;
      m.set(key, [...(m.get(key) ?? []), k]);
    }
    return m;
  }, [paper.marks]);
  const pageOf = useMemo(() => new Map(paper.marks.filter((m) => m.item).map((m) => [m.item as string, m.page])), [paper.marks]);
  const sheet = pages.find((p) => p.page === page) ?? pages[0];
  const natural = sheet ? sheet.widths.reduce((a, b) => a + b, 0) + 48 : 800;

  // Fit the page to the panel's width; the zoom buttons scale from there.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setFit(Math.min(1.35, Math.max(0.4, (el.clientWidth - 24) / natural)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [natural]);

  // The list picked a product: turn to its page, then bring its line to the middle.
  useEffect(() => {
    if (!selected) return;
    const p = pageOf.get(selected);
    if (p && p !== page) {
      setPage(p);
      return; // the page change re-runs this
    }
    const box = scroller.current;
    const el = box?.querySelector<HTMLElement>(`[data-items~="${CSS.escape(selected)}"]`);
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({top: box.scrollTop + r.top - b.top - b.height / 2 + r.height / 2, left: Math.max(0, box.scrollLeft + r.left - b.left - 24), behavior: reduced ? 'auto' : 'smooth'});
    // seq: a repeat pick of the same product scrolls again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, seq, page]);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const m of paper.marks) if (m.unmatched || (m.item && stateOf(m.item))) c.set(m.page, (c.get(m.page) ?? 0) + 1);
    return c;
  }, [paper.marks, stateOf]);

  const scale = fit * zoom;
  return (
    <div className={cn('flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-3 py-2">
        <div role="tablist" aria-label="Pages of the PO form" className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5">
          {pages.map((p) => (
            <button
              key={p.page}
              type="button"
              role="tab"
              aria-selected={p.page === sheet?.page}
              onClick={() => setPage(p.page)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-[color,background-color] duration-150',
                p.page === sheet?.page ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground pointer-fine:hover:text-foreground',
              )}
            >
              {titlePage(p.page)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Legend />
          <span aria-hidden className="mx-1 h-4 w-px bg-border" />
          <IconButton label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))} disabled={zoom <= 0.6}>
            <Minus className="size-3.5" />
          </IconButton>
          <button type="button" onClick={() => setZoom(1)} className="w-11 rounded-md py-1 text-center text-[11px] text-muted-foreground tabular-nums pointer-fine:hover:bg-muted" title="Fit to width">
            {Math.round(zoom * 100)}%
          </button>
          <IconButton label="Zoom in" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))} disabled={zoom >= 2.5}>
            <Plus className="size-3.5" />
          </IconButton>
          {paper.fileUrl && (
            <a href={paper.fileUrl} className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary pointer-fine:hover:bg-muted" title="Download the original file">
              <Download aria-hidden className="size-3.5" />
              Original
            </a>
          )}
        </div>
      </div>
      <div ref={scroller} className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-muted/60 p-3" aria-label={sheet ? `${titlePage(sheet.page)} of the PO form` : undefined}>
        {sheet && (
          <div key={sheet.page} className="tab-panel-in mx-auto w-fit" style={{zoom: scale} as CSSProperties}>
            <Sheet sheet={sheet} marksBy={marksBy} stateOf={stateOf} nameOf={nameOf} selected={selected} onPick={onPick} />
          </div>
        )}
      </div>
      {footer}
      <span className="sr-only" aria-live="polite">
        {sheet ? `${counts.get(sheet.page) ?? 0} read lines on ${titlePage(sheet.page)}` : ''}
      </span>
    </div>
  );
}

export const titlePage = (p: string) => p.replace(/\s+/g, ' ').trim().toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

function Sheet({
  sheet,
  marksBy,
  stateOf,
  nameOf,
  selected,
  onPick,
}: {
  sheet: PoSheet;
  marksBy: Map<string, PoMark[]>;
  stateOf: (item: string) => MarkState | null;
  nameOf: (item: string) => string;
  selected: string | null;
  onPick?: (item: string) => void;
}) {
  const cols = sheet.widths.map((w) => `${w}px`).join(' ');
  return (
    <div
      className="rounded-[3px] bg-white px-6 py-7 shadow-[0_1px_2px_rgb(0_0_0/0.08),0_8px_24px_-8px_rgb(0_0_0/0.25)]"
      style={{color: INK.text, fontFamily: 'Arial, Helvetica, sans-serif', fontSize: 11, lineHeight: 1.25}}
    >
      {sheet.rows.map((row) => (
        <div key={row.r} className="grid" style={{gridTemplateColumns: cols, minHeight: Math.max(4, row.h)}}>
          {row.cells.map((cell, i) => {
            // Text spills over empty neighbours, the way the sheet prints, up to the next filled cell.
            const next = row.cells[i + 1]?.c ?? sheet.widths.length;
            const col = sheet.desc.indexOf(cell.c);
            const marks = col >= 0 ? (marksBy.get(`${sheet.page}|${row.r}|${col}`) ?? []).filter((m) => m.unmatched || (m.item && stateOf(m.item))) : [];
            const items = marks.flatMap((m) => (m.item ? [m.item] : []));
            const state: 'on' | 'off' | 'unmatched' | null = items.length ? (items.some((it) => stateOf(it) === 'on') ? 'on' : 'off') : marks.length ? 'unmatched' : null;
            const picked = selected != null && items.includes(selected);
            const style: CSSProperties = {gridColumn: `${cell.c + 1} / ${next + 1}`, fontWeight: cell.bold ? 700 : undefined, fontStyle: cell.italic ? 'italic' : undefined, textAlign: cell.center ? 'center' : undefined};
            const text = <span className="block overflow-hidden whitespace-pre">{cell.text}</span>;
            if (!state) {
              return (
                <div key={cell.c} className="min-w-0 self-center" style={style}>
                  {text}
                </div>
              );
            }
            const ink = state === 'on' ? INK.good : state === 'off' ? INK.crit : INK.warn;
            const title =
              state === 'unmatched'
                ? 'Nothing in the catalog matched this line'
                : items.map((it) => `${nameOf(it)}: ${stateOf(it) === 'on' ? 'on the form' : 'switched off'}`).join('\n');
            const pick = () => {
              if (!items.length || !onPick) return;
              // A cell with two read lines: each click moves to the next.
              const at = selected ? items.indexOf(selected) : -1;
              onPick(items[(at + 1) % items.length]);
            };
            return (
              <button
                key={cell.c}
                type="button"
                data-items={items.join(' ')}
                onClick={pick}
                disabled={!items.length || !onPick}
                title={title}
                aria-pressed={picked}
                className={cn(
                  'relative -mx-1 min-w-0 self-stretch rounded-[3px] px-1 text-left outline-none transition-[background-color,box-shadow] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-[#1d1b17]/60 disabled:cursor-default',
                  state === 'off' && 'line-through decoration-1',
                  picked && 'po-mark-picked',
                )}
                style={{
                  ...style,
                  background: tintOf(ink, picked ? 24 : state === 'on' ? 8 : 15),
                  boxShadow: picked ? `inset 0 0 0 1.5px ${ink}` : state === 'unmatched' ? `inset 0 -1.5px 0 ${tintOf(ink, 70)}` : undefined,
                  textDecorationColor: state === 'off' ? ink : undefined,
                }}
              >
                {text}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Legend() {
  const dot = (c: string, label: string, strike?: boolean) => (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="size-2.5 rounded-[3px]" style={{background: tintOf(c, 35), boxShadow: `inset 0 0 0 1px ${tintOf(c, 70)}`}} />
      <span className={cn(strike && 'line-through')}>{label}</span>
    </span>
  );
  return (
    <span className="hidden items-center gap-3 px-1 text-[11px] text-muted-foreground xl:inline-flex">
      {dot(INK.good, 'On')}
      {dot(INK.crit, 'Off', true)}
      {dot(INK.warn, 'No match')}
    </span>
  );
}

function IconButton({label, onClick, disabled, children}: {label: string; onClick: () => void; disabled?: boolean; children: ReactNode}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-7 place-items-center rounded-md text-muted-foreground transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.94] disabled:opacity-40 pointer-fine:hover:bg-muted pointer-fine:hover:text-foreground"
    >
      {children}
    </button>
  );
}

/** A PDF form: the file itself (no line marks; a PDF is read by the model, not by cell). */
export function PoPdfView({url, className}: {url: string; className?: string}) {
  return (
    <div className={cn('flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card', className)}>
      <iframe src={url} title="The PO form" className="min-h-0 w-full flex-1 bg-muted" />
    </div>
  );
}
