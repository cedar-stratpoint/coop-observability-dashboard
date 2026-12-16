'use client';

import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {createBatchAction, serverBatchProgressAction, splitFormsAction, updateBatchInfoAction, uploadLandedAction} from '@/app/uploads/actions';
import {nextToRun} from '@/src/upload-landed';
import {refreshNavBadges} from '@/components/analyst/next-step';
import type {SplitForm} from '@/src/goldline-data';
import {kindOfFile, type Phase, type UploadKindGuess} from '@/src/upload-progress';
import {MAX_BATCH_FILES, MAX_FILE_BYTES, scanPosition, splitName} from '@/src/upload-batch';
import {sendReread, sendUpload, signAndIngestScan, splitPdfPages, type UploadResult, type WatsonsResult} from '@/src/upload-transport';
import {serverPageState, tallyServerPages, type ScanTally, type ServerPageProgress} from '@/src/server-upload-progress';
import {planServerScans} from '@/components/analyst/server-scan-plan';

// The Goldline upload queue. Lives in the app shell (which stays mounted across
// in-app navigation), so uploads keep running while the user moves between pages and
// a small indicator can follow them. One batch at a time = one store's form for one
// period: PDFs (multi-page ones split into pages on drop) are read 2 at a time; the
// batch's store + period are entered once, prefilled from page 1's printed header.
// A sales CSV rides along but needs the period before it can go; a Watsons POS Sales
// Data .xlsx carries its own month and goes straight away (it never joins the batch).

export const CONCURRENCY = 2;

// Auto-retry transient page failures (a cut stream, a timeout, an overload) a couple
// of times with backoff before ever showing the page as failed — a big scan hits these
// and nothing else recovers them. Permanent outcomes (set aside, out of scope) don't retry.
const AUTO_RETRY_MAX = 2;
const AUTO_BACKOFF_MS = [2500, 7000];

export type ItemState = 'queued' | 'waiting_period' | 'running' | 'done' | 'failed' | 'cancelled';

export type QueueItem = {
  id: string;
  file: File;
  name: string;
  size: number;
  kind: UploadKindGuess;
  state: ItemState;
  phase: Phase; // server milestone while running
  uploadFrac: number; // real bytes sent, 0–1
  phaseAt: number; // when the current phase began (for the eased progress band)
  startedAt: number | null;
  finishedAt?: number; // when it was saved or read
  retrying?: boolean; // failed, and about to go again on its own
  reading: {page: number; items: number} | null;
  // results
  uploadId?: string;
  serverStatus?: string; // needs_review | committed | rejected | failed
  // When not a readable inventory page: 'sales' (page 6), 'blank', or 'unknown' —
  // lets the row show a calm pill ("Sales report", "Blank page") instead of an error.
  pageKind?: string;
  page?: number;
  formVersion?: string; // inventory form layout detected (legacy/v1/v2), once read
  rows?: number;
  flagged?: number;
  rowsCommitted?: number;
  watsons?: WatsonsResult;
  error?: string;
};

export type BatchInfo = {
  id: string | null;
  storeCode: string;
  periodStart: string;
  periodEnd: string;
  consultant: string | null;
  prefilled: boolean; // store/period came from page 1's printed header
};

// Server-driven upload (P2): one whole scan uploaded once, then read by the server. This
// tracks the upload + the server batch so the uploader can show "uploading → splitting →
// reading N of M" in place; the per-page rows come from polling, synthesized into `items`.
export type ServerScanPhase = 'uploading' | 'ingesting' | 'reading' | 'done';
export type ServerBatchState = {
  id: string; // '' until ingest returns the batch
  totalPages: number;
  totalBytes: number;
  phase: ServerScanPhase;
  uploadFrac: number; // real bytes PUT to storage, 0–1
  part?: {index: number; total: number}; // when several PDFs were dropped: this is scan `index` of `total`
};

