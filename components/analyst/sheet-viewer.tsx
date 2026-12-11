'use client';

// The spreadsheet behind a sales upload, shown inside Coop (owner QA, Dec 1: opening a Watsons .xlsx
// downloaded it, so nobody could look at what was loaded). Laid out like Excel, using the page's full
// width: column letters and row numbers stay pinned while the sheet scrolls both ways, one tab per
// sheet, a search that keeps only the rows containing the text, and paging for the big sheets.
// Downloading stays one click away, and only when asked.

import {useEffect, useState} from 'react';
import {Download, Search, Sheet} from 'lucide-react';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {columnName, sheetLook} from '@/src/sheet-columns';
import type {SheetPage} from '@/src/goldline-sheet-preview';
import {cn} from '@/lib/utils';

const NUMERIC = /^-?[\d,]*\.?\d+%?$/;

export function SheetViewer({uploadId, filename}: {uploadId: string; filename: string}) {
  // The page on screen. A new page keeps the last one up (dimmed) until it arrives.
  const [data, setData] = useState<SheetPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sheetIx, setSheetIx] = useState('0');
  const [q, setQ] = useState('');
  // The search sent to the server, a beat after typing stops.
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 250);
    return () => window.clearTimeout(t);
  }, [q]);
  const [page, setPage] = useState(1);
  const [size, setSize] = usePageSize('sheet-viewer', 100);

  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new request clears the last failure
    setFailed(null);
    setLoading(true);
    const qs = new URLSearchParams({sheet: sheetIx, q: query, offset: String((page - 1) * size), limit: String(size)});
    fetch(`/api/goldline/uploads/${encodeURIComponent(uploadId)}/sheet?${qs}`)
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as (SheetPage & {error?: string}) | null;
        if (!live) return;
        if (!r.ok || !j || j.error) return setFailed(j?.error ?? 'Couldn’t load the file. Please try again.');
        setData(j);
      })
      .catch(() => live && setFailed('Couldn’t load the file. Please try again.'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [uploadId, attempt, sheetIx, query, page, size]);

  const sheetInfo = data?.sheets[data.sheet] ?? null;
  // Each sheet's colour: on its tab, and as a rule over the grid so the sheet on screen stays named.
  const look = data && sheetInfo ? sheetLook(sheetInfo.name, data.sheet) : null;
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / size));
  const safePage = Math.min(page, pageCount);
  const shown = data?.rows ?? [];
  const cols = data ? Array.from({length: data.cols}, (_, i) => i) : [];
  const rule = look && data && data.sheets.length > 1 ? {boxShadow: `inset 0 2px 0 ${look.color}`} : undefined;

  return (
    <section aria-label="Spreadsheet" className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sheet aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <h2 className="truncate text-sm font-medium" title={filename}>
            {filename}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Search this sheet</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Find a store, SKU or name"
              className="h-8 w-64 rounded-md border border-border bg-background pr-2.5 pl-8 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 max-sm:w-full"
            />
          </label>
          <a
            href={`/api/goldline/uploads/${encodeURIComponent(uploadId)}/file`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-sm font-medium transition-[border-color,transform] duration-150 ease-out active:scale-[0.97] pointer-fine:hover:border-foreground/25"
            title="Save the original file to this computer"
          >
            <Download aria-hidden className="size-3.5" /> Download
          </a>
        </div>
      </header>

      {data && data.sheets.length > 1 && (
        <div className="border-b border-border px-4 py-2.5">
          <SegmentedControl
            ariaLabel="Sheets in this file"
            tint
            value={sheetIx}
            onChange={(v) => {
              setSheetIx(v);
              setPage(1);
            }}
            options={data.sheets.map((s, i) => {
              const l = sheetLook(s.name, i);
              return {value: String(i), label: s.name, dot: l.color, count: s.rows, hint: `${l.use} ${s.rows.toLocaleString('en-US')} rows with data${s.truncated ? ', showing the first ones' : ''}.`};
            })}
          />
        </div>
      )}

      {failed ? (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center text-sm">
          <p className="text-muted-foreground">{failed}</p>
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className="rounded-md border border-border px-3 py-1.5 font-medium transition-transform duration-150 ease-out active:scale-[0.97]">
            Try again
          </button>
        </div>
      ) : !data ? (
        <div role="status" aria-busy="true" aria-label="Loading the spreadsheet" className="skel-shell flex flex-col gap-2 p-4">
          {Array.from({length: 14}, (_, i) => (
            <div key={i} className="flex gap-2">
              <div className="skel-bone h-5 w-10 rounded" />
              {Array.from({length: 8}, (_, j) => (
                <div key={j} className={cn('skel-bone h-5 flex-1 rounded', j > 3 && 'max-md:hidden')} />
              ))}
            </div>
          ))}
          <span className="sr-only">Loading the spreadsheet…</span>
        </div>
      ) : !sheetInfo || (sheetInfo.rows === 0 && !query) ? (
        <p className="px-6 py-14 text-center text-sm text-muted-foreground">This sheet is empty.</p>
      ) : (
        <>
          <div aria-busy={loading} className={cn('max-h-[calc(100dvh-14rem)] min-h-[20rem] overflow-auto transition-opacity duration-150', loading && 'opacity-60')}>
            <table className="border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr>
                  <th className="sticky top-0 left-0 z-30 h-7 min-w-12 border-r border-b border-border bg-muted px-2" aria-label="Row" style={rule} />
                  {cols.map((c) => (
                    <th key={c} scope="col" style={rule} className="sticky top-0 z-20 h-7 min-w-20 border-r border-b border-border bg-muted px-2 text-center font-mono text-[11px] font-medium text-muted-foreground">
                      {columnName(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={cols.length + 1} className="px-4 py-10 text-left text-sm text-muted-foreground">
                      No rows contain “{query}”.
                    </td>
                  </tr>
                ) : (
                  shown.map((r) => (
                    <tr key={r.n} className="pointer-fine:hover:[&>td]:bg-muted/40">
                      <th scope="row" className="sticky left-0 z-10 border-r border-b border-border bg-muted px-2 text-right font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                        {r.n}
                      </th>
                      {cols.map((c) => {
                        const v = r.cells[c] ?? '';
                        const num = NUMERIC.test(v.trim());
                        return (
                          <td
                            key={c}
                            title={v.length > 40 ? v : undefined}
                            className={cn('max-w-[22rem] truncate border-r border-b border-border/70 bg-card px-2 py-1 whitespace-nowrap', num && 'text-right font-mono tabular-nums')}
                          >
                            {v}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {sheetInfo.truncated && <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Showing the first {sheetInfo.rows.toLocaleString('en-US')} rows. Download the file to see the rest.</p>}
          <PagerBar inset page={safePage} pageCount={pageCount} total={data.total} size={size} onPage={setPage} onSize={(n) => (setSize(n), setPage(1))} noun={data.total === 1 ? 'row' : 'rows'} label="Sheet pages" />
        </>
      )}
    </section>
  );
}
