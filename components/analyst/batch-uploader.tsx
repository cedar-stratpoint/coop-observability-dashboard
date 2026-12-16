'use client';

import {PagerBar} from '@/components/analyst/pager-bar';
import {useEffect, useMemo, useRef, useState} from 'react';
import Link from 'next/link';
import {AlertDialog} from '@base-ui/react/alert-dialog';
import {AlertTriangle, ArrowRight, Check, ChevronDown, ChevronRight, Loader2, Plus, RotateCcw, Sparkles, Trash2, Upload, X} from 'lucide-react';
import {useUploadQueue, type PriorScan, type QueueItem, type ServerBatchState} from '@/components/analyst/upload-queue';
import {eta, groupLabel, groupQueueItems, itemCategory, itemLabel, itemPercent, summarize, uploadStatus, uploadType, CATEGORY_LABEL, type ItemCategory, type QueueGroup, type UploadStatusFacet, type UploadType} from '@/components/analyst/upload-queue-format';
import {batchCoverage, FORM_PAGES, groupForms, isSingleFormUpload, MAX_BATCH_FILES, scanPageLabel, scanPosition} from '@/src/upload-batch';
import {reconcileBaNames} from '@/src/goldline-ba-reconcile';
import {FileTypeBadge} from '@/components/analyst/file-type-badge';
import {LEAVE_MS, leaveRow, reducedMotion} from '@/components/analyst/leaving';
import {planServerScans} from '@/components/analyst/server-scan-plan';
import {VersionPill} from '@/components/analyst/version-pill';
import {SalesFiledPanel} from '@/components/analyst/sales-filed';
import {salesFiled} from '@/src/upload-landed';
import {VERSION_COLOR, VERSION_LABEL} from '@/src/goldline-triage-format';
import type {FormVersion} from '@/src/goldline-extract';
import {UploadIllustration} from '@/components/analyst/upload-illustration';
import {StoreCodeField} from '@/components/analyst/store-code-field';
import type {SplitForm, StoreOption} from '@/src/goldline-data';
import {Card, CardContent} from '@/components/ui/card';
import {Button, buttonVariants} from '@/components/ui/button';
import {cn} from '@/lib/utils';

// The Uploads screen's batch uploader: one store's inventory form for one period,
// added in one go — a PDF per page, or one multi-page PDF (split into pages on drop),
// plus a sales CSV if needed. Files are read 2 at a time; each row shows its own
// progress and detected page; store + period are entered once (prefilled from page
// 1's printed header) and apply to every page. When everything's read, "Review &
// commit" opens the batch review. The queue itself lives in the app shell, so this can
// be left mid-upload — a small indicator follows the user around.

const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fieldCls =
  'h-9 rounded-md border border-border bg-background px-2.5 text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60';