/** An earlier scan of a multi-scan upload (Nov 26: the panel used to forget it once the next
 *  scan started, so a 2-scan drop showed only "Scan…115129.pdf, 30 pages"). It keeps reading on
 *  the server; the panel keeps a compact row for it, polled until it settles. */
export type PriorScan = ScanTally & {name: string; batchId: string; source: string | null; settled: boolean};

// How often the browser polls the server batch's page progress while it's reading.
const SERVER_POLL_MS = 3000;
// A stand-in File for a server-driven page row: in server mode the client never reads the
// bytes (the per-page read runs on the server), so run() is gated off and this is never sent.
const SERVER_PLACEHOLDER_FILE = typeof File !== 'undefined' ? new File([], 'scan.pdf', {type: 'application/pdf'}) : (undefined as unknown as File);

type QueueApi = {
  company: string | null;
  batch: BatchInfo;
  items: QueueItem[];
  preparing: boolean; // splitting multi-page PDFs
  notice: string | null; // add-time problems (wrong type, too big, too many)
  /** Set when the drop held more than one store's form: each is its own batch to review. */
  forms: SplitForm[] | null;
  splitting: boolean;
  /** Server-driven path (P2): the whole scan is uploaded once and read server-side. Null on
   *  the client-driven path. When set, `items` are a live reflection of DB state (polled). */
  serverMode: boolean;
  /** True when this company is on the server-driven upload path (a single whole-PDF drop is
   *  uploaded once and read server-side). Lets the UI offer the optional upload name. */
  serverUpload: boolean;
  serverBatch: ServerBatchState | null;
  /** The PDFs in the current server-driven run, in upload order (one entry for a single scan). */
  serverRun: {name: string; size: number}[] | null;
  /** Earlier scans of the current multi-scan run, still followed after the next scan started. */
  priorScans: PriorScan[];
  active: number; // queued + running + waiting
  addFiles: (files: File[]) => Promise<void>;
  retry: (id: string) => void;
  cancel: (id: string) => void;
  remove: (id: string) => void;
  setBatchInfo: (patch: Partial<Pick<BatchInfo, 'storeCode' | 'periodStart' | 'periodEnd'>>) => void;
  /** Optional name for a server-driven group upload, shown instead of the filename. */
  uploadName: string;
  setUploadName: (v: string) => void;
  reset: () => void;
  dismissNotice: () => void;
};

const EMPTY_BATCH: BatchInfo = {id: null, storeCode: '', periodStart: '', periodEnd: '', consultant: null, prefilled: false};
const Ctx = createContext<QueueApi | null>(null);

export function useUploadQueue(): QueueApi | null {
  return useContext(Ctx);
}

let seq = 0;
const newId = () => `q${Date.now().toString(36)}${(seq++).toString(36)}`;

