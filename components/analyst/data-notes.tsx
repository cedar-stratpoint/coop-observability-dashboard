'use client';

// Sales: one small "Data notes" button instead of the full-width amber "Coverage notes" bar and the "Where these numbers come from" fold
// (owner 2026-12-10: "modal na lang ito or simpleng icon … properly displayed"). The modal groups coverage notes by channel and lists sources.
import {useState} from 'react';
import {Info, X} from 'lucide-react';
import {DialogShell} from './breakdown-modal';
import {groupNotes} from '../../src/data-notes';

export function DataNotesButton({notes, sources}: {notes: readonly string[]; sources: readonly string[]}) {
  const [open, setOpen] = useState(false);
  if (notes.length === 0 && sources.length === 0) return null;
  const groups = groupNotes(notes);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="data-notes-button"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.97] md:min-h-9"
      >
        <Info className="size-4" aria-hidden />
        Data notes
        {notes.length > 0 && (
          <span className="rounded-full px-1.5 text-[11.5px] font-semibold tabular-nums" style={{background: 'var(--amber-bg)', color: 'var(--amber-fg)'}}>
            {notes.length}
          </span>
        )}
      </button>
      {open && (
        <DialogShell onClose={() => setOpen(false)} labelledBy="dn-title" testId="data-notes">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="dn-title" className="font-serif text-[22px] font-normal leading-tight">Data notes</h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">What is missing or approximate for these dates, and where each number comes from.</p>
            </div>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="-mr-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary max-md:size-11">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {groups.length > 0 && (
            <section className="mt-4" aria-labelledby="dn-cov">
              <h3 id="dn-cov" className="text-[13px] font-semibold">Coverage</h3>
              <div className="mt-2 flex flex-col divide-y divide-border rounded-xl border border-border">
                {groups.map((g) => (
                  <div key={g.group} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-3 px-3 py-2.5 max-[600px]:grid-cols-1 max-[600px]:gap-1">
                    <span className="text-[13px] font-semibold">{g.group}</span>
                    <ul className="flex flex-col gap-1.5 text-[13px] leading-snug text-muted-foreground">
                      {g.items.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}
          {sources.length > 0 && (
            <section className="mt-4" aria-labelledby="dn-src">
              <h3 id="dn-src" className="text-[13px] font-semibold">Where these numbers come from</h3>
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-[12.5px] leading-snug text-muted-foreground">
                {sources.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </section>
          )}
        </DialogShell>
      )}
    </>
  );
}