export function BatchUploader({canEdit, configured, stores}: {canEdit: boolean; configured: boolean; stores: StoreOption[]}) {
  const q = useUploadQueue();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  // Files staged but not yet submitted — they show on screen and a scan starts reading
  // only once the user hits Upload. The user can keep adding or remove any first.
  const [pending, setPending] = useState<File[]>([]);
  // Confirm before kicking off a read: the Upload button sits right under the tray, so an
  // accidental click shouldn't start processing a 100-page scan.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // When files are added, bring the tray into view. Typing a name first pushes the tray below
  // the tall drop zone, so a drop looked like it did nothing (user report 2026-11-23).
  const trayRef = useRef<HTMLDivElement>(null);
  const prevPending = useRef(0);
  useEffect(() => {
    const grew = pending.length > prevPending.current;
    prevPending.current = pending.length;
    if (!grew || !trayRef.current) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    trayRef.current.scrollIntoView({block: 'nearest', behavior: reduce ? 'auto' : 'smooth'});
  }, [pending.length]);
  const running = Boolean(q?.items.some((i) => i.state === 'running'));
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);
  // The end of a sales upload is a moment of its own (Dec 16, peak-end), but only for someone who watched it
  // finish; coming back to a finished one shows the same card, still.
  const watched = useRef(false);
  if (running) watched.current = true;

  if (!q) return null;
  const disabled = !canEdit || !configured;
  const s = summarize(q.items, now);
  const busy = s.running + s.waiting > 0;
  const hasItems = q.items.length > 0;
  // Sales files carry their own store list, so none of the store-form chrome below applies to them.
  const salesOnly = hasItems && !q.serverMode && q.items.every((i) => i.kind !== 'pdf');
  const needsPeriod = !salesOnly || q.items.some((i) => i.kind === 'csv');
  const filed = salesOnly ? salesFiled(q.items) : null;
  const filedAt = Math.max(0, ...q.items.map((i) => i.finishedAt ?? 0));
  const shownItems = filed ? q.items.filter((i) => i.state === 'failed') : q.items;
  // Server-driven path (P2): the whole scan is uploaded once and read server-side. While the
  // PDF is uploading / being split (before the first page rows arrive) show a dedicated
  // status; once rows arrive they render in the normal list, polled live.
  const serverMode = q.serverMode;
  const sb = q.serverBatch;
  const serverUploading = serverMode && Boolean(sb) && (sb!.phase === 'uploading' || sb!.phase === 'ingesting' || (sb!.phase === 'reading' && !hasItems));
  const pdfItems = q.items.filter((i) => i.kind === 'pdf' && i.state !== 'cancelled');
  const donePdf = pdfItems.filter((i) => i.state === 'done');
  const coverage = batchCoverage(donePdf.map((i) => ({page: i.page ?? null})));
  // The Form-pages (1 to 5) coverage + "uploaded twice" guard assume a batch is ONE store's
  // form. A whole multi-store scan (the server-driven path) holds ~50 forms, so a 1-to-5 tally
  // across it false-flags every page as a duplicate. Only show the widget for a single form; the
  // scan's forms board handles per-form coverage. groupForms starts a new form at each page-
  // number drop, so >1 group means a multi-store scan. Order by scan position first so the drops
  // reflect the physical page sequence.
  // Big uploads are decided by size up front (Nov 24): pages finish reading out of order, so
  // the restart that proves several forms can arrive late, and the strip used to flash.
  const singleForm = isSingleFormUpload({
    totalPages: Math.max(sb?.totalPages ?? 0, pdfItems.length),
    scans: q.serverRun?.length ?? 1,
    forms: groupForms(
      [...donePdf]
        .sort((a, b) => (scanPosition(a.name)?.index ?? 0) - (scanPosition(b.name)?.index ?? 0))
        .map((i) => ({page: i.page ?? null})),
    ).length,
  });
  const startedAt = Math.min(...q.items.map((i) => i.startedAt ?? Infinity));
  const left = busy ? eta(Number.isFinite(startedAt) ? startedAt : null, s.percent, now) : null;
  const canReview = !busy && Boolean(q.batch.id) && s.readyForReview > 0;
  // Page numbers restarting (…5, 1…) mean the scan holds several stores' forms; they're
  // split into one batch each once every page is read (q.forms).
  // Several stores in one scan: on the server path the batch page splits by form, so the
  // uploader just shows the single live list and routes to review — no client-side split UI.
  const manyForms = !serverMode && (Boolean(q.forms) || groupForms(pdfItems.filter((i) => i.state === 'done').map((i) => ({page: i.page ?? null}))).length > 1);

  // Stage the chosen files (append + de-dupe) instead of reading them straight away — a
  // 98-page scan shouldn't start processing the instant a file is picked, and the user
  // can review the selection, add more, or drop any before confirming.
  const pick = (files: FileList | null | undefined) => {
    if (!files?.length || disabled) return;
    // Copy the files out NOW. A FileList is live: clearing the input below empties it, and
    // React may run the updater later (it does when another render is queued, e.g. right
    // after typing the upload's name), so the pick vanished (user report 2026-11-25).
    const picked = Array.from(files);
    setPending((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}`));
      return [...prev, ...picked.filter((f) => !seen.has(`${f.name}:${f.size}`))];
    });
    if (inputRef.current) inputRef.current.value = '';
  };
  const confirmPending = () => {
    if (filed) q.reset(); // a new drop starts its own count
    if (pending.length) void q.addFiles(pending);
    setPending([]);
  };
  const removePending = (i: number) => setPending((prev) => prev.filter((_, idx) => idx !== i));

  const dropProps = {
    onDragEnter: (e: React.DragEvent) => {
      e.preventDefault();
      if (!disabled) setDragging(true);
    },
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      pick(e.dataTransfer.files);
    },
  };

  return (
    <Card {...dropProps} className={cn('transition-colors duration-150', dragging && hasItems && 'ring-2 ring-primary/60')}>
      <CardContent className="flex flex-col gap-4">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".csv,.xlsx,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          disabled={disabled}
          onChange={(e) => pick(e.target.files)}
        />

        {/* Idle, the drop zone speaks for itself (Dec 9): no heading or ⓘ over it. */}
        {(serverUploading || hasItems) && !filed && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="flex items-center gap-2 font-heading text-base font-semibold">
              <span>{serverUploading ? ((q.serverRun?.length ?? 1) > 1 ? `Uploading ${q.serverRun!.length} scans` : 'Uploading scan') : !hasItems ? 'Add files' : (q.serverRun?.length ?? 1) > 1 ? `${q.serverRun!.length} scans` : q.forms ? `${q.forms.filter((f) => !f.unsorted).length} forms in this scan` : manyForms ? 'Several forms in this scan' : salesOnly ? (busy ? `Adding ${s.total === 1 ? 'your sales file' : `${s.total} sales files`}` : 'Sales files') : 'This store’s form'}</span>
            </h2>
            <p className="text-xs text-muted-foreground empty:hidden">
              {serverUploading ? (
                sb!.phase === 'uploading'
                  ? `${sb!.part && sb!.part.total > 1 ? `Scan ${sb!.part.index} of ${sb!.part.total}` : 'The whole scan'} is ${Math.round(sb!.uploadFrac * 100)}% uploaded. Keep this page open until the upload finishes.`
                  : sb!.part && sb!.part.index < sb!.part.total
                    ? `Scan ${sb!.part.index} of ${sb!.part.total} uploaded. Keep this page open for the next one.`
                  : sb!.phase === 'ingesting'
                    ? 'Uploaded. Splitting it into pages…'
                    : 'Uploaded. Reading starts in a moment…'
              ) : hasItems ? (
                busy ? (
                  salesOnly ? `${s.done} of ${s.total} saved${left ? ` · ${left}` : ''}. You can keep working; progress follows you.` :
                  `${sb?.part && sb.part.total > 1 ? `Scan ${sb.part.index} of ${sb.part.total}: reading` : 'Reading'} ${s.done} of ${s.total} done${left ? ` · ${left}` : ''}. You can keep working; progress follows you.`
                ) : (
                  // Colour-coded so the split reads on first glance: green for what came
                  // through, neutral for pages set aside (sales/blank), red only for real
                  // failures.
                  <>
                    <span
                      className="font-medium tabular-nums"
                      style={{color: s.done > 0 ? 'color-mix(in oklab, var(--status-good) 72%, var(--foreground))' : undefined}}
                    >
                      {s.done} of {s.total} {salesOnly ? 'saved' : 'read'}
                    </span>
                    {s.setAside > 0 && (
                      <>
                        <span aria-hidden> · </span>
                        <span className="font-medium tabular-nums">{s.setAside} set aside</span>
                      </>
                    )}
                    {s.failed > 0 && (
                      <>
                        <span aria-hidden> · </span>
                        <span className="font-medium tabular-nums" style={{color: 'color-mix(in oklab, var(--status-crit) 72%, var(--foreground))'}}>
                          {s.failed} failed
                        </span>
                      </>
                    )}
                    .
                  </>
                )
              ) : null}
            </p>
          </div>
          {hasItems && !busy && (
            <Button variant="ghost" size="sm" onClick={q.reset}>
              Start a new batch
            </Button>
          )}
        </div>
        )}

        {!configured && <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">Uploads aren&apos;t configured for this environment yet.</p>}
        {configured && !canEdit && <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Your role can view uploads but not add them.</p>}

        {q.notice && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span className="flex-1">{q.notice}</span>
            <button type="button" aria-label="Dismiss" onClick={q.dismissNotice} className="rounded p-0.5 hover:bg-destructive/10">
              <X className="size-3.5" />
            </button>
          </p>
        )}

        {/* Optional name for the drop: on the server-driven path it's stored on every page, so
            the scan tile and header read it instead of the file name. Hidden once files are in. */}
        {q.serverUpload && !serverUploading && !hasItems && configured && canEdit && (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Name this upload <span className="font-normal text-muted-foreground/70">(optional)</span>
            </span>
            <input
              type="text"
              value={q.uploadName}
              onChange={(e) => q.setUploadName(e.target.value)}
              disabled={disabled}
              maxLength={120}
              placeholder="e.g. October Watsons batch"
              className={fieldCls}
            />
            <span className="text-[11px] text-muted-foreground">
              Shown on the scan tile and header. Leave blank to use the file name.
            </span>
          </label>
        )}

        {serverUploading ? (
          <ServerUploadStatus sb={sb!} files={q.serverRun ?? []} />
        ) : !hasItems ? (
          <div
            role="button"
            tabIndex={disabled ? -1 : 0}
            aria-disabled={disabled}
            aria-label="Choose files to upload, or drop them here"
            onClick={() => !disabled && inputRef.current?.click()}
            onKeyDown={(e) => {
              if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            {...dropProps}
            className={cn(
              'group flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 text-center outline-none',
              pending.length > 0 ? 'py-4' : 'py-10',
              ' transition-[background-color,border-color] duration-150 ease-out focus-visible:ring-3 focus-visible:ring-ring/40',
              dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30 hover:bg-muted/40',
              disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
            )}
          >
            {q.preparing ? (
              <span className="flex size-11 items-center justify-center rounded-full bg-primary/15 text-primary">
                <Loader2 className="size-5 animate-spin" aria-hidden />
              </span>
            ) : pending.length === 0 ? (
              <UploadIllustration active={dragging} className="mb-1" />
            ) : null}
            <span className="text-sm">
              <span className="font-medium">{q.preparing ? 'Preparing pages…' : dragging ? 'Drop to add them' : pending.length > 0 ? 'Drop more files here' : 'Drop files here'}</span>
              {!dragging && !q.preparing && (
                <>
                  <span className="text-muted-foreground"> or </span>
                  <span className="font-medium text-primary underline-offset-4 group-hover:underline">browse</span>
                </>
              )}
            </span>
            {pending.length === 0 && (
              // What each file does, at a glance (Dec 9): the kind, then where it goes.
              <span className="grid w-full max-w-2xl gap-2 sm:grid-cols-3">
                {[
                  {file: 'x.pdf', kind: 'Inventory form', where: 'Read, then you review', tone: 'var(--status-warn)'},
                  {file: 'x.csv', kind: 'POS sales export', where: 'Saved right away', tone: 'var(--status-good)'},
                  {file: 'x.xlsx', kind: 'Watsons, one month', where: 'Saved right away', tone: 'var(--status-good)'},
                ].map((k) => (
                  <span key={k.file} className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-3 py-2 text-left">
                    <FileTypeBadge filename={k.file} />
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className="truncate text-xs font-medium text-foreground">{k.kind}</span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span aria-hidden className="size-1.5 rounded-full" style={{background: k.tone}} />
                        {k.where}
                      </span>
                    </span>
                  </span>
                ))}
              </span>
            )}
            {pending.length === 0 && (
              <span className="text-[11px] text-muted-foreground">
                One PDF can hold many stores · up to {MAX_BATCH_FILES} pages · 25 MB a page
              </span>
            )}
          </div>
        ) : (
          <>
            {filed && <SalesFiledPanel key={filedAt} s={filed} celebrate={watched.current} onMore={q.reset} />}
            {busy && (
              <div
                role="progressbar"
                aria-label="Batch progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(s.percent)}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div className="gl-progress-fill h-full min-w-[0.5rem] rounded-full bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{width: `${s.percent}%`}} />
              </div>
            )}

            {filed ? null : manyForms ? (
              <FormsPanel forms={q.forms} splitting={q.splitting} busy={busy} stores={stores} />
            ) : (
            <>
            {/* Store + period, once for every page. A Watsons month carries both, so it never asks. */}
            {needsPeriod && <fieldset className="flex flex-col gap-2 rounded-xl border border-border p-3.5" disabled={disabled}>
              <legend className="px-1 text-xs font-medium">
                Store and period <span className="font-normal text-muted-foreground">· applies to every page</span>
              </legend>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Store</span>
                  <StoreCodeField value={q.batch.storeCode} onChange={(code) => q.setBatchInfo({storeCode: code})} stores={stores} disabled={disabled} />
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">From</span>
                  <input type="date" value={q.batch.periodStart} onChange={(e) => q.setBatchInfo({periodStart: e.target.value})} className={fieldCls} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">To</span>
                  <input
                    type="date"
                    value={q.batch.periodEnd}
                    min={q.batch.periodStart || undefined}
                    onChange={(e) => q.setBatchInfo({periodEnd: e.target.value})}
                    className={fieldCls}
                  />
                </label>
                {q.batch.prefilled && (
                  <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    <Sparkles className="size-3" aria-hidden /> Read from page 1. Check it
                  </span>
                )}
              </div>
              {!q.batch.storeCode && !q.batch.periodStart && pdfItems.length > 0 && !coverage.have.includes(1) && (
                <p className="text-[11px] text-muted-foreground">Page 1 prints the store and period; if it&apos;s not in this batch, enter them here.</p>
              )}
            </fieldset>}

            {/* Form pages coverage — single-form batches only (a multi-store scan has ~50 forms,
                where a whole-batch 1-to-5 tally is meaningless; the forms board covers those). */}
            {pdfItems.length > 0 && singleForm && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs" aria-label="Form pages">
                <span className="mr-1 text-muted-foreground">Form pages</span>
                {FORM_PAGES.map((n) => {
                  const have = coverage.have.includes(n);
                  const dup = coverage.duplicates.includes(n);
                  return (
                    <span
                      key={n}
                      title={dup ? `Page ${n} is here twice` : have ? `Page ${n} read` : `No page ${n} yet`}
                      className={cn(
                        'inline-flex h-7 min-w-9 items-center justify-center gap-1 rounded-md border px-2 font-medium tabular-nums',
                        have ? 'border-primary/40 bg-primary/10' : 'border-dashed border-border text-muted-foreground/70',
                        dup && 'border-[color-mix(in_oklab,var(--status-warn)_60%,transparent)] bg-[color-mix(in_oklab,var(--status-warn)_12%,transparent)]',
                      )}
                    >
                      {n}
                      {have && !dup && <Check className="size-3" aria-hidden />}
                      {dup && <AlertTriangle className="size-3" aria-hidden />}
                    </span>
                  );
                })}
                {!busy && coverage.missing.length > 0 && coverage.missing.length < 5 && (
                  <span className="ml-1 text-muted-foreground">Missing page {coverage.missing.join(', ')}. Add it, or commit what&apos;s here.</span>
                )}
                {coverage.duplicates.length > 0 && (
                  <span className="ml-1" style={{color: 'color-mix(in oklab, var(--status-warn) 72%, var(--foreground))'}}>
                    Page {coverage.duplicates.join(', ')} uploaded twice. Remove one.
                  </span>
                )}
              </div>
            )}
            </>
            )}

            {q.priorScans.length > 0 && (
              <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border" aria-label="Earlier scans in this upload">
                {q.priorScans.map((p, i) => (
                  <PriorScanRow key={p.batchId} p={p} index={i + 1} total={q.serverRun?.length ?? q.priorScans.length + 1} />
                ))}
              </ul>
            )}
            {filed && shownItems.length > 0 && (
              <p className="text-sm font-medium" style={{color: 'var(--status-crit)'}}>
                {shownItems.length} {shownItems.length === 1 ? 'file' : 'files'} didn’t go through
              </p>
            )}
            {shownItems.length > 0 && <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border" aria-label="Files in this batch">
              {groupQueueItems(shownItems, now).map((g) =>
                g.isSplit ? (
                  <GroupRow key={g.key} g={g} batchId={manyForms ? null : (q.batch.id ?? null)} now={now} api={q} serverMode={serverMode} />
                ) : (
                  <FileRow key={g.items[0].id} i={g.items[0]} batchId={manyForms ? null : (q.batch.id ?? null)} now={now} serverMode={serverMode} onRetry={() => q.retry(g.items[0].id)} onCancel={() => q.cancel(g.items[0].id)} onRemove={() => q.remove(g.items[0].id)} />
                ),
              )}
            </ul>}

            {!filed && <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="outline" size="sm" disabled={disabled || q.preparing} onClick={() => inputRef.current?.click()}>
                {q.preparing ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                {q.preparing ? 'Preparing pages…' : 'Add more files'}
              </Button>
              {q.batch.id && s.readyForReview > 0 && !manyForms && (
                <Link
                  href={`/uploads/batch/${q.batch.id}`}
                  aria-disabled={!canReview}
                  className={cn(buttonVariants({size: 'sm'}), !canReview && 'pointer-events-none opacity-50')}
                >
                  Review &amp; commit {s.readyForReview} {s.readyForReview === 1 ? 'page' : 'pages'} <ArrowRight className="size-3.5" />
                </Link>
              )}
            </div>}
          </>
        )}

        {/* Staging tray: the files picked but not yet submitted. Shown on screen so the
            user can add more (drop/browse above) or remove any, then confirm with Upload. */}
        {pending.length > 0 && (
          <div ref={trayRef} className="flex scroll-mb-6 flex-col gap-3 rounded-xl border border-border bg-muted/20 p-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium" aria-live="polite">
                {pending.length} {pending.length === 1 ? 'file' : 'files'} ready to upload
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {fmtSize(pending.reduce((a, f) => a + f.size, 0))}
              </span>
            </div>
            <ul className="flex max-h-56 flex-col divide-y divide-border overflow-y-auto rounded-lg border border-border bg-background">
              {pending.map((f, i) => (
                <li key={`${f.name}-${f.size}-${i}`} className="flex items-center gap-2.5 px-3 py-2">
                  <FileTypeBadge filename={f.name} />
                  <span className="min-w-0 flex-1 truncate text-sm" title={f.name}>{f.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">{fmtSize(f.size)}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${f.name}`}
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removePending(i)}
                  >
                    <X className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Add more above, or remove any, then upload.</span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setPending([])}>Clear</Button>
                <AlertDialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
                  <AlertDialog.Trigger
                    render={
                      <Button size="sm" disabled={disabled}>
                        <Upload className="size-3.5" /> Upload {pending.length} {pending.length === 1 ? 'file' : 'files'}
                      </Button>
                    }
                  />
                  <AlertDialog.Portal>
                    <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/45 transition-opacity duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
                    <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 flex w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-xl outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
                      <div className="flex items-start gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                          <Upload className="size-4" aria-hidden />
                        </span>
                        <div className="flex min-w-0 flex-col gap-1">
                          <AlertDialog.Title className="font-heading text-base font-semibold">
                            Upload {pending.length} {pending.length === 1 ? 'file' : 'files'}?
                          </AlertDialog.Title>
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {fmtSize(pending.reduce((a, f) => a + f.size, 0))} total
                          </span>
                        </div>
                      </div>
                      <AlertDialog.Description className="text-sm text-muted-foreground">
                        {pending.every((f) => !f.name.toLowerCase().endsWith('.pdf')) ? `This saves ${pending.length === 1 ? 'it' : 'them'} into Sales now. ` : `This starts reading ${pending.length === 1 ? 'it' : 'them'} now. `}
                        {pending.length > 1 && planServerScans(pending, q.serverUpload, q.uploadName).kind === 'server'
                          ? 'Each PDF is uploaded as its own scan, one after another, and read on the server. Keep this page open until the last one has uploaded. '
                          : pending.some((f) => f.name.toLowerCase().endsWith('.pdf'))
                            ? 'A multi-page PDF is split into pages and read in the background. '
                            : ''}
                        You can keep working while it runs.
                      </AlertDialog.Description>
                      <div className="flex flex-wrap justify-end gap-2">
                        <AlertDialog.Close render={<Button variant="ghost" size="sm" />}>Cancel</AlertDialog.Close>
                        <Button
                          size="sm"
                          onClick={() => {
                            confirmPending();
                            setConfirmOpen(false);
                          }}
                        >
                          <Upload className="size-3.5" /> Upload {pending.length} {pending.length === 1 ? 'file' : 'files'}
                        </Button>
                      </div>
                    </AlertDialog.Popup>
                  </AlertDialog.Portal>
                </AlertDialog.Root>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Server-driven upload (P2): the scan PDFs are going to storage / being split, before the