export function UploadQueueProvider({company, serverUpload = false, children}: {company: string | null; serverUpload?: boolean; children: React.ReactNode}) {
  const router = useRouter();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [batch, setBatch] = useState<BatchInfo>(EMPTY_BATCH);
  const [preparing, setPreparing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [forms, setForms] = useState<SplitForm[] | null>(null);
  const [splitting, setSplitting] = useState(false);
  // Optional name the user types for a server-driven group upload (shown instead of the
  // filename on the scan tile/header). A ref mirrors it so the stable startServerScan
  // callback can read the latest value without being re-created.
  const [uploadName, setUploadNameState] = useState('');
  const uploadNameRef = useRef('');
  const setUploadName = useCallback((v: string) => {
    uploadNameRef.current = v;
    setUploadNameState(v);
  }, []);
  // Server-driven path (P2), only when the company is on the flag. While a server batch is
  // active the client-driven machinery (scheduler, split, beforeunload) stands down; the
  // ref lets those effects bail synchronously.
  const [serverBatch, setServerBatch] = useState<ServerBatchState | null>(null);
  const [serverRun, setServerRun] = useState<{name: string; size: number}[] | null>(null);
  const [priorScans, setPriorScans] = useState<PriorScan[]>([]);
  const serverBatchRef = useRef<ServerBatchState | null>(null);
  serverBatchRef.current = serverBatch;
  // Stamp when each server page first went 'running', so its progress band eases instead of
  // restarting on every poll.
  const serverStartedAt = useRef(new Map<string, number>());
  const splitFor = useRef<string | null>(null); // batch id already split
  const aborts = useRef(new Map<string, () => void>());
  const batchPromise = useRef<Promise<string | null> | null>(null);
  // Run attempt per item: cancelling (before the request goes out) or retrying bumps
  // it, so a superseded run stops at the gate and never overwrites a newer one.
  const attempt = useRef(new Map<string, number>());
  // How many times each item has been auto-retried after a transient failure.
  const autoTries = useRef(new Map<string, number>());
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const batchRef = useRef(batch);
  batchRef.current = batch;
  // The company the queue's work belongs to (fixed while a batch is in flight, even if
  // the user switches views meanwhile).
  const queueCompany = useRef<string | null>(company);
  if (!items.length) queueCompany.current = company;

  const patch = useCallback((id: string, p: Partial<QueueItem> | ((i: QueueItem) => Partial<QueueItem>)) => {
    setItems((all) => all.map((i) => (i.id === id ? {...i, ...(typeof p === 'function' ? p(i) : p)} : i)));
  }, []);

  /** Create the batch once (shared by concurrent first uploads). */
  const ensureBatch = useCallback(async (): Promise<string | null> => {
    if (batchRef.current.id) return batchRef.current.id;
    if (!batchPromise.current) {
      batchPromise.current = createBatchAction({company: queueCompany.current}).then((r) => {
        if (!r.ok) {
          batchPromise.current = null;
          throw new Error(r.error);
        }
        setBatch((b) => ({...b, id: r.batchId}));
        batchRef.current = {...batchRef.current, id: r.batchId};
        return r.batchId;
      });
    }
    return batchPromise.current;
  }, []);

  // Save store + period to the batch whenever they change — including values typed
  // before the batch existed (saved as soon as it's created). Debounced while typing.
  useEffect(() => {
    if (!batch.id) return;
    const company = queueCompany.current;
    const t = setTimeout(() => {
      void updateBatchInfoAction({
        company,
        batchId: batch.id!,
        storeCode: batch.storeCode,
        periodStart: batch.periodStart,
        periodEnd: batch.periodEnd,
      });
    }, 400);
    return () => clearTimeout(t);
  }, [batch.id, batch.storeCode, batch.periodStart, batch.periodEnd]);

  /** Refresh server data once a burst of finished uploads settles, not after each one. The cached lists are
   *  dropped first (uploadLandedAction), or the refresh would bring the old list back. */
  const salesLanded = useRef(false);
  const refreshSoon = useCallback(
    (sales = false) => {
      salesLanded.current ||= sales;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        refreshTimer.current = null;
        const withSales = salesLanded.current;
        salesLanded.current = false;
        void uploadLandedAction({company: queueCompany.current, sales: withSales})
          .catch(() => {}) // the refresh below still runs; the route expires the lists too
          .finally(() => {
            router.refresh();
            refreshNavBadges();
          });
      }, 400);
    },
    [router],
  );
  useEffect(() => () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
  }, []);

  // A transient failure gets AUTO_RETRY_MAX automatic re-tries (with backoff) before it's
  // shown as failed; a permanent one is marked failed straight away. Re-queuing lets the
  // scheduler pick it up again like a manual retry.
  const failOrRetry = useCallback(
    (id: string, info: {error: string; transient: boolean; serverStatus?: string; pageKind?: string}) => {
      const tries = autoTries.current.get(id) ?? 0;
      if (info.transient && tries < AUTO_RETRY_MAX) {
        autoTries.current.set(id, tries + 1);
        patch(id, {state: 'failed', serverStatus: info.serverStatus, pageKind: info.pageKind, retrying: true, error: 'Didn’t go through, retrying…'});
        setTimeout(() => {
          setItems((all) =>
            all.map((i) =>
              i.id === id && i.state === 'failed'
                ? {...i, state: 'queued', retrying: false, error: undefined, phase: 'uploading', uploadFrac: 0, uploadId: undefined, serverStatus: undefined, pageKind: undefined}
                : i,
            ),
          );
        }, AUTO_BACKOFF_MS[Math.min(tries, AUTO_BACKOFF_MS.length - 1)]);
        return;
      }
      patch(id, {state: 'failed', retrying: false, serverStatus: info.serverStatus, pageKind: info.pageKind, error: info.error});
    },
    [patch],
  );

  const run = useCallback(
    async (item: QueueItem) => {
      const token = (attempt.current.get(item.id) ?? 0) + 1;
      attempt.current.set(item.id, token);
      const superseded = () => attempt.current.get(item.id) !== token;
      const company = queueCompany.current;
      if (!company) return patch(item.id, {state: 'failed', error: 'No company in view.'});
      patch(item.id, {state: 'running', phase: 'uploading', uploadFrac: 0, phaseAt: Date.now(), startedAt: Date.now(), error: undefined});
      let batchId: string | null = null;
      try {
        if (item.kind === 'pdf') batchId = await ensureBatch();
      } catch (e) {
        if (superseded()) return; // cancelled (and maybe retried) meanwhile
        return patch(item.id, {state: 'failed', error: e instanceof Error ? e.message : 'Could not start the upload.'});
      }
      // Cancelled while the batch was being created: don't send.
      if (superseded()) return;
      const b = batchRef.current;
      const {promise, abort} = sendUpload({
        company,
        file: item.file,
        batchId,
        periodStart: item.kind === 'csv' ? b.periodStart : undefined,
        periodEnd: item.kind === 'csv' ? b.periodEnd : undefined,
        onUploadProgress: (f) => patch(item.id, {uploadFrac: f}),
        onStage: (ev) =>
          // A heartbeat re-emits the current stage; don't reset phaseAt then, or the
          // progress band restarts every 12s. Only reset when the phase truly changes.
          patch(item.id, (i) => ({
            phase: ev.stage,
            phaseAt: i.phase === ev.stage ? i.phaseAt : Date.now(),
            ...(ev.stage === 'reading' ? {reading: {page: ev.page, items: ev.items}} : {}),
          })),
      });
      aborts.current.set(item.id, abort);
      let res: UploadResult;
      try {
        res = await promise;
      } catch (e) {
        aborts.current.delete(item.id);
        if (e instanceof DOMException && e.name === 'AbortError') return patch(item.id, {state: 'cancelled'});
        // A cut stream / network blip / timeout — transient, so auto-retry before failing.
        return failOrRetry(item.id, {transient: true, error: e instanceof Error ? e.message : 'Upload failed.'});
      }
      aborts.current.delete(item.id);
      if (res.status === 'needs_review' || res.status === 'committed') {
        autoTries.current.delete(item.id); // read through — clear the retry counter
        patch(item.id, {
          state: 'done',
          phase: 'done',
          finishedAt: Date.now(),
          uploadId: res.uploadId,
          serverStatus: res.status,
          page: res.page,
          formVersion: res.formVersion,
          rows: res.rows,
          flagged: res.flagged,
          rowsCommitted: res.rowsCommitted,
          watsons: res.watsons,
        });
        // Page 1 prints the store + period: prefill the batch if the user hasn't typed them.
        const h = res.header;
        if (res.page === 1 && h) {
          setBatch((cur) => ({
            ...cur,
            storeCode: cur.storeCode || h.storeCode || '',
            periodStart: cur.periodStart || h.periodStart || '',
            periodEnd: cur.periodEnd || h.periodEnd || '',
            consultant: cur.consultant ?? h.consultant ?? null,
            prefilled: cur.prefilled || Boolean((!cur.storeCode && h.storeCode) || (!cur.periodStart && h.periodStart)),
          }));
        }
        refreshSoon(item.kind !== 'pdf'); // the Files list picks up the new rows
      } else {
        if (res.uploadId) {
          patch(item.id, {uploadId: res.uploadId});
          refreshSoon(); // the list shows it as failed or set aside
        }
        // A genuine processing error ('failed') is transient and worth a retry; a page
        // set aside ('rejected': sales / blank / not-an-inventory-page) is permanent.
        failOrRetry(item.id, {
          transient: res.status === 'failed',
          serverStatus: res.status,
          pageKind: res.pageKind,
          // No raw HTTP status in front of the user — a plain, non-technical line.
          error: res.error ?? res.errors?.[0] ?? 'We couldn’t read this page. Please try again.',
        });
      }
    },
    [ensureBatch, patch, refreshSoon, failOrRetry],
  );

  // Scheduler: keep CONCURRENCY uploads going; CSVs wait for the batch period.
  useEffect(() => {
    if (serverBatchRef.current) return; // server-driven: the server reads the pages, not this queue
    const hasPeriod = Boolean(batch.periodStart && batch.periodEnd);
    const waiting = items.filter((i) => i.state === 'waiting_period');
    if (hasPeriod && waiting.length) {
      setItems((all) => all.map((i) => (i.state === 'waiting_period' ? {...i, state: 'queued'} : i)));
      return;
    }
    for (const i of nextToRun(items, CONCURRENCY)) {
      if (i.kind === 'csv' && !hasPeriod) {
        patch(i.id, {state: 'waiting_period'});
        continue;
      }
      void run(i);
    }
  }, [items, batch.periodStart, batch.periodEnd, run, patch]);

  const active = items.filter((i) => i.state === 'queued' || i.state === 'running' || i.state === 'waiting_period').length;

  // Many stores in one scan (Q25): once every page is read, split the drop into one
  // batch per FORM. The server groups by the Phase 0 classification (store · period ·
  // version), which separates a shuffled multi-store scan the old page-number heuristic
  // couldn't. Runs once per batch; a single-form drop is a cheap no-op.
  useEffect(() => {
    if (serverBatchRef.current) return; // server-driven: the batch page splits forms server-side
    if (active > 0 || !batch.id || splitting || splitFor.current === batch.id) return;
    if (!items.some((i) => i.kind === 'pdf' && i.state === 'done')) return;
    splitFor.current = batch.id;
    setSplitting(true);
    void splitFormsAction({company: queueCompany.current, batchId: batch.id})
      .then((r) => {
        if (r.ok && r.forms.length > 1) {
          setForms(r.forms);
          // The store and period typed for the drop no longer apply: each form has its own.
          setBatch((b) => ({...b, storeCode: '', periodStart: '', periodEnd: '', consultant: null, prefilled: false}));
        } else if (!r.ok) setNotice(r.error);
        router.refresh();
      })
      .finally(() => setSplitting(false));
  }, [active, batch.id, items, splitting, router]);

  // Leaving the app (reload / close) would kill in-flight CLIENT uploads — warn first. The
  // server-driven path is refresh-safe once its file is up (the work lives in the DB), but the
  // PDF itself still uploads from this browser, and several PDFs go up one after another:
  // warn while any of them is still uploading.
  const serverUploadsLeft = Boolean(serverBatch && (serverBatch.phase === 'uploading' || (serverBatch.part && serverBatch.part.index < serverBatch.part.total)));
  useEffect(() => {
    if (serverBatch && !serverUploadsLeft) return;
    if (!serverUploadsLeft && !items.some((i) => i.state === 'queued' || i.state === 'running')) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [items, serverBatch, serverUploadsLeft]);

  // Server-driven path: start one whole-scan upload, then let the poll effect watch it.
  // Returns the batch id, or null when it failed, so a run of several scans stops there.
  const startServerScan = useCallback(async (file: File, opts?: {name?: string; part?: {index: number; total: number}}): Promise<string | null> => {
    const company = queueCompany.current;
    if (!company) {
      setNotice('No company in view.');
      return null;
    }
    const part = opts?.part;
    setForms(null);
    setItems([]); // a server batch replaces any prior list
    serverStartedAt.current.clear();
    setServerBatch({id: '', totalPages: 0, totalBytes: file.size, phase: 'uploading', uploadFrac: 0, part});
    try {
      const {batchId, pages} = await signAndIngestScan({
        company,
        file,
        name: opts ? opts.name : uploadNameRef.current.trim() || undefined,
        onProgress: (f) => setServerBatch((b) => (b ? {...b, uploadFrac: f} : b)),
        onPhase: (p) => setServerBatch((b) => (b ? {...b, phase: p} : b)),
      });
      setBatch((b) => ({...b, id: batchId}));
      batchRef.current = {...batchRef.current, id: batchId};
      setServerBatch({id: batchId, totalPages: pages, totalBytes: file.size, phase: 'reading', uploadFrac: 1, part});
      refreshSoon(); // its tile shows in Files while it reads, not only once every page is done
      return batchId;
    } catch (e) {
      setServerBatch(null);
      const why = e instanceof Error ? e.message : 'Upload failed. Please try again.';
      setNotice(part && part.total > 1 ? `Scan ${part.index} of ${part.total} (${file.name}): ${why}` : why);
      return null;
    }
  }, [refreshSoon]);

  // Build the item list from a progress poll, so the existing uploader rows render a
  // server-driven scan exactly like a client-driven one (progress bands, pills, review link).
  const synthServerItems = useCallback((pages: ServerPageProgress[], perPageSize: number): QueueItem[] => {
    const now = Date.now();
    return pages.map((p) => {
      const state = serverPageState(p.status);
      let started = serverStartedAt.current.get(p.uploadId) ?? null;
      if (state === 'running' && started == null) {
        started = now;
        serverStartedAt.current.set(p.uploadId, started);
      }
      return {
        id: p.uploadId,
        file: SERVER_PLACEHOLDER_FILE,
        name: p.filename,
        size: perPageSize,
        kind: 'pdf',
        state,
        phase: state === 'running' ? 'reading' : state === 'done' ? 'done' : 'uploading',
        uploadFrac: 1,
        phaseAt: started ?? 0,
        startedAt: started,
        reading: state === 'running' && p.page ? {page: p.page, items: 0} : null,
        uploadId: p.uploadId,
        serverStatus: p.status,
        pageKind: p.pageKind ?? undefined,
        page: p.page ?? undefined,
        formVersion: p.formVersion ?? undefined,
        rows: p.rows ?? undefined,
        flagged: p.flagged ?? undefined,
      } satisfies QueueItem;
    });
  }, []);

  // Poll the earlier scans of a multi-scan run until each settles (the current scan polls below).
  const openPrior = priorScans.filter((p) => !p.settled).map((p) => p.batchId).join(',');
  useEffect(() => {
    if (!openPrior) return;
    const ids = openPrior.split(',');
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      for (const batchId of ids) {
        const r = await serverBatchProgressAction({company: queueCompany.current, batchId});
        if (cancelled) return;
        if (!r.ok) continue;
        const t = tallyServerPages(r.progress.pages);
        const first = r.progress.pages[0]?.filename;
        setPriorScans((list) =>
          list.map((p) => (p.batchId === batchId ? {...p, ...t, source: first ? scanPosition(first)?.source ?? first : p.source, settled: r.progress.pages.length > 0 && r.progress.settled} : p)),
        );
      }
      timer = setTimeout(poll, SERVER_POLL_MS);
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [openPrior]);

  // Poll the server batch's page progress while it reads; stop once every page has settled.
  useEffect(() => {
    if (!serverBatch?.id || serverBatch.phase === 'done') return;
    const batchId = serverBatch.id;
    const perPageSize = serverBatch.totalPages > 0 ? Math.round(serverBatch.totalBytes / serverBatch.totalPages) : serverBatch.totalBytes;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      const r = await serverBatchProgressAction({company: queueCompany.current, batchId});
      if (cancelled) return;
      if (r.ok) {
        setItems(synthServerItems(r.progress.pages, perPageSize));
        if (r.progress.pages.length > 0 && r.progress.settled) {
          setServerBatch((b) => (b ? {...b, phase: 'done'} : b));
          router.refresh(); // the Files list + review picks up the final rows
          return;
        }
      }
      timer = setTimeout(poll, SERVER_POLL_MS);
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [serverBatch?.id, serverBatch?.phase, serverBatch?.totalPages, serverBatch?.totalBytes, synthServerItems, router]);

  const addFiles = useCallback(
    async (files: File[]) => {
      setNotice(null);
      // Server-driven path (flagged companies): each whole scan PDF is uploaded once and read
      // server-side. Several PDFs go up one after another, each as its own scan (a typed name
      // gets " · part N"). A drop with a CSV/XLSX in it stays on the client-driven path below.
      const plan = planServerScans(files, serverUpload, uploadNameRef.current);
      if (plan.kind === 'server') {
        const empty = files.filter((f) => f.size === 0);
        if (empty.length) {
          setNotice(`${empty.map((f) => `“${f.name}”`).join(', ')} ${empty.length === 1 ? 'is' : 'are'} empty.`);
          return;
        }
        setServerRun(files.map((f) => ({name: f.name, size: f.size})));
        setPriorScans([]);
        if (files.length === 1) {
          await startServerScan(files[0]);
          return;
        }
        for (const [i, f] of files.entries()) {
          const scan = plan.scans[i];
          // The scan before this one keeps reading on the server; keep a row for it before the
          // panel switches to this scan.
          const batchId = await startServerScan(f, {name: scan.name, part: {index: scan.index, total: scan.total}});
          if (!batchId) return;
          if (i < files.length - 1) {
            setPriorScans((list) => [...list, {name: f.name, batchId, source: null, settled: false, total: 0, read: 0, setAside: 0, failed: 0, inFlight: 0}]);
          }
        }
        return;
      }
      const problems: string[] = [];
      const accepted: File[] = [];
      setPreparing(true);
      try {
        for (const f of files) {
          const k = kindOfFile(f.name);
          if (!k) {
            problems.push(`“${f.name}” isn’t a .csv, .xlsx or .pdf.`);
            continue;
          }
          if (f.size === 0) {
            problems.push(`“${f.name}” is empty.`);
            continue;
          }
          if (k === 'pdf') {
            // A multi-store scan can be a big PDF (the September scan is ~114 MB). Split
            // it into single pages FIRST, then apply the 25 MB limit per page — a whole
            // handwritten scan is large, but each page is ~1 MB. Only a genuinely huge
            // single page is refused, and the rest of the scan still goes through.
            try {
              const pages = await splitPdfPages(f, (i, n) => splitName(f.name, i, n));
              const big = pages.filter((p) => p.size > MAX_FILE_BYTES);
              if (big.length) {
                problems.push(`${big.length} ${big.length === 1 ? 'page is' : 'pages are'} over 25 MB and ${big.length === 1 ? 'was' : 'were'} skipped. Re-scan at a lower resolution.`);
              }
              accepted.push(...pages.filter((p) => p.size <= MAX_FILE_BYTES));
            } catch (e) {
              problems.push(e instanceof Error ? e.message : `“${f.name}” couldn’t be opened.`);
            }
          } else {
            // CSV / XLSX are not split, so the 25 MB limit applies to the whole file.
            if (f.size > MAX_FILE_BYTES) {
              problems.push(`“${f.name}” is over 25 MB.`);
              continue;
            }
            accepted.push(f);
          }
        }
      } finally {
        setPreparing(false);
      }
      setItems((all) => {
        const room = Math.max(0, MAX_BATCH_FILES - all.filter((i) => i.state !== 'cancelled').length);
        if (accepted.length > room) problems.push(`Up to ${MAX_BATCH_FILES} files per batch, so ${accepted.length - room} were left out.`);
        const added: QueueItem[] = accepted.slice(0, room).map((file) => ({
          id: newId(),
          file,
          name: file.name,
          size: file.size,
          kind: kindOfFile(file.name) ?? 'pdf',
          state: 'queued',
          phase: 'uploading',
          uploadFrac: 0,
          phaseAt: 0,
          startedAt: null,
          reading: null,
        }));
        return [...all, ...added];
      });
      if (problems.length) setNotice(problems.join(' '));
    },
    [serverUpload, startServerScan],
  );

  const api = useMemo<QueueApi>(
    () => ({
      company: queueCompany.current,
      batch,
      items,
      preparing,
      notice,
      forms,
      splitting,
      serverMode: Boolean(serverBatch),
      serverUpload,
      serverBatch,
      serverRun,
      priorScans,
      active,
      addFiles,
      retry: (id) => {
        // Server-driven: re-read the stored page on the server; polling reflects the outcome.
        if (serverBatchRef.current) {
          const now = Date.now();
          serverStartedAt.current.set(id, now);
          patch(id, {state: 'running', phase: 'reading', error: undefined, serverStatus: 'processing', startedAt: now, phaseAt: now});
          void sendReread({company: queueCompany.current!, uploadId: id}).promise.catch(() => {});
          return;
        }
        autoTries.current.delete(id); // a manual retry earns a fresh set of auto-retries
        patch(id, (i) =>
          i.state === 'failed' || i.state === 'cancelled'
            ? {state: 'queued', retrying: false, error: undefined, phase: 'uploading', uploadFrac: 0, uploadId: undefined, serverStatus: undefined}
            : {},
        );
      },
      cancel: (id) => {
        if (serverBatchRef.current) return; // the server owns the read; nothing to cancel client-side
        const abort = aborts.current.get(id);
        if (abort) return abort();
        const item = items.find((i) => i.id === id);
        // Running but not sent yet (the batch is still being created): stop it at the gate.
        if (item?.state === 'running') attempt.current.set(id, (attempt.current.get(id) ?? 0) + 1);
        patch(id, (i) => (i.state === 'queued' || i.state === 'waiting_period' || i.state === 'running' ? {state: 'cancelled'} : {}));
      },
      remove: (id) => {
        if (serverBatchRef.current) return; // the list mirrors server state; there's nothing local to drop
        setItems((all) => all.filter((i) => i.id !== id || i.state === 'running'));
      },
      setBatchInfo: (p) => setBatch((cur) => ({...cur, ...p, prefilled: false})),
      uploadName,
      setUploadName,
      reset: () => {
        if (!serverBatchRef.current && items.some((i) => i.state === 'running')) return;
        setItems([]);
        setBatch(EMPTY_BATCH);
        setForms(null);
        setServerBatch(null);
        setServerRun(null);
        setPriorScans([]);
        setUploadName('');
        serverStartedAt.current.clear();
        splitFor.current = null;
        batchPromise.current = null;
        attempt.current.clear();
        setNotice(null);
      },
      dismissNotice: () => setNotice(null),
    }),
    // company: queueCompany.current follows it whenever the queue is empty.
    [batch, items, preparing, notice, forms, splitting, serverBatch, serverRun, priorScans, serverUpload, active, addFiles, patch, company, uploadName, setUploadName],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
