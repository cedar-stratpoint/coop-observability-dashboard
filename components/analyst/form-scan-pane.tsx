'use client';

// The scan beside a BA's form on the scorecard (owner QA, Dec 1: "so Justin and his dad can
// confirm if the BA did do some delinquency"). The same viewer as the page review: zoom, turn,
// enlarge, and a pointer on the row the reader points at, following the paper's printed lines.

import {useEffect, useMemo, useState} from 'react';
import {ExternalLink, FileText} from 'lucide-react';
import {ScanPageViewer} from '@/components/analyst/scan-page-viewer';
import {scanPointBox, scanPointNote, useScanRotation, viewLines} from '@/components/analyst/scan-rotation';
import {usePageLines} from '@/components/analyst/page-lines';
import {measuredAt} from '@/src/goldline-ruled-lines';
import {formScanAction, type FormScan} from '@/app/flags/actions';
import {cn} from '@/lib/utils';

const cache = new Map<string, FormScan | null>();

export function FormScanPane({company, uploadId, pointCode, className}: {company: string; uploadId: string | null; pointCode: string | null; className?: string}) {
  const [state, setState] = useState<{id: string; scan: FormScan | null; error: string | null} | null>(null);
  useEffect(() => {
    if (!uploadId) return;
    if (cache.has(uploadId)) {
      setState({id: uploadId, scan: cache.get(uploadId) ?? null, error: null});
      return;
    }
    let live = true;
    void formScanAction({company, uploadId}).then((res) => {
      if (!live) return;
      if (res.ok) cache.set(uploadId, res.scan);
      setState({id: uploadId, scan: res.ok ? res.scan : null, error: res.ok ? null : res.error});
    });
    return () => {
      live = false;
    };
  }, [company, uploadId]);

  const scan = state?.id === uploadId ? state.scan : null;
  const rot = useScanRotation(uploadId, scan?.orientation);
  const lines = usePageLines(uploadId, Boolean(scan));
  const shownLines = useMemo(() => viewLines(lines, rot.flipped), [lines, rot.flipped]);
  const pointX = useMemo(() => measuredAt(lines, (scan?.rows ?? []).map((r) => r.box), scan?.slant?.px ?? 0.12), [lines, scan]);
  const row = pointCode && scan ? scan.rows.find((r) => r.code === pointCode) ?? null : null;
  const pointBox = row ? scanPointBox({item_code: row.code, box: row.box}, scan?.slant, rot.flipped, row.estimate, lines, pointX) : null;
  const pointNote = pointCode && scan ? (row ? scanPointNote({item_code: row.code, box: row.box}, Boolean(row.box || row.estimate)) : 'This product isn’t on the page’s read, so it can’t be pointed at.') : null;
  const loading = Boolean(uploadId) && state?.id !== uploadId;

  return (
    <section aria-label="Scan of this page" className={cn('flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3', className)}>
      <header className="flex items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-sm font-medium">
          <FileText aria-hidden className="size-4 text-muted-foreground" /> Scan
        </span>
        {scan && (
          <a href={scan.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
            <ExternalLink aria-hidden className="size-3.5" /> Open
          </a>
        )}
      </header>
      {loading ? (
        <div aria-busy="true" className="skel-bone min-h-0 flex-1 rounded-md" />
      ) : scan ? (
        <ScanPageViewer
          key={scan.url}
          url={scan.url}
          rotation={rot.deg}
          onRotate={rot.toggle}
          pointBox={pointBox}
          pointNote={pointNote}
          lines={shownLines}
          tilt={scan.slant?.angle}
          className="min-h-0 flex-1 rounded-md border border-border"
        />
      ) : (
        <p className="grid flex-1 place-items-center px-4 py-10 text-center text-sm text-muted-foreground">
          {state?.error ?? (uploadId ? 'No scan is stored for this page.' : 'This form has no scanned page.')}
        </p>
      )}
    </section>
  );
}