// per-page rows arrive. The file still uploads FROM THIS BROWSER, so the one thing the user
// must do is keep the page open until every PDF is up; after that the reading lives on the
// server and leaving is safe. That instruction leads, in the warning colour, until it's true.
function ServerUploadStatus({sb, files}: {sb: ServerBatchState; files: {name: string; size: number}[]}) {
  const total = Math.max(sb.part?.total ?? 1, files.length || 1);
  const current = sb.part?.index ?? 1;
  const pct = sb.phase === 'uploading' ? Math.round(sb.uploadFrac * 100) : 100;
  const uploadsLeft = sb.phase === 'uploading' || current < total;
  const step = sb.phase === 'uploading' ? 'Uploading' : sb.phase === 'ingesting' ? 'Splitting into pages' : 'Starting the read';
  const many = total > 1;
  return (
    <div className="flex flex-col gap-3">
      <div
        role="status"
        className={cn(
          'flex items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors duration-200 ease-out',
          uploadsLeft
            ? 'border-[color:var(--status-warn)]/40 bg-[color:var(--status-warn)]/10'
            : 'border-[color:var(--status-good)]/35 bg-[color:var(--status-good)]/10',
        )}
      >
        {uploadsLeft ? (
          <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{color: 'var(--status-warn)'}} aria-hidden />
        ) : (
          <Check className="mt-0.5 size-4 shrink-0" style={{color: 'var(--status-good)'}} aria-hidden />
        )}
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold">
            {uploadsLeft ? 'Keep this page open' : many ? 'All scans uploaded' : 'Scan uploaded'}
          </span>
          <span className="text-xs text-muted-foreground">
            {uploadsLeft
              ? many
                ? `The scans upload from this browser, one after another. Once scan ${total} of ${total} is up, reading carries on on the server and you can leave.`
                : 'The scan uploads from this browser. Once it is up, reading carries on on the server and you can leave.'
              : 'Reading carries on on the server. You can leave this page or refresh; it won\u2019t stop.'}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 px-4 py-4">
        {many && (
          <ol className="flex flex-col gap-1.5" aria-label="Scans in this upload">
            {files.map((f, i) => {
              const n = i + 1;
              const state = n < current ? 'up' : n === current ? 'now' : 'next';
              return (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2.5 text-sm">
                  <span
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-full font-mono text-[10px] font-semibold',
                      state === 'up' ? 'bg-[color:var(--status-good)]/15 text-[color:var(--status-good)]' : state === 'now' ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {state === 'up' ? <Check className="size-3" aria-hidden /> : n}
                  </span>
                  <span className={cn('min-w-0 flex-1 truncate', state === 'next' && 'text-muted-foreground')} title={f.name}>{f.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                    {state === 'up' ? 'uploaded' : state === 'now' ? (sb.phase === 'uploading' ? `${pct}%` : step.toLowerCase()) : 'waiting'}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <div className="flex items-center gap-2.5">
          <Loader2 className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
          <span className="text-sm font-medium">{many ? `Scan ${current} of ${total} · ${step.toLowerCase()}` : step === 'Uploading' ? 'Uploading scan' : step}</span>
          <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{pct}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-2 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className={cn('h-full min-w-[0.5rem] rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none', sb.phase !== 'uploading' && 'gl-progress-fill')}
            style={{width: `${pct}%`}}
          />
        </div>
      </div>
    </div>
  );
}

// How many per-page rows to show at once when a scan group is expanded — a 98-page
// scan paginates instead of unrolling the whole list.
const PAGES_PER_VIEW = 12;
const VERSION_FILTER_ORDER: FormVersion[] = ['legacy', 'v1', 'v2'];

// Three orthogonal facets, the same as the scan-detail view (no chip means two things at
// once): TYPE (what the page is), STATUS (where it is in the lifecycle), and form VERSION.
const TYPE_FILTER_ORDER: UploadType[] = ['inventory', 'sales', 'blank'];
const TYPE_LABEL: Record<UploadType, string> = {inventory: 'Inventory form', sales: 'Sales report', blank: 'Blank page'};
// Live states (Waiting, Processing) sit first; they vanish once a scan finishes.
const STATUS_FILTER_ORDER: UploadStatusFacet[] = ['waiting', 'processing', 'needs_review', 'failed', 'set_aside', 'cancelled'];
const STATUS_LABEL: Record<UploadStatusFacet, string> = {waiting: 'Waiting', processing: 'Processing', needs_review: 'Needs review', failed: 'Couldn’t read', set_aside: 'Set aside', cancelled: 'Cancelled'};
const STATUS_DOT: Record<UploadStatusFacet, string> = {
  waiting: 'var(--muted-foreground)',
  processing: 'var(--muted-foreground)',
  needs_review: 'var(--status-warn)',
  failed: 'var(--status-crit)',
  set_aside: 'var(--version-legacy, #6d4c9a)',
  cancelled: 'var(--muted-foreground)',
};

// A multi-page scan collapses to ONE row: the source PDF, an aggregate "N of M read"
// line and progress, with a chevron to expand the per-page rows. Keeps a 98-page
// upload from flooding the list (plan §06 UX). Collapsed by default; the expanded
// per-page rows are paged so even a 98-page scan stays navigable.
function GroupRow({g, batchId, now, api, serverMode = false}: {g: QueueGroup; batchId: string | null; now: number; api: NonNullable<ReturnType<typeof useUploadQueue>>; serverMode?: boolean}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<'all' | UploadType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | UploadStatusFacet>('all');
  const [versionFilter, setVersionFilter] = useState<'all' | FormVersion>('all');

  // Facet 1 — TYPE (what the page is). A page still reading, or one that couldn't be read,
  // has no type and no chip here; it is found under Status.
  const typeCounts = useMemo(() => {
    const c = {} as Record<string, number>;
    for (const i of g.items) {
      const t = uploadType(i);
      if (t) c[t] = (c[t] ?? 0) + 1;
    }
    return c;
  }, [g.items]);
  const typesPresent = TYPE_FILTER_ORDER.filter((t) => (typeCounts[t] ?? 0) > 0);

  // Facet 2 — STATUS (lifecycle). Live states (Waiting, Processing) appear only while the
  // scan is still reading and vanish once every page is done, so they never clutter a
  // finished scan (Hick's Law).
  const statusCounts = useMemo(() => {
    const c = {} as Record<string, number>;
    for (const i of g.items) c[uploadStatus(i)] = (c[uploadStatus(i)] ?? 0) + 1;
    return c;
  }, [g.items]);
  const statusesPresent = STATUS_FILTER_ORDER.filter((s) => (statusCounts[s] ?? 0) > 0);
  // A live status filter whose pages all finished (the scan caught up): fall back to All so
  // the list doesn't read as empty.
  useEffect(() => {
    if ((statusFilter === 'processing' || statusFilter === 'waiting') && (statusCounts[statusFilter] ?? 0) === 0) setStatusFilter('all');
  }, [statusFilter, statusCounts.processing, statusCounts.waiting]);

  // Facet 3 — form VERSION, a sub-filter of inventory forms (only they carry a version).
  const versionCounts = useMemo(() => {
    const c = {} as Record<string, number>;
    for (const i of g.items) if (uploadType(i) === 'inventory' && i.formVersion && i.formVersion !== 'unknown') c[i.formVersion] = (c[i.formVersion] ?? 0) + 1;
    return c;
  }, [g.items]);
  const versionsPresent = VERSION_FILTER_ORDER.filter((v) => (versionCounts[v] ?? 0) > 0);

  // Pages the user just hit retry on: keep them in view while they re-read (even under a
  // filter they no longer match) so the row shows "Retrying…" in place instead of popping
  // out the instant the icon is clicked.
  const [retrying, setRetrying] = useState<Set<string>>(() => new Set());
  const handleRetry = (id: string) => {
    setRetrying((s) => new Set(s).add(id));
    api.retry(id);
  };
  // The three facets combine (AND). A page the user just retried stays in view while it
  // re-reads, counted as Processing, even if it no longer matches the chosen filter.
  const matchType = (i: QueueItem) => typeFilter === 'all' || uploadType(i) === typeFilter;
  const matchStatus = (i: QueueItem) => statusFilter === 'all' || uploadStatus(i) === statusFilter || (retrying.has(i.id) && statusFilter === 'processing');
  const matchVersion = (i: QueueItem) => versionFilter === 'all' || (uploadType(i) === 'inventory' && i.formVersion === versionFilter);
  const filtered = g.items.filter((i) => matchType(i) && matchStatus(i) && matchVersion(i));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGES_PER_VIEW));
  const safePage = Math.min(page, pageCount);
  const shown = filtered.slice((safePage - 1) * PAGES_PER_VIEW, safePage * PAGES_PER_VIEW);
  const chooseType = (t: 'all' | UploadType) => {
    setTypeFilter(t);
    setPage(1);
  };
  const chooseStatus = (s: 'all' | UploadStatusFacet) => {
    setStatusFilter(s);
    setPage(1);
  };
  const chooseVersion = (v: 'all' | FormVersion) => {
    setVersionFilter(v);
    setPage(1);
  };
  const pct = g.total ? Math.round((g.done / g.total) * 100) : 0;
  const working = g.running > 0 || g.waiting > 0;
  const allDone = g.done === g.total && g.total > 0;
  return (
    <li className="flex flex-col">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors duration-150 ease-out hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
      >
        <FileTypeBadge filename="scan.pdf" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-medium" title={g.source}>{g.source}</span>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">{g.total} pages · {fmtSize(g.size)}</span>
          </div>
          <span className="truncate text-xs" style={g.failed ? {color: 'color-mix(in oklab, var(--status-crit) 72%, var(--foreground))'} : undefined}>
            {groupLabel(g)}
          </span>
          {working && (
            <div className="h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="gl-progress-fill h-full rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{width: `${pct}%`}} />
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {allDone && <Check className="size-4" style={{color: 'var(--status-good)'}} aria-label="All pages read" />}
          <ChevronDown aria-hidden className={cn('size-4 text-muted-foreground transition-transform duration-150', open && 'rotate-180')} />
        </div>
      </button>
      {open && (
        <div className="flex flex-col border-t border-border bg-muted/20">
          {/* Filter chips — three orthogonal facets (Type, Status, Version), matching the
              scan-detail view. Each row appears only when there's more than one value to sort
              between; the rows combine with AND. Status values carry a colored dot. */}
          {(typesPresent.length >= 2 || statusesPresent.length >= 2 || versionsPresent.length >= 2) && (
            <div className="flex flex-col gap-2.5 border-b border-border px-4 py-3.5">
              {typesPresent.length >= 2 && (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter pages by type">
                  <span className="w-14 shrink-0 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Type</span>
                  <FilterChip active={typeFilter === 'all'} onClick={() => chooseType('all')}>
                    All <span className="tabular-nums opacity-70">{g.items.length}</span>
                  </FilterChip>
                  {typesPresent.map((t) => (
                    <FilterChip key={t} active={typeFilter === t} onClick={() => chooseType(t)}>
                      {TYPE_LABEL[t]} <span className="tabular-nums opacity-70">{typeCounts[t]}</span>
                    </FilterChip>
                  ))}
                </div>
              )}
              {statusesPresent.length >= 2 && (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter pages by status">
                  <span className="w-14 shrink-0 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Status</span>
                  <FilterChip active={statusFilter === 'all'} onClick={() => chooseStatus('all')}>
                    All <span className="tabular-nums opacity-70">{g.items.length}</span>
                  </FilterChip>
                  {statusesPresent.map((s) => (
                    <FilterChip key={s} active={statusFilter === s} dotColor={STATUS_DOT[s]} onClick={() => chooseStatus(s)}>
                      {STATUS_LABEL[s]} <span className="tabular-nums opacity-70">{statusCounts[s]}</span>
                    </FilterChip>
                  ))}
                </div>
              )}
              {versionsPresent.length >= 2 && (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter pages by form version">
                  <span className="w-14 shrink-0 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Version</span>
                  <FilterChip active={versionFilter === 'all'} onClick={() => chooseVersion('all')}>
                    All <span className="tabular-nums opacity-70">{versionsPresent.reduce((a, v) => a + (versionCounts[v] ?? 0), 0)}</span>
                  </FilterChip>
                  {versionsPresent.map((v) => (
                    <FilterChip key={v} active={versionFilter === v} dotColor={VERSION_COLOR[v]} onClick={() => chooseVersion(v)}>
                      {VERSION_LABEL[v]} <span className="tabular-nums opacity-70">{versionCounts[v]}</span>
                    </FilterChip>
                  ))}
                </div>
              )}
            </div>
          )}
          <ul className="flex flex-col divide-y divide-border pl-3" aria-label={`Pages of ${g.source}`}>
            {shown.map((i) => (
              <FileRow key={i.id} i={i} batchId={batchId} now={now} serverMode={serverMode} retrying={retrying.has(i.id)} onRetry={() => handleRetry(i.id)} onCancel={() => api.cancel(i.id)} onRemove={() => api.remove(i.id)} />
            ))}
          </ul>
          <PagerBar page={safePage} pageCount={pageCount} total={filtered.length} size={PAGES_PER_VIEW} onPage={setPage} noun="pages" label={`Pages of ${g.source}`} className="px-3.5 py-2" />
        </div>
      )}
    </li>
  );
}

/** A calm status pill: muted for the "set aside" kinds, red only for a genuine error. */
function CategoryPill({cat}: {cat: ItemCategory}) {
  const crit = cat === 'failed';
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={crit ? {color: 'color-mix(in oklab, var(--status-crit) 72%, var(--foreground))', background: 'color-mix(in oklab, var(--status-crit) 14%, transparent)'} : {background: 'var(--muted)', color: 'var(--foreground)'}}
    >
      {CATEGORY_LABEL[cat]}
    </span>
  );
}

function FileRow({i, batchId, now, onRetry, onCancel, onRemove, retrying = false, serverMode = false}: {i: QueueItem; batchId: string | null; now: number; onRetry: () => void; onCancel: () => void; onRemove: () => void; retrying?: boolean; serverMode?: boolean}) {
  const pct = itemPercent(i, now);
  const failed = i.state === 'failed';
  const done = i.state === 'done';
  const cat = itemCategory(i);
  // The user just hit retry and it's re-reading: show "Retrying…" in place (spinner +
  // a soft active tint), so the click lands as visible feedback, not a vanishing row.
  const isRetrying = retrying && (i.state === 'queued' || i.state === 'running');
  // A read page opens the batch review on that page's tab (the same view as "Review &
  // commit"), so there is one place to review. The whole row is the target (stretched
  // link), so there's no small "Open" to aim for.
  const href = done && i.uploadId && i.kind === 'pdf' ? (batchId ? `/uploads/batch/${batchId}?page=${i.uploadId}` : `/uploads/${i.uploadId}`) : null;
  // Remove from the list (Nov 27): the row fades and folds, the rows below slide up, and
  // focus moves to the next row's first control instead of falling to the page.
  const rowRef = useRef<HTMLLIElement>(null);
  const [out, setOut] = useState(false);
  const leave = () => {
    if (out) return;
    const li = rowRef.current;
    const next = (li?.nextElementSibling ?? li?.previousElementSibling) as HTMLElement | null;
    setOut(true);
    window.setTimeout(() => {
      next?.querySelector<HTMLElement>('a, button')?.focus({preventScroll: true});
      onRemove();
    }, reducedMotion() ? 0 : LEAVE_MS);
  };
  return (
    <li ref={rowRef} className={leaveRow(out)}>
    <div className={cn('min-h-0 min-w-0', out && 'overflow-hidden')}>
    <div
      className={cn(
        'relative flex items-center gap-3.5 px-4 py-3.5 transition-colors duration-300 ease-out',
        i.state === 'cancelled' && 'opacity-50',
        isRetrying && 'bg-primary/5',
        href && 'hover:bg-muted/60 has-[a:focus-visible]:bg-muted/60',
      )}
    >
      {href && (
        <Link
          href={href}
          aria-label={`Review ${i.name}${i.page ? ` (page ${i.page})` : ''}`}
          title={i.name}
          className="absolute inset-0 z-0 rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        />
      )}
      <FileTypeBadge filename={i.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-baseline gap-2">
            {/* The page's place in the scan leads (the one thing that differs per row, so it
                carries the weight); the source scan name sits beside it as a quiet pill (it
                repeats down the list). A lone file keeps its own name and shows no pill. */}
            <span className="truncate text-[0.9375rem] font-semibold tracking-tight" title={i.name}>
              {scanPageLabel(i.name).title}
            </span>
            {scanPosition(i.name)?.source && (
              <span
                className="max-w-[12rem] shrink-0 truncate rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                title={i.name}
              >
                {scanPosition(i.name)!.source}
              </span>
            )}
          </span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">{fmtSize(i.size)}</span>
        </div>
        {isRetrying ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium" style={{color: 'color-mix(in oklab, var(--primary) 70%, var(--foreground))'}}>
            <Loader2 className="size-3 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
            <span className="truncate">Retrying…{i.state === 'running' ? ' reading the page' : ''}</span>
          </span>
        ) : cat === 'sales' || cat === 'blank' || cat === 'other' ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <CategoryPill cat={cat} /> <span className="truncate">set aside, not counted</span>
          </span>
        ) : cat === 'failed' ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <CategoryPill cat={cat} /> <span className="truncate">{i.error ?? 'Please try again.'}</span>
          </span>
        ) : cat === 'success' && i.page ? (
          // A read inventory page: version pill, then the quiet form-page meta, with amber
          // reserved for the one thing that needs attention — "N to check".
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
            <VersionPill version={i.formVersion} />
            <span className="text-muted-foreground">Form page {i.page}</span>
            <span aria-hidden className="text-muted-foreground/50">·</span>
            {i.flagged ? (
              <span className="font-medium" style={{color: 'color-mix(in oklab, var(--status-warn) 72%, var(--foreground))'}}>
                {i.flagged} to check
              </span>
            ) : (
              <span className="text-muted-foreground">nothing flagged</span>
            )}
          </span>
        ) : (
          <span className="truncate text-xs text-muted-foreground">{itemLabel(i)}</span>
        )}
        {i.state === 'running' && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{width: `${pct}%`}} />
          </div>
        )}
      </div>
      {/* Icons let clicks fall through to the row link; only the buttons catch them. */}
      <div className="pointer-events-none relative z-10 flex shrink-0 items-center gap-1 [&_button]:pointer-events-auto">
        {done && <Check className="size-4" style={{color: 'var(--status-good)'}} aria-label="Done" />}
        {href && <ChevronRight aria-hidden className="size-4 text-muted-foreground" />}
        {failed && (
          <Button variant="ghost" size="icon-sm" aria-label={`Retry ${i.name}`} onClick={onRetry}>
            <RotateCcw className="size-3.5" />
          </Button>
        )}
        {!serverMode && (i.state === 'running' || i.state === 'queued' || i.state === 'waiting_period') && (
          <Button variant="ghost" size="icon-sm" aria-label={`Cancel ${i.name}`} onClick={onCancel}>
            <X className="size-3.5" />
          </Button>
        )}
        {!serverMode && (failed || i.state === 'cancelled') && (
          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${i.name} from the list`} onClick={leave}>
            <Trash2 className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
    </div>
    </li>
  );
}

/** A toggle chip for the per-scan page filter (All / Read / Couldn't read / …). `crit`
 *  tints the failures chip red so it stands out from the calm set-aside buckets; `dotColor`
 *  adds a small leading dot (used by the version chips to echo their pill color). */
function FilterChip({active, onClick, tone = 'default', dotColor, children}: {active: boolean; onClick: () => void; tone?: 'default' | 'crit'; dotColor?: string; children: React.ReactNode}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
        tone === 'crit'
          ? active
            ? 'border-[color:var(--status-crit)] bg-[color:var(--status-crit)]/15 text-[color:var(--status-crit)]'
            : 'border-[color:var(--status-crit)]/40 bg-[color:var(--status-crit)]/5 text-[color:var(--status-crit)] hover:bg-[color:var(--status-crit)]/12'
          : active
            ? 'border-primary bg-primary/15 text-foreground'
            : 'border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground',
      )}
    >
      {dotColor && <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{background: dotColor}} />}
      {children}
    </button>
  );
}

const pageList = (pages: number[]) => {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  if (!sorted.length) return 'pages not numbered';
  const run = sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
  return run && sorted.length > 1 ? `pages ${sorted[0]} to ${sorted.at(-1)}` : `${sorted.length === 1 ? 'page' : 'pages'} ${sorted.join(', ')}`;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDay = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}` : iso);

type FormRow = SplitForm & {baLabel: string | null};
type StoreGroup = {key: string; code: string | null; name: string; forms: FormRow[]};

// Hick's Law: a 98-page scan can split into dozens of forms, and the same store's
// periods pile up as near-identical rows. Collapse that into one group per store
// (name once, its periods under it) and page through a handful of stores at a time,
// so the reviewer picks a store, not scans a wall. Forms with no store read sit first.
const STORES_PER_PAGE = 6;

/** Several stores in one scan: forms grouped by store, BA names reconciled, paged. */
function FormsPanel({forms, splitting, busy, stores}: {forms: SplitForm[] | null; splitting: boolean; busy: boolean; stores: StoreOption[]}) {
  const [page, setPage] = useState(1);
  const nameOf = useMemo(() => new Map(stores.map((s) => [s.code, s.name])), [stores]);
  // Real forms are what the panel lists; the origin "needs sorting" lane is surfaced apart.
  const realForms = useMemo(() => (forms ?? []).filter((f) => !f.unsorted), [forms]);
  const unsorted = forms?.find((f) => f.unsorted) ?? null;
  const groups = useMemo<StoreGroup[]>(() => {
    if (!forms) return [];
    // One canonical BA spelling across the scan, so "LEONISA RAMOS" and "Leonisa Ramo"
    // read as one person (no registry here — cluster the written names among themselves).
    const baCanon = reconcileBaNames(realForms.map((f) => f.consultant));
    const canonBa = (c: string | null) => (c?.trim() ? baCanon.get(c.trim()) ?? c.trim() : null);
    const by = new Map<string, StoreGroup>();
    for (const f of realForms) {
      const key = f.storeCode ?? '__nostore__';
      const g =
        by.get(key) ??
        {key, code: f.storeCode, name: f.storeCode ? nameOf.get(f.storeCode) ?? `Store ${f.storeCode}` : 'Store not on the form', forms: []};
      g.forms.push({...f, baLabel: canonBa(f.consultant)});
      by.set(key, g);
    }
    // Forms missing a store come first (they need one picked), then stores A→Z.
    return [...by.values()].sort((a, b) => (a.code === null ? -1 : b.code === null ? 1 : a.name.localeCompare(b.name)));
  }, [forms, nameOf, realForms]);

  if (!forms) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-border px-3.5 py-3 text-sm text-muted-foreground">
        {splitting && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
        {busy
          ? 'This scan holds more than one store’s form. Coop splits it into one form per store once every page is read.'
          : 'Splitting the scan into one form per store…'}
      </p>
    );
  }

  const blank = realForms.filter((f) => !f.storeCode).length;
  const pageCount = Math.max(1, Math.ceil(groups.length / STORES_PER_PAGE));
  const safePage = Math.min(page, pageCount);
  const shown = groups.slice((safePage - 1) * STORES_PER_PAGE, safePage * STORES_PER_PAGE);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        Each form is its own review, grouped by store. {blank ? `${blank} ${blank === 1 ? 'form has' : 'forms have'} no store written on page 1; pick the store when you review ${blank === 1 ? 'it' : 'them'}.` : 'Store and period were read from each page 1. Check them when you review.'}
      </p>
      {unsorted && unsorted.files > 0 && (
        <p className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3.5 py-2.5 text-xs text-muted-foreground">
          <AlertTriangle className="size-3.5 shrink-0" style={{color: 'var(--status-warn)'}} aria-hidden />
          {unsorted.files} {unsorted.files === 1 ? 'page' : 'pages'} could not be placed into a form (lone or unreadable pages). They stay in the batch to sort by hand.
        </p>
      )}

      {shown.map((g) => (
        <section key={g.key} className="flex flex-col gap-1.5" aria-label={g.name}>
          <div className="flex items-baseline justify-between gap-3 px-0.5">
            <h3 className="flex min-w-0 items-baseline gap-2">
              <span className={cn('truncate text-sm font-semibold', g.code === null && 'text-[color:var(--status-crit)]')}>{g.name}</span>
              {g.code && <span className="shrink-0 font-mono text-xs font-normal text-muted-foreground">· {g.code}</span>}
            </h3>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {g.forms.length} {g.forms.length === 1 ? 'form' : 'forms'}
            </span>
          </div>
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border">
            {g.forms.map((f) => {
              const period = f.periodStart && f.periodEnd ? `${fmtDay(f.periodStart)} to ${fmtDay(f.periodEnd)}` : null;
              const sub = [period ? pageList(f.pages) : null, f.baLabel ? `BA ${f.baLabel}` : null].filter(Boolean).join(' · ');
              return (
                <li key={f.batchId}>
                  <Link href={`/uploads/batch/${f.batchId}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors duration-150 hover:bg-muted/50">
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{period ?? pageList(f.pages)}</span>
                      {sub && <span className="truncate text-xs text-muted-foreground">{sub}</span>}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                      Review <ChevronRight className="size-3.5" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <PagerBar page={safePage} pageCount={pageCount} total={groups.length} size={STORES_PER_PAGE} onPage={setPage} noun={groups.length === 1 ? 'store' : 'stores'} label="Forms by store" />
    </div>
  );
}

/** A compact row for an earlier scan of a multi-scan upload: it keeps reading on the server after
 *  the next scan starts, so the panel keeps showing it (Nov 26: a 2-scan drop showed only the
 *  second). Links to that scan's own page once its pages exist. */
function PriorScanRow({p, index, total}: {p: PriorScan; index: number; total: number}) {
  const href = p.source ? `/uploads/scan/${encodeURIComponent(p.source)}?batch=${encodeURIComponent(p.batchId)}` : null;
  const counts = p.total === 0 ? 'Splitting into pages…' : `${p.read} of ${p.total} read${p.setAside ? ` · ${p.setAside} set aside` : ''}${p.failed ? ` · ${p.failed} failed` : ''}`;
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <FileTypeBadge filename={p.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{p.name}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          Scan {index} of {total} · {counts}
        </span>
      </div>
      {p.settled ? (
        <Check className="size-4 shrink-0" style={{color: 'var(--status-good)'}} aria-label="All pages read" />
      ) : (
        <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-label="Reading" />
      )}
      {href && (
        <Link href={href} className={cn(buttonVariants({variant: 'ghost', size: 'sm'}), 'shrink-0')}>
          Open
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      )}
    </li>
  );
}
