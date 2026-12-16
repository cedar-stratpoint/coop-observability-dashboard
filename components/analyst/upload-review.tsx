'use client';

import {useCallback, useEffect, useMemo, useRef, useState, useTransition} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {NextDecide} from '@/components/analyst/step-strip';
import {useRouter, useSearchParams} from 'next/navigation';
// Type only: the enum's runtime module is internal to Next, the value is the string 'full'.
import type {PrefetchKind} from 'next/dist/client/components/router-reducer/router-reducer-types';
import {ArrowDown, ArrowLeft, ArrowRight, CalendarClock, History, Check, CheckCircle2, EqualNot, Info, PencilLine, ChevronLeft, ChevronRight, Crosshair, ExternalLink, FileText, Loader2, RefreshCw, Undo2, X} from 'lucide-react';
import type {ExtractionRecord, FormPageStrip, StoreCheck, StoreOption, UploadRow} from '@/src/goldline-data';
import {storeCheckNote} from '@/src/store-check-note';
import {titleName} from '@/src/goldline-ui';
import {StoreCodeField} from '@/components/analyst/store-code-field';
import type {ExtractedRow} from '@/src/goldline-extract-run';
import {commitReview, setBandPriceAction, setBandPricesAction, setFormTotalAction} from '@/app/uploads/actions';
import {answeredBandRows, bandFlagRows, cleanBands, mathClearedRows, withPickedPrices} from '@/src/band-prices';
import {reopenedNote, reviewedRows} from '@/src/goldline-reopen';
import {scanPageLabel} from '@/src/upload-batch';
import {ReopenPageDialog} from '@/components/analyst/reopen-page-dialog';
import {PeriodField} from '@/components/analyst/period-field';
import {PageJumper, type JumpPage} from '@/components/analyst/page-jumper';
import {ScanProgressStrip, progressAfterCommit, type ProgressPage} from '@/components/analyst/scan-progress';
import {progressState} from '@/src/scan-progress';
import {FloatingCommitBar, useLeaveGuard} from '@/components/analyst/review-leave-guard';
import {packPage, pageEdited, unpackPage, type DraftPage} from '@/src/review-draft';
import {VERSION_COLOR, VERSION_LABEL} from '@/src/goldline-triage-format';
import {gapFixes} from '@/src/goldline-total-check';
import {onHandOf} from '@/src/goldline-inventory';
import {closestBas} from '@/src/goldline-ba';
import {SearchableSelect} from '@/components/analyst/searchable-select';
import {settleCommitHandoff, startCommitHandoff, uploadIdOf} from '@/components/analyst/commit-handoff';
import {showScanFiled} from '@/components/analyst/scan-filed';
import {useChainPriceToast} from '@/components/analyst/chain-price-toast';
import {ReadyStrip} from '@/components/analyst/ready-strip';
import {pageReadiness, type ReadyCheck} from '@/src/review-readiness';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {DocumentConfidence} from '@/components/analyst/document-confidence';
import {ConfidenceSticky} from '@/components/analyst/confidence-sticky';
import {ScanPageViewer, type ScanHighlight} from '@/components/analyst/scan-page-viewer';
import {scanPointBox, scanPointNote, useScanRotation, viewLines} from '@/components/analyst/scan-rotation';
import {usePageLines} from '@/components/analyst/page-lines';
import {SheetViewer} from '@/components/analyst/sheet-viewer';
import {measuredAt} from '@/src/goldline-ruled-lines';
import {estimateRowBoxes, totalBoxEstimate} from '@/src/row-box-fill';
import {sendReread} from '@/src/upload-transport';
import {reviewRowEl, ReviewRows, type ColKey, type ReviewView} from '@/components/analyst/review-rows';
import {ReviewFlagsProvider} from '@/components/analyst/review-flags';
import type {ReviewMark} from '@/src/goldline-review-marks';
import type {AddableItem} from '@/src/review-add-row';
import {markReturn, NamedReturnLink, previousEntryUrl, ReturnLink, returnTarget, useTrackReturnRow} from '@/components/analyst/back-nav';
import {LOW_BELOW, rowConfidence, toneText} from '@/src/review-confidence';
import {nextOpenFlag, pageTotal, parseWrittenTotal, reconcile, stepFlag, unresolvedFlags, type CatalogLite} from '@/src/review-workbench';

// Review workbench for one scanned inventory page. Shows the staged Claude Vision
// read, pre-filled and editable; low-confidence rows are flagged so the reviewer
// fixes the exceptions, confirms the header (store + period), and commits to
// inventory. A sales CSV has no extraction, so it renders a status summary.

const LOW = LOW_BELOW; // below this a row is flagged for human eyes (shared with the confidence summary).
const peso = (n: number) => `₱${n.toLocaleString('en-US', {maximumFractionDigits: 0})}`;

type EditRow = ExtractedRow;

/** The one-page view's place in the scan (from the Per file list): its label, the ‹ ›
 *  neighbours in that same filtered list, and the list itself for a fresh-tab Back. */
export type PageCrumb = {label: string; href: string};
export type PageNav = {
  source: string;
  label: string;
  prevHref: string | null;
  nextHref: string | null;
  backHref: string;
  /** Every page the stepper walks (same filter and scope), for the "Page n of N" picker. */
  pages?: JumpPage[];
  /** Every page of the scan (or scope) whatever the filter: the progress strip (end-moments flag). */
  progress?: ProgressPage[];
  /** The clickable trail shown top-left: the scan, then the chosen store/BA when scoped. The
   *  last segment links to where Back goes. */
  crumbs: PageCrumb[];
};
/** Coop's suggestion for this page's header. `storeFrom` says where the store came from. */
export type PageSuggestionView = {
  storeCode: string | null;
  storeFrom: 'page' | 'batch' | null;
  periodStart: string | null;
  periodEnd: string | null;
  consultant: string | null;
  /** Doubt about the store read on the page (see StoreCheck in goldline-data). */
  storeCheck?: StoreCheck | null;
  /** The store name written on the page, as read. */
  storeName?: string | null;
  /** Nothing proved whether this page is V1 or V2 (the layout read was empty, the classifier unsure). */
  versionUnsure?: boolean;
  /** Set when `consultant` is the form's agreed BA: what this page itself read (null = none). */
  consultantRead?: string | null;
  /** The year the page read when Coop moved its period to the scan's year (QA Nov 27), else null. */
  periodYearRead?: number | null;
  /** The end day as written when it was past the month's last ("Sept 16 to 31"), else null. */
  periodEndDayRead?: number | null;
  /** The period as read when its end came before its start ("Oct 16 to Oct 1"), else null. */
  periodReadAs?: {start: string; end: string} | null;
};

// What the last committed page of a scan used, so the next page (pages 2 to 5 rarely print a
// store) can start from it, plus a one-line "committed" note to show after moving on. Kept
// per tab in sessionStorage: a convenience, never the source of truth.
type Carry = {storeCode: string; periodStart: string; periodEnd: string; ba: string; done?: string};
const carryKey = (source: string) => `coop.perfile.carry.${source}`;
function readCarry(source: string): Carry | null {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(carryKey(source)) ?? 'null');
    return v && typeof v.storeCode === 'string' ? (v as Carry) : null;
  } catch {
    return null;
  }
}
function writeCarry(source: string, c: Carry) {
  try {
    window.sessionStorage.setItem(carryKey(source), JSON.stringify(c));
  } catch {
    /* storage blocked: the next page just starts from its own suggestion */
  }
}

const navBtn =
  'inline-flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-[transform,border-color,color] duration-150 ease-out hover:border-foreground/30 hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transition-none';

function toIntOrNull(s: string): number | null {
  const t = s.trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/** The header's text and date fields: full cell width, the grid's field height. */
const FIELD =
  'h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60 disabled:hover:border-border';

export function UploadReview({
  company,
  canEdit,
  upload,
  extraction,
  scanUrl,
  productNames = {},
  rowNames,
  inventoryHref = null,
  decideStore = null,
  committedHead = null,
  catalog: baseCatalog = {},
  pageStrip = null,
  stores = [],
  nav = null,
  suggestion = null,
  periodDefault = null,
  rowNotes = {},
  bas,
  baDefault = null,
  endMoments = false,
  marks = [],
  addable = [],
}: {
  /** Catalog products the reviewer can add as rows (NICH-42 Add product row). */
  addable?: AddableItem[];
  company: string;
  canEdit: boolean;
  upload: UploadRow;
  extraction: ExtractionRecord | null;
  /** This page's review flags (NICH-42). */
  marks?: ReviewMark[];
  /** Same-origin proxy path to the stored scan (streams the private file), or null. */
  scanUrl?: string | null;
  /** item_code → printed product name (from the page manifest), for the rows table. */
  productNames?: Record<string, string>;
  /** Each row's own product name, in row order. */
  rowNames?: (string | null)[];
  /** Inventory page for the store + period this scan was committed to, once committed. */
  inventoryHref?: string | null;
  /** The store this committed page counted, for "Next: Decide for 854" (Dec 9 plan, D8). */
  decideStore?: string | null;
  /** What this page was committed as (its Inventory rows), so a committed page shows that, not the read. */
  committedHead?: {store_code: string; period_start: string; period_end: string; consultant: string | null} | null;
  /** item_code → printed product line + price (catalog), for the form grid and totals check. */
  catalog?: Record<string, CatalogLite>;
  /** Form pages 1–5 of THIS form (same count, or the same upload batch), with flags. */
  pageStrip?: FormPageStrip | null;
  /** The company's stores, for the store picker. */
  stores?: StoreOption[];
  /** Set when opened from a scan's Per file list: the one-page view with ‹ › arrows. */
  nav?: PageNav | null;
  /** Coop's prefill for store / period / BA in the one-page view. */
  suggestion?: PageSuggestionView | null;
  /** The period to prefill (YYYY-MM-DD) when there is no suggestion (page opened on its own). */
  periodDefault?: {start: string | null; end: string | null; yearRead?: number | null; endDayRead?: number; readAs?: {start: string; end: string}} | null;
  /** Row index → a history-check note (the store's last count can't explain the row); flagged. */
  rowNotes?: Record<number, string>;
  /** The BA list (each store's current BA and every name), for the BA field. */
  bas?: {byStore: Record<string, string>; names: string[]; roster?: string[]};
  /** The BA field's default on a page in review, and the note when it isn't the page's own read. */
  baDefault?: {name: string | null; note: string | null} | null;
  /** Peak-end plan (GOLDLINE_END_MOMENTS_COMPANIES): calm recovery card for a page that didn't read. */
  endMoments?: boolean;
}) {
  const router = useRouter();
  // Opened from the Flags hub (?from=flags): Back names the flags view it came from and returns
  // there; the page strip and the batch link keep the trip going.
  const search = useSearchParams();
  const fromFlags = search.get('from') === 'flags';
  const keepFrom = fromFlags ? '?from=flags' : '';
  const committed = upload.status === 'committed' || extraction?.status === 'confirmed';
  // Re-read a failed page in place (synchronous, heartbeat-kept-alive), then refresh to pick up
  // the new status/reason — so a "couldn't read" page is retried without leaving this screen.
  const [rereading, setRereading] = useState(false);
  // Upside-down scans show upright; the reviewer can flip any page the detection got wrong.
  const rot = useScanRotation(upload.id, upload.orientation);
  // The ‹ › stepper replaces in place, so keep the scan board's remembered row on this page:
  // Back then marks the page you were last on.
  useTrackReturnRow('scan', upload.id, '/uploads/');
  // The row the reviewer points at (hover or focus): boxed on the scan beside the rows when the read
  // located it.
  const [pointRow, setPointRow] = useState<number | null>(null);
  // Hovering the totals points the scan at the paper's TOTAL box, under the last row (QA Nov 29).
  const [pointTotal, setPointTotal] = useState(false);
  const rereadPage = () => {
    setRereading(true);
    sendReread({company, uploadId: upload.id})
      .promise.catch(() => {})
      .finally(() => {
        setRereading(false);
        router.refresh();
      });
  };
  const [lightboxOpen, setLightboxOpen] = useState(false);
  // When the lightbox was opened from a row's "locate on scan", the approximate band to draw.
  const [lightboxHighlight, setLightboxHighlight] = useState<ScanHighlight | undefined>(undefined);
  // Sentinel at the end of the full confidence summary; the sticky condensed bar shows once it
  // scrolls above the app header.
  const confEnd = useRef<HTMLDivElement>(null);

  const head = extraction?.data;
  // The form's layout, for the version pill beside "Inventory form · page n of 5" (QA Nov 29).
  const formVersion = (['legacy', 'v1', 'v2', 'unknown'] as const).find((v) => v === upload.form_version) ?? null;
  const [rows, setRows] = useState<EditRow[]>(() => (head?.rows ?? []).map((r) => ({...r})));
  // A reopened page (Nov 27) starts from what it was committed as: store, period and BA.
  const reopened = !committed ? head?.reopened ?? null : null;
  // A committed page shows what it was committed as (QA Nov 29: it showed the page's raw read, so a
  // corrected BA looked unsaved). Same shape as the reopened record.
  const savedAs = reopened ?? (committed && committedHead ? committedHead : null);
  const [storeCode, setStoreCode] = useState(savedAs?.store_code ?? suggestion?.storeCode ?? head?.store_code ?? '');
  // Never the reader's raw text ("10/16/2026"): a date box blanks any value not YYYY-MM-DD.
  const [periodStart, setPeriodStart] = useState(savedAs?.period_start ?? suggestion?.periodStart ?? periodDefault?.start ?? '');
  const [periodEnd, setPeriodEnd] = useState(savedAs?.period_end ?? suggestion?.periodEnd ?? periodDefault?.end ?? '');
  // The BA written on the form. Blank saves under the store's BA from earlier forms.
  const [ba, setBa] = useState(savedAs?.consultant ?? baDefault?.name ?? suggestion?.consultant ?? head?.consultant ?? '');
  // The BA field shows on every page with the BA list, not only the scan's Per file view (owner
  // QA, Dec 1: a page opened from Flags couldn't correct a misread BA).
  const showBa = Boolean(nav || bas);
  const initialHeader = useRef({storeCode, periodStart, periodEnd, ba});
  // The leave guard's navigate, for the ← / → keys (the guard is set up further down, with the draft).
  const goRef = useRef<((href: string, replace?: boolean) => void) | null>(null);
  // What the BA field started as: a name the reviewer typed over it is saved as typed (QA Nov 29).
  const [baStart] = useState(ba);
  // Only a name the reviewer picked or typed counts as typed (it can respell a roster BA at commit).
  // A restored draft or a name carried from the previous page doesn't (regression review, Dec 1).
  const baEdited = useRef(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  // After "Reopen page" the dialog closes and the page reloads with the page back in review;
  // that reload takes a few seconds, so the banner says it's under way (Nov 29).
  const [reopening, startReopen] = useTransition();
  // The commit landed: the button says so while the page moves on (or reloads as committed).
  const [committedNow, setCommittedNow] = useState(false);
  // Arriving from "Commit and go to next page": let the "committed" card go now this page is here.
  useEffect(() => settleCommitHandoff(upload.id), [upload.id]);
  // Speed (Nov 30): load the next page in full once this one is idle, so › and the arrow key
  // open it at once instead of waiting on the server. The arrow <Link>s only prefetch down to
  // the loading skeleton on their own (a dynamic page). A commit clears the router cache, so
  // "Commit and go to next page" still renders fresh; this covers stepping and looking.
  const nextHref = nav?.nextHref ?? null;
  useEffect(() => {
    if (!nextHref) return;
    const go = () => router.prefetch(nextHref, {kind: 'full' as PrefetchKind});
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(go, {timeout: 2000});
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(go, 600);
    return () => clearTimeout(t);
  }, [nextHref, router]);
  // The year the page read when Coop moved its period to the scan's year (QA Nov 27).
  const yearRead = reopened ? null : (suggestion?.periodYearRead ?? periodDefault?.yearRead ?? null);
  const endDayRead = reopened ? null : (suggestion?.periodEndDayRead ?? periodDefault?.endDayRead ?? null);
  const periodReadAs = reopened ? null : (suggestion?.periodReadAs ?? periodDefault?.readAs ?? null);
  const shortDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleString('en-US', {month: 'short', day: 'numeric'});
  const storeBa = bas?.byStore[storeCode] ?? null;
  // The BA picker's list (Nov 29): when the name on the field isn't a recorded spelling, the closest
  // recorded names first ("closest match"), then this store's BA, then the rest of the roster.
  const baOptions = useMemo(() => {
    const names = bas?.roster ?? bas?.names ?? [];
    const onRoster = names.some((n) => n.toLowerCase() === ba.trim().toLowerCase());
    const close = onRoster ? [] : closestBas(ba, names);
    const lead = [
      ...close.map((n) => ({value: n, label: n, hint: n === storeBa ? 'closest · this store' : 'closest match'})),
      ...(storeBa && names.includes(storeBa) && !close.includes(storeBa) ? [{value: storeBa, label: storeBa, hint: 'this store'}] : []),
    ];
    return [...lead, ...names.filter((n) => !lead.some((l) => l.value === n)).map((n) => ({value: n, label: n}))];
  }, [bas, storeBa, ba]);
  const suggestBa = useCallback(
    (query: string) => closestBas(query, bas?.roster ?? bas?.names ?? []).map((n) => ({value: n, label: n, hint: 'closest match'})),
    [bas],
  );
  // Which header fields were carried over from the page committed just before this one.
  const [carried, setCarried] = useState(false);
  const [justDone, setJustDone] = useState<string | null>(null);
  useEffect(() => {
    if (!nav) return;
    const c = readCarry(nav.source);
    if (!c) return;
    // The note shows once, on the page the reviewer moved to after committing.
    if (c.done) {
      setJustDone(c.done);
      writeCarry(nav.source, {...c, done: undefined});
    }
    if (committed || !canEdit) return;
    // Only fill what this page's own reading left empty: its own read always wins.
    const fill = (mine: string | null | undefined, theirs: string, set: (v: string) => void) => {
      if (mine || !theirs) return false;
      set(theirs);
      return true;
    };
    const used = [
      fill(suggestion?.storeCode, c.storeCode, setStoreCode),
      fill(suggestion?.periodStart, c.periodStart, setPeriodStart),
      fill(suggestion?.periodEnd, c.periodEnd, setPeriodEnd),
      fill(baDefault?.name ?? suggestion?.consultant, c.ba, setBa),
    ].some(Boolean);
    setCarried(used);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page (the route keys this component by upload id)
  }, []);

  // ← / → step pages, unless the reviewer is typing in a field (where arrows move the caret).
  useEffect(() => {
    if (!nav) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || lightboxOpen) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const href = e.key === 'ArrowLeft' ? nav.prevHref : e.key === 'ArrowRight' ? nav.nextHref : null;
      if (!href) return;
      e.preventDefault();
      if (goRef.current) goRef.current(href, true);
      else router.replace(href);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, router, lightboxOpen]);
  // Flags = rows under the threshold, fixed at load (editing a value doesn't change
  // the reader's confidence). A flag is resolved by editing its row or "Looks right".
  // Plus one row per band whose paper points at another price than the printed one (QA Nov 25),
  // answered or not: a picked band stays in Needs review, resolved, so the page's flags stay in
  // view (owner QA, Nov 30). It used to drop out once the pick reloaded the page.
  // A low-confidence row that adds up and whose band's paper total matches is checked by Coop, not flagged
  // (Justin, Dec 14; owner Dec 16: row AND group). Same rule as the server's flaggedRowIndexes. A reader note still
  // flags it.
  const cleared = useMemo(() => {
    const set = new Set(mathClearedRows({rows: head?.rows, bands: cleanBands(head?.bands)}, LOW));
    return [...set].filter((i) => rowNotes[i] == null);
  }, [head, rowNotes]);
  const flagged = useMemo(() => {
    const band = new Set(bandFlagRows(cleanBands(head?.bands), {answered: true}));
    const ok = new Set(cleared);
    return (head?.rows ?? []).map((r, i) => ({c: rowConfidence(r.confidence), i, os: Boolean(r.oos?.check)})).filter((x) => (x.c < LOW && !ok.has(x.i)) || x.os || rowNotes[x.i] != null || band.has(x.i)).map((x) => x.i);
  }, [head, rowNotes, cleared]);
  // The band price picks for this form; the totals value a picked band at its picked price.
  const [bands, setBands] = useState(() => cleanBands(head?.bands));
  const catalog = useMemo(() => withPickedPrices(baseCatalog, bands), [baseCatalog, bands]);
  // The pick answers the band's flag; a row also low on confidence still wants its own look.
  const answerBand = (i: number | null | undefined) => {
    if (i != null && rowConfidence(rows[i]?.confidence) >= LOW && !rows[i]?.oos?.check && rowNotes[i] == null) resolve(i);
  };
  // A pick also answers the same band on every open form of the chain (p21): say so, with Undo.
  const chainToast = useChainPriceToast(company);
  async function pickBandPrice(group: string, price: number | null): Promise<string | null> {
    const res = await setBandPriceAction({company, uploadId: upload.id, group, price});
    if (!res.ok) return res.error;
    setBands(res.bands);
    if (price != null) answerBand(res.bands.find((x) => x.group === group)?.first_index);
    chainToast.announce(res.chain);
    return null;
  }
  async function pickBandPrices(picks: Array<{group: string; price: number}>): Promise<string | null> {
    const res = await setBandPricesAction({company, uploadId: upload.id, picks});
    if (!res.ok) return res.error;
    setBands(res.bands);
    for (const p of picks) answerBand(res.bands.find((x) => x.group === p.group)?.first_index);
    chainToast.announce(res.chain);
    return null;
  }
  // Rows a reviewer already committed before a reopen start answered. A committed page had every
  // flag answered (commit waits for that), so it shows them all resolved (QA Nov 29).
  // A band already priced (picked before this visit) starts resolved too, unless its row has its own reason.
  const [resolved, setResolved] = useState<Set<number>>(() =>
    committed ? new Set(flagged) : new Set([...reviewedRows(head?.rows), ...answeredBandRows({rows: head?.rows, bands: cleanBands(head?.bands)}, LOW).filter((i) => rowNotes[i] == null)]),
  );
  // Unsaved edits (QA Nov 29): kept as a draft in this browser as they happen, restored on return,
  // and leaving with any asks first. Store, period and BA count only once the reviewer changes them
  // (not when Coop carries them over from the page before). Dropped on commit.
  const draftKeyPage = `gl-page-draft:${upload.id}`;
  const initialResolved = useRef(resolved);
  const [headerTouched, setHeaderTouched] = useState(false);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const draftReady = useRef(false);
  useEffect(() => {
    draftReady.current = true;
    if (committed || !canEdit || !head?.rows) return;
    try {
      const raw = window.localStorage.getItem(draftKeyPage);
      if (!raw) return;
      const d = JSON.parse(raw) as {v: 1; savedAt: number; page: DraftPage | null; header?: {storeCode: string; periodStart: string; periodEnd: string; ba: string} | null};
      const back = d.page ? unpackPage(head.rows, d.page) : null;
      if (!back && !d.header) return window.localStorage.removeItem(draftKeyPage);
      /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from localStorage after hydration */
      if (back) {
        setRows(back.rows);
        setResolved(new Set([...initialResolved.current, ...back.resolved]));
      }
      if (d.header) {
        setStoreCode(d.header.storeCode);
        setPeriodStart(d.header.periodStart);
        setPeriodEnd(d.header.periodEnd);
        setBa(d.header.ba);
        setHeaderTouched(true);
      }
      setRestoredAt(d.savedAt);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      /* storage blocked or a bad draft: start from the read */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page (the route keys this component by upload id)
  }, []);
  useEffect(() => {
    if (!draftReady.current || committed || !canEdit || !head?.rows) return;
    const page = packPage(head.rows, rows, [...resolved].filter((i) => !initialResolved.current.has(i)));
    const header = headerTouched ? {storeCode, periodStart, periodEnd, ba} : null;
    // Leaving asks only when the reviewer changed something that lives only in this browser:
    // a count, an added product, or the store, period or BA. Not for "Looks right" ticks or a
    // band price (saved on the server the moment it's picked). Owner QA, Nov 30.
    const h0 = initialHeader.current;
    const headerChanged = Boolean(header) && (storeCode !== h0.storeCode || periodStart !== h0.periodStart || periodEnd !== h0.periodEnd || ba !== h0.ba);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived from the draft just packed
    setDirty(pageEdited(head.rows, rows) || headerChanged);
    const t = window.setTimeout(() => {
      try {
        if (!page && !header) window.localStorage.removeItem(draftKeyPage);
        else window.localStorage.setItem(draftKeyPage, JSON.stringify({v: 1, savedAt: Date.now(), page, header}));
      } catch {
        /* storage blocked: the leave guard still asks */
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- head, committed, canEdit and the key are fixed per page
  }, [rows, resolved, headerTouched, storeCode, periodStart, periodEnd, ba]);
  const guard = useLeaveGuard(dirty && !committed && canEdit);
  useEffect(() => {
    goRef.current = guard.go;
  }, [guard.go]);
  const dropDraft = () => {
    try {
      window.localStorage.removeItem(draftKeyPage);
    } catch {
      /* storage blocked */
    }
  };
  const discardDraft = () => {
    dropDraft();
    setRows((head?.rows ?? []).map((r) => ({...r})));
    setResolved(new Set(initialResolved.current));
    setStoreCode(initialHeader.current.storeCode);
    setPeriodStart(initialHeader.current.periodStart);
    setPeriodEnd(initialHeader.current.periodEnd);
    setBa(initialHeader.current.ba);
    setHeaderTouched(false);
    setRestoredAt(null);
  };
  const [active, setActive] = useState<number | null>(null);
  // Jumping to a flag (the navigator) points the scan at that row too.
  useEffect(() => {
    if (active != null) setPointRow(active);
  }, [active]);
  const [view, setView] = useState<ReviewView>(flagged.length ? 'needs' : 'all');
  // The total written on the form (Nov 29): saved with the page, so it survives a reload and a
  // commit, and can be filled in on a committed page. It's a check on Coop's ending value only.
  const savedFormTotal = head?.form_total ?? null;
  // Coop's own reading of the TOTAL box (Dec 16) fills the field until someone types one; a typed total wins.
  const readTotal = head?.paper_total ?? null;
  const [formTotal, setFormTotal] = useState(() => (savedFormTotal != null ? savedFormTotal.toLocaleString('en-US') : readTotal != null ? readTotal.toLocaleString('en-US') : ''));
  const [totalSaved, setTotalSaved] = useState<number | null>(savedFormTotal);
  const [totalState, setTotalState] = useState<{kind: 'idle' | 'saving' | 'saved'} | {kind: 'error'; text: string}>({kind: 'idle'});
  async function saveFormTotal(): Promise<void> {
    if (!canEdit) return;
    const value = parseWrittenTotal(formTotal);
    if (formTotal.trim() && value == null) return setTotalState({kind: 'error', text: 'Type the total as a number.'});
    if (value === totalSaved) return;
    setTotalState({kind: 'saving'});
    const res = await setFormTotalAction({company, uploadId: upload.id, total: value});
    if (!res.ok) return setTotalState({kind: 'error', text: res.error});
    setTotalSaved(value);
    setTotalState({kind: 'saved'});
  }
  const [query, setQuery] = useState(''); // the rows search, lifted so jumping to a flag can clear it
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  const docConfidence = extraction?.docConfidence ?? null;
  const open = unresolvedFlags(flagged, resolved);
  const totals = useMemo(() => pageTotal(rows, catalog), [rows, catalog]);
  // Ready (Dec 16): every row adds up, every group total and the page TOTAL match, nothing open. Then the main button
  // says Approve. It never blocks a commit on its own; the open flags still do.
  const readiness = useMemo(
    () =>
      pageReadiness({
        rows,
        bands,
        openFlags: open,
        answered: resolved,
        storeCode,
        periodStart,
        periodEnd,
        consultant: ba,
        paperTotal: parseWrittenTotal(formTotal),
        coopTotal: totals.total,
      }),
    [rows, bands, open, resolved, storeCode, periodStart, periodEnd, ba, formTotal, totals.total],
  );
  function showCheck(c: ReadyCheck) {
    if (c.key === 'total') {
      const el = document.getElementById('form-total');
      el?.scrollIntoView({behavior: 'smooth', block: 'center'});
      el?.focus({preventScroll: true});
      return;
    }
    if (c.row != null) {
      if (!flagged.includes(c.row)) setView('all');
      goToFlag(c.row);
      return;
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  }
  // Rows the position request missed still get a (dashed) pointer, placed between their neighbours.
  const boxEstimates = useMemo(() => estimateRowBoxes(head?.rows ?? [], (c) => catalog[c]?.productLine, (c) => productNames[c]), [head, catalog, productNames]);
  const totalBox = useMemo(() => totalBoxEstimate((head?.rows ?? []).map((r, i) => r.box ?? boxEstimates[i] ?? null)), [head, boxEstimates]);
  // The scan's printed lines (owner QA, Nov 30: arced scans), so the pointer and the mouse guide
  // follow the paper's own curves. Fetched after the page shows; until then, the straight box.
  const pageLines = usePageLines(upload.id, Boolean(scanUrl && extraction));
  const shownLines = useMemo(() => viewLines(pageLines, rot.flipped), [pageLines, rot.flipped]);
  const pointX = useMemo(() => measuredAt(pageLines, (head?.rows ?? []).map((r) => r.box), head?.slant?.px ?? 0.12), [pageLines, head]);
  const check = reconcile(totals.total, formTotal);
  // Count changes that would close the totals gap exactly (one row, or two), best first.
  const gapHelp = useMemo(
    () => (check.state === 'off' ? gapFixes(rows.map((r, i) => ({code: r.item_code, index: i, onHand: onHandOf(r).onHand, price: catalog[r.item_code]?.unitPrice ?? null})), check.diff) : []),
    [check.state, check.diff, rows, catalog],
  );

  function updateCell(index: number, key: ColKey, raw: string) {
    setRows((prev) => {
      const next = [...prev];
      next[index] = {...next[index], [key]: toIntOrNull(raw)};
      return next;
    });
    // Correcting a flagged row resolves it — only when the value actually changes.
    const original = head?.rows?.[index]?.[key] ?? null;
    if (flagged.includes(index) && toIntOrNull(raw) !== original) resolve(index);
  }

  function resolve(index: number) {
    setResolved((prev) => (prev.has(index) ? prev : new Set(prev).add(index)));
  }

  /** Move the navigator to a flag and bring its row into view (first input focused). */
  function goToFlag(index: number | null) {
    if (index == null) return;
    setActive(index);
    setQuery(''); // a search could be hiding the target row
    requestAnimationFrame(() => {
      const row = reviewRowEl(index);
      row?.scrollIntoView({behavior: 'smooth', block: 'center'});
      row?.querySelector<HTMLInputElement>('input')?.focus({preventScroll: true});
    });
  }

  // Opened from a flag (?item=CODE&row=N; Flags hub, Nov 30): jump to that product's row once,
  // outlined, with the scan pointed at it. The row index wins when it still holds that code
  // (a code can appear twice on a page); else the first row with the code. A row that isn't
  // flagged switches the table to All rows so it's there to scroll to.
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current) return;
    jumped.current = true;
    const code = search.get('item');
    if (!code) return;
    const rowParam = search.get('row');
    const at = rowParam != null && /^\d+$/.test(rowParam) ? Number(rowParam) : -1;
    const index = at >= 0 && rows[at]?.item_code === code ? at : rows.findIndex((r) => r.item_code === code);
    if (index < 0) return;
    if (!flagged.includes(index)) setView('all');
    // No cleanup: the ref already says "done", so a Strict Mode re-run must not cancel the jump.
    window.setTimeout(() => goToFlag(index), 80);
    // Once, on open: later edits never move the reviewer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function commit() {
    setBusy(true);
    setNotice(null);
    await saveFormTotal(); // the written total goes with the page
    const res = await commitReview({
      company,
      uploadId: upload.id,
      storeCode,
      periodStart,
      periodEnd,
      consultant: showBa ? ba.trim() || null : head?.consultant ?? null,
      baTyped: showBa && baEdited.current && ba.trim() !== baStart.trim(),
      rows: rows.map((r) => ({
        item_code: r.item_code,
        stockroom: r.stockroom,
        drawer: r.drawer,
        selling_area: r.selling_area,
        delivery: r.delivery,
        ending_on_hand: r.ending_on_hand,
        // A product written in that isn't in the catalog travels by name (kept for SKU Linking),
        // with any price written beside it; any row can be marked pulled out (owner QA, Nov 30).
        ...(r.item_code ? {} : {printed_name: r.printed_name ?? null, unit_price: r.unit_price ?? null}),
        ...(r.pulled_out ? {pulled_out: true} : {}),
      })),
    });
    setBusy(false);
    if (res.ok) {
      setCommittedNow(true);
      dropDraft();
      guard.allow(); // committed: moving on (or reloading) needn't ask
      const rowsText = `${res.committed} ${res.committed === 1 ? 'row' : 'rows'} into Store ${storeCode.trim()}`;
      if (nav) {
        // One page at a time: remember this header for the next page, then move on to it.
        const done = `${nav.label} committed: ${rowsText}.${res.note ? ` ${res.note}` : ''}`;
        writeCarry(nav.source, {storeCode: storeCode.trim(), periodStart, periodEnd, ba: ba.trim(), done: nav.nextHref && !res.scanFiled ? done : undefined});
        // The scan's last page to review: end on "Scan filed" instead of opening another page.
        if (res.scanFiled) {
          showScanFiled(res.scanFiled);
          setNotice({kind: 'ok', text: `Committed ${res.committed} inventory rows. Every page of this scan is filed.`});
          router.refresh();
          return;
        }
        if (nav.nextHref) {
          setBusy(true); // stays disabled while the next page loads, so it can't commit twice
          // Say it landed and keep saying the next page is coming until it's on screen.
          // Peak-end plan P2: where the scan stands now, and "Halfway there" once, as it's crossed.
          const step = nav.progress ? progressAfterCommit(nav.progress, upload.id) : null;
          startCommitHandoff({
            title: step?.halfway ? `${nav.label} committed. Halfway there` : `${nav.label} committed`,
            detail: `${rowsText[0].toUpperCase()}${rowsText.slice(1)}.${res.note ? ` ${res.note}` : ''}`,
            next: step ? `${step.done} of ${step.total} done · opening the next page` : 'Opening the next page',
            to: uploadIdOf(nav.nextHref),
          });
          router.replace(nav.nextHref);
          return;
        }
      }
      if (res.scanFiled) showScanFiled(res.scanFiled);
      // Reviewing while the scan reads (P3): the read pages are done, more are on the way.
      const stillReading = nav?.progress?.filter((p) => progressState(p) === 'reading').length ?? 0;
      const more = !res.scanFiled && stillReading > 0 ? ` ${stillReading} more ${stillReading === 1 ? 'page is' : 'pages are'} still being read; reload this page to see them as they land.` : '';
      setNotice({kind: 'ok', text: `Committed ${res.committed} inventory rows.${res.note ? ` ${res.note}` : ''}${more}`});
      router.refresh();
    } else {
      setNotice({kind: 'err', text: res.error});
    }
  }

  // Where the prefilled store came from, said plainly, so a wrong guess is easy to spot.
  const suggestionNote = !storeCode.trim()
    ? 'Coop couldn’t read a store on this page. Pick it from the form; the next pages start from it.'
    : carried && !suggestion?.storeCode
      ? `Store ${storeCode} carried over from the page you committed before. Change it if this page is another store’s.`
      : suggestion?.storeCode && storeCode === suggestion.storeCode
        ? suggestion.storeFrom === 'page'
          ? `Coop read Store ${storeCode} on this page. Change it if that’s wrong.`
          : `Suggested from this scan’s batch (Store ${storeCode}). Check it against the page.`
        : 'Committed into this store and period. Pages with the same store and period add up to one Inventory count.';

  // Doubt about the store Coop read (QA Nov 26): said in amber with a one-click fix, while the
  // Store field still holds Coop's prefill. Changing the store yourself clears it.
  const storeCheck: StoreCheck | null = suggestion?.storeCheck ?? null;
  const checkApplies = storeCheck
    ? storeCheck.status === 'missing'
      ? !storeCode.trim()
      : suggestion?.storeFrom === 'page' && storeCode === suggestion.storeCode
    : false;
  const storeNote = checkApplies
    ? storeCheckNote(storeCheck, storeCode, (c) => {
        const n = stores.find((x) => x.code === c)?.name;
        return n ? titleName(n) : null;
      }, suggestion?.storeName)
    : null;

  // Two-column whenever there's a scan beside the content: the workbench when a page was
  // read, or the "set aside" explainer when it wasn't (a blank back or a sales sheet).
  const twoCol = Boolean(scanUrl);

  // A scanned page with nothing to review: a blank back, a sales sheet, or an unread page.
  // Give it a plain explainer instead of the empty review workbench.
  const isCsv = upload.kind === 'pos_csv' || upload.kind === 'pos_xlsx';
  const setAside =
    upload.page_kind === 'sales'
      ? {pill: 'Sales report', title: 'Sales report, set aside', body: upload.reject_reason ?? 'This page is a sales report, not an inventory form. Sales are handled on their own, so it was set aside.', tone: 'var(--muted-foreground)'}
      : upload.page_kind === 'blank'
        ? {pill: 'Blank page', title: 'Blank page, set aside', body: upload.reject_reason ?? 'This looks like a blank page (a back side with no form), so it was set aside.', tone: 'var(--muted-foreground)'}
        : upload.status === 'failed'
          ? {pill: 'Couldn’t read', title: 'Coop couldn’t read this page', body: upload.reject_reason ?? 'Coop couldn’t read this scan reliably. Re-read it, or review it by hand.', tone: 'var(--status-crit)'}
          : {pill: 'Set aside', title: 'Set aside', body: upload.reject_reason ?? 'This page was set aside, so there is nothing to review or commit here.', tone: 'var(--muted-foreground)'};

  const commitBarRef = useRef<HTMLDivElement>(null);
  const commitButton = (
    <Button
      onClick={commit}
      disabled={busy || committedNow || rows.length === 0 || open.length > 0}
      // Done, not unavailable: keep full strength while it says "Committed".
      className={cn(committedNow && 'disabled:opacity-100')}
    >
      {committedNow ? (
        <Check key="done" className="size-4 transition-[opacity,transform] duration-200 ease-out starting:scale-50 starting:opacity-0 motion-reduce:transition-none" strokeWidth={3} />
      ) : busy ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <CheckCircle2 className="size-4" />
      )}
      {committedNow
        ? 'Committed'
        : busy
          ? readiness.ready
            ? 'Approving…'
            : 'Committing…'
          : readiness.ready
            ? nav?.nextHref
              ? 'Approve and go to next page'
              : 'Approve page'
            : nav
              ? nav.nextHref
                ? 'Commit and go to next page'
                : 'Commit this page'
              : 'Confirm & commit'}
    </Button>
  );

  return (
    <div className="mx-auto flex w-full max-w-[140rem] flex-col gap-5 px-4 py-6 xl:px-6">
      {nav ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            {/* Clickable breadcrumb: the scan, then the chosen store/BA (when scoped). The ←
                does a browser-style Back (the arrows replace history, so one step back is the
                board the way it was left); each crumb is a direct link for a fresh tab or a jump
                further up. */}
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => {
                  // Step back only when the previous entry really is the board/uploads (a deep
                  // link in a tab with other history would otherwise leave Coop). Browsers
                  // without the Navigation API keep the old history-length check.
                  const prev = previousEntryUrl();
                  const canStep = 'navigation' in window ? prev?.startsWith('/uploads') : window.history.length > 1;
                  // Edits not committed yet: ask first (the leave guard), then go to the list.
                  if (dirty && !committed && canEdit) return guard.go(returnTarget('scan', nav.backHref, '/uploads/'));
                  markReturn('scan');
                  if (canStep) router.back();
                  // Not one step behind (reloaded, or arrived another way): go to the list as
                  // it was left (its page, filters, scroll), else the fixed parent.
                  else router.push(returnTarget('scan', nav.backHref, '/uploads/'), {scroll: false});
                }}
                aria-label="Back"
                className="shrink-0 transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
              </button>
              {nav.crumbs.map((c, i) => (
                <span key={`${c.href}-${i}`} className="flex min-w-0 items-center gap-1">
                  {i > 0 && <ChevronRight className="size-3 shrink-0 text-muted-foreground/50" aria-hidden />}
                  {/* The nearest crumb is where this review was opened from: it returns to that
                      list as it was left (page, filters, scroll, the page marked), stepping back
                      through history when the list is right behind. Crumbs further up are plain. */}
                  {i === nav.crumbs.length - 1 ? (
                    <ReturnLink
                      listKey="scan"
                      fallback={c.href}
                      detailPrefix="/uploads/"
                      replace
                      className={cn('truncate transition-colors hover:text-foreground', nav.crumbs.length > 1 ? 'max-w-[14rem] font-medium text-foreground/80' : 'max-w-[13rem]')}
                      title={c.label}
                    >
                      {c.label}
                    </ReturnLink>
                  ) : (
                    <Link
                      href={c.href}
                      // A breadcrumb goes UP the hierarchy, so it replaces this page rather than
                      // pushing a new entry. Pushing left this review in history, so the board's
                      // own "‹ Uploads" Back then returned here instead of the uploads list (a loop).
                      replace
                      className={cn(
                        'truncate transition-colors hover:text-foreground',
                        i === nav.crumbs.length - 1 && nav.crumbs.length > 1 ? 'max-w-[14rem] font-medium text-foreground/80' : 'max-w-[13rem]',
                      )}
                      title={c.label}
                    >
                      {c.label}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
            {/* Page stepper, upper right. An arrow shows only when there is a page that way;
                the empty slot keeps the other arrow from jumping under the cursor. Switching
                pages is instant (no slide): it is repeated many times in a session. */}
            <nav aria-label="Pages in this scan" className="flex shrink-0 items-center gap-1.5">
              {nav.prevHref ? (
                <Link href={nav.prevHref} replace aria-label="Previous page" title="Previous page (←)" className={navBtn}>
                  <ChevronLeft className="size-4" />
                </Link>
              ) : (
                <span aria-hidden className="size-8" />
              )}
              {nav.pages && nav.pages.length > 1 ? (
                <PageJumper label={nav.label} currentId={upload.id} pages={nav.pages} />
              ) : (
                <span
                  aria-current="page"
                  className="inline-flex h-8 items-center rounded-full border px-3 text-xs font-semibold tabular-nums"
                  style={{color: toneText('var(--primary)'), background: 'color-mix(in oklab, var(--primary) 14%, transparent)', borderColor: 'color-mix(in oklab, var(--primary) 30%, transparent)'}}
                >
                  {nav.label}
                </span>
              )}
              {nav.nextHref ? (
                <Link href={nav.nextHref} replace aria-label="Next page" title="Next page (→)" className={navBtn}>
                  <ChevronRight className="size-4" />
                </Link>
              ) : (
                <span aria-hidden className="size-8" />
              )}
            </nav>
          </div>
          {nav.progress && nav.progress.length > 1 && <ScanProgressStrip pages={nav.progress} currentId={upload.id} />}
          <h1 className="font-heading text-xl font-semibold tracking-tight">{committed ? 'This page is committed' : extraction ? 'Review this page' : 'This page'}</h1>
          {justDone && (
            <p aria-live="polite" className="inline-flex items-center gap-1.5 text-xs" style={{color: toneText('var(--status-good)')}}>
              <CheckCircle2 className="size-3.5" /> {justDone}
            </p>
          )}
          {restoredAt != null && !committed && (
            <p aria-live="polite" className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#3d6a99] dark:text-[#8eb2d9]">
              <span className="inline-flex items-center gap-1.5">
                <History className="size-3.5" aria-hidden /> Restored your changes from{' '}
                {new Date(restoredAt).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}, not committed yet.
              </span>
              <button type="button" onClick={discardDraft} className="font-medium underline-offset-4 hover:underline">
                Discard them
              </button>
            </p>
          )}
        </div>
      ) : (
      <div className="flex flex-col gap-1">
        {fromFlags ? (
          <NamedReturnLink
            listKey="flags"
            fallback="/flags"
            fallbackLabel="Flags"
            detailPrefix="/uploads/"
            icon={<ArrowLeft className="size-3.5 shrink-0" />}
            className="inline-flex w-fit max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          />
        ) : (
          <Link href="/uploads" className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> Back to uploads
          </Link>
        )}
        <h1 className="font-heading text-xl font-semibold tracking-tight break-all">{upload.filename}</h1>
        {extraction && pageStrip && (
          <nav aria-label="Form pages" className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 text-muted-foreground">
              {pageStrip.scope === 'count' ? 'Pages in this count' : pageStrip.scope === 'batch' ? 'Pages in this batch' : 'Pages uploaded with this one'}
            </span>
            {pageStrip.cells.map((p) => {
              const inner = (
                <>
                  {p.page}
                  {p.status === 'committed' ? (
                    <CheckCircle2 aria-label="committed" className="size-3" style={{color: toneText('var(--status-good)')}} />
                  ) : p.flagged > 0 ? (
                    <span aria-label={`${p.flagged} flagged`} className="size-1.5 rounded-full" style={{background: 'var(--status-crit)'}} />
                  ) : null}
                </>
              );
              const cls = cn(
                'inline-flex h-7 min-w-9 items-center justify-center gap-1 rounded-md border px-2 font-medium tabular-nums transition-colors',
                p.current ? 'border-primary bg-primary/10 text-foreground' : 'border-border',
              );
              if (p.current) return <span key={p.page} className={cls} aria-current="page">{inner}</span>;
              if (!p.uploadId)
                return (
                  <span
                    key={p.page}
                    className={cn(cls, 'border-dashed text-muted-foreground/60')}
                    title={pageStrip.scope === 'batch' ? 'No readable scan of this page in this batch' : 'No scan of this page in this form yet'}
                  >
                    {p.page}
                  </span>
                );
              return (
                <Link key={p.page} href={`/uploads/${p.uploadId}${keepFrom}`} replace className={cn(cls, 'hover:bg-muted')} title={`Open page ${p.page} of this form`}>
                  {inner}
                </Link>
              );
            })}
            <span className="ml-1 text-[11px] text-muted-foreground">red dot = has flags · ✓ committed</span>
            {pageStrip.batchId && (
              <Link href={`/uploads/batch/${pageStrip.batchId}${keepFrom}`} className="ml-1 text-[11px] font-medium text-primary underline-offset-4 hover:underline">
                Review the batch
              </Link>
            )}
          </nav>
        )}
      </div>
      )}

      {committed && reopening && (
        <div
          role="status"
          aria-live="polite"
          className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-1 overflow-hidden rounded-md border px-3 py-2 text-sm transition-[opacity,filter] duration-200 ease-out starting:opacity-0 starting:blur-[2px] motion-reduce:transition-none"
          style={{borderColor: 'color-mix(in oklab, var(--primary) 28%, transparent)', background: 'color-mix(in oklab, var(--primary) 8%, transparent)'}}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent opacity-80 motion-reduce:animate-none" style={{color: 'var(--primary)'}} />
            Reopening for review…
          </span>
          <span className="text-xs text-muted-foreground">Taking its counts out of Inventory and bringing the read back.</span>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden">
            <span className="review-sweep absolute inset-y-0 left-0 w-1/3 rounded-full" style={{background: 'var(--primary)'}} />
          </span>
        </div>
      )}
      {committed && !reopening && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-emerald-500/15 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="size-4" /> This upload is committed.
          </span>
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            {inventoryHref && (
              <Link href={inventoryHref} className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
                View in Inventory <ArrowRight className="size-3.5" />
              </Link>
            )}
            {canEdit && upload.kind === 'inventory_pdf' && extraction && (
              <button
                type="button"
                onClick={() => setReopenOpen(true)}
                className="inline-flex items-center gap-1 rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <Undo2 className="size-3.5" aria-hidden /> Reopen for review
              </button>
            )}
            {upload.kind === 'inventory_pdf' && inventoryHref && <NextDecide store={decideStore} />}
          </span>
        </div>
      )}
      {committed && canEdit && upload.kind === 'inventory_pdf' && extraction && (
        <ReopenPageDialog
          company={company}
          uploadId={upload.id}
          pageLabel={scanPageLabel(upload.filename).index > 0 ? `page ${scanPageLabel(upload.filename).index}` : 'this page'}
          open={reopenOpen}
          onClose={() => setReopenOpen(false)}
          onReopened={() => {
            setReopenOpen(false);
            startReopen(() => router.refresh());
          }}
        />
      )}
      {reopened && (
        <p className="flex items-start gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          <Undo2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{reopenedNote(reopened)}</span>
        </p>
      )}

      <div className={cn('flex flex-col gap-5', twoCol && 'lg:flex-row lg:items-start')}>
        {/* Left: scan preview, pinned under the app header while the rows scroll (desktop);
            sized to the viewport so it's always fully in view. Click to enlarge. */}
        {scanUrl && (
          <div className={cn('lg:shrink-0', extraction ? 'lg:sticky lg:top-[calc(3.5rem+1rem)] lg:w-[40%] 2xl:w-[45%]' : 'lg:w-[17rem]')}>
            <Card>
              <CardHeader className="gap-0">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="inline-flex items-center gap-2 text-sm">
                    <FileText className="size-3.5 text-muted-foreground" /> Scan
                  </CardTitle>
                  <a href={scanUrl} target="_blank" rel="noopener noreferrer">
                    <Button variant="ghost" size="xs">
                      <ExternalLink className="size-3.5" /> Open
                    </Button>
                  </a>
                </div>
              </CardHeader>
              <CardContent>
                {/* The scan beside the numbers: pinch or the buttons to zoom, drag to pan, click to enlarge
                    (centered, fit to the screen). Upside-down pages show upright; Rotate fixes a wrong guess.
                    Phones get the same pane stacked above the rows. */}
                <ScanPageViewer
                  url={scanUrl}
                  rotation={rot.deg}
                  onRotate={rot.toggle}
                  onEnlarge={() => {
                    setLightboxHighlight(undefined);
                    setLightboxOpen(true);
                  }}
                  pointBox={
                    pointTotal && totalBox
                      ? scanPointBox({item_code: 'TOTAL', box: totalBox}, head?.slant, rot.flipped, null, pageLines, pointX)
                      : scanPointBox(pointRow != null ? rows[pointRow] : null, head?.slant, rot.flipped, pointRow != null ? boxEstimates[pointRow] : null, pageLines, pointX)
                  }
                  pointNote={
                    pointTotal && totalBox
                      ? 'Pointing at the paper TOTAL'
                      : pointRow != null
                        ? scanPointNote(rows[pointRow], Boolean(rows[pointRow]?.box || boxEstimates[pointRow]))
                        : null
                  }
                  lines={shownLines}
                  tilt={head?.slant?.angle}
                  className={cn('rounded-md border border-border', extraction ? 'h-[45dvh] lg:h-[calc(100dvh-12rem)]' : 'h-[20rem]')}
                />
              </CardContent>
            </Card>
          </div>
        )}

        {/* Right: the review content (~72% when two-column). */}
        <div className="flex min-w-0 flex-1 flex-col gap-5">

      {/* A sales CSV / POS export: commits straight to sales, nothing to review. */}
      {!extraction && isCsv && (
        <>
          <p className="text-sm text-muted-foreground">
            {upload.kind === 'pos_csv' ? 'Sales CSV' : 'POS Sales Data'} · sales files go straight to Sales, so there is nothing to review. This is the file as it was loaded.
            {upload.reject_reason && <span className="mt-1 block text-destructive">{upload.reject_reason}</span>}
          </p>
          {upload.storage_path ? (
            <SheetViewer uploadId={upload.id} filename={upload.filename} />
          ) : (
            <p className="text-sm text-muted-foreground">The file itself wasn’t stored, so it can’t be shown.</p>
          )}
        </>
      )}

      {/* Peak-end plan P3: a page that didn't read is a pause, not a failure. Calm amber, what
          happened in plain words, that nothing is lost, and the two ways forward. */}
      {!extraction && !isCsv && upload.status === 'failed' && endMoments && (
        <RecoveryCard
          reason={upload.reject_reason}
          canEdit={canEdit}
          rereading={rereading}
          onReread={rereadPage}
          nextHref={nav?.nextHref ?? null}
        />
      )}

      {/* A scanned page that was set aside (blank back, sales sheet) or couldn't be read:
          a plain explainer beside its modest preview, not the empty review workbench. */}
      {!extraction && !isCsv && !(upload.status === 'failed' && endMoments) && (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <span
              className="inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-medium"
              style={{color: toneText(setAside.tone), background: `color-mix(in oklab, ${setAside.tone} 14%, transparent)`}}
            >
              {setAside.pill}
            </span>
            <h2 className="font-heading text-lg font-semibold tracking-tight">{setAside.title}</h2>
            <p className="max-w-prose text-sm text-muted-foreground">{setAside.body}</p>
            <p className="text-xs text-muted-foreground">
              {upload.status === 'failed'
                ? 'It won’t be committed until it reads. '
                : 'It won’t be committed, which is expected. '}
              {nav?.nextHref && 'Use the arrows above, or ← and →, to move to the next page.'}
            </p>
            {upload.status === 'failed' && canEdit && (
              <Button onClick={rereadPage} disabled={rereading} className="mt-1">
                {rereading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                {rereading ? 'Re-reading…' : 'Re-read this page'}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* PDF review workbench */}
      {extraction && (
        <>
          <ConfidenceSticky
            watch={confEnd}
            docConfidence={docConfidence}
            rowConfidences={rows.map((r) => r.confidence)}
            page={extraction.page}
            flagged={flagged.length}
            onReviewFlagged={() => {
              setView('needs');
              goToFlag(open[0] ?? flagged[0] ?? null);
            }}
          />
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <CardTitle>Document</CardTitle>
                {extraction.page ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    Inventory form
                    {formVersion && (
                      <>
                        <span aria-hidden>·</span>
                        <span
                          className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{color: VERSION_COLOR[formVersion], background: `color-mix(in oklab, ${VERSION_COLOR[formVersion]} 14%, transparent)`}}
                          title={suggestion?.versionUnsure ? 'Coop couldn’t confirm the version from the printed layout' : 'Form version'}
                        >
                          {VERSION_LABEL[formVersion]}
                          {suggestion?.versionUnsure && formVersion !== 'unknown' ? '?' : ''}
                        </span>
                      </>
                    )}
                    <span aria-hidden>·</span>
                    page {extraction.page} of 5
                  </span>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <DocumentConfidence
                docConfidence={docConfidence}
                rowConfidences={rows.map((r) => r.confidence)}
                flagged={flagged.length}
                onReviewFlagged={() => {
                  setView('needs');
                  goToFlag(open[0] ?? flagged[0] ?? null);
                }}
              />
              <div ref={confEnd} aria-hidden className="-mt-5 h-0" />

              {/* Store, period and BA (polish Nov 27): a top-aligned grid sized by the card, not the
                  window, so a wrapping hint under one field never pushes the others' labels out of line.
                  One column when narrow; two from ~32rem; Store | Period | BA from ~42rem. Period is one
                  field with the app's range calendar (the browser's date popup can't be styled). */}
              <fieldset className="@container min-w-0">
                <legend className="text-sm font-medium text-foreground">
                  {nav ? 'Store, period and BA for this page' : showBa ? 'Which store, period and BA is this count for?' : 'Which store and period is this count for?'}
                </legend>
                {nav && !committed && !storeNote ? (
                  <p className="mt-1.5 max-w-[68ch] text-[13px] leading-relaxed text-muted-foreground">{suggestionNote}</p>
                ) : !nav && (extraction.page ?? 1) > 1 && !committed ? (
                  <p className="mt-1.5 max-w-[68ch] text-[13px] leading-relaxed text-muted-foreground">
                      Pages 2 to 5 don&apos;t print the store or period. Use the same ones as this store&apos;s page 1 so all pages land in
                      one Inventory count.
                  </p>
                ) : null}
                <div className="mt-5 flex flex-col gap-5">
                  <div className={cn('grid grid-cols-1 gap-x-5 gap-y-5 @lg:grid-cols-2', showBa && '@2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)_minmax(0,1fr)]')}>
                    <div className="flex min-w-0 flex-col gap-2">
                      <span className="text-[13px] font-medium">Store</span>
                      <StoreCodeField
                        value={storeCode}
                        onChange={(v) => {
                          setStoreCode(v);
                          setHeaderTouched(true);
                        }}
                        stores={stores} disabled={committed || !canEdit} fill readName={suggestion?.storeName ?? null} />
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      <span id="review-period" className="text-[13px] font-medium">
                        Period
                      </span>
                      <PeriodField
                        labelId="review-period"
                        start={periodStart || null}
                        end={periodEnd || null}
                        onChange={(s, e) => {
                          setPeriodStart(s);
                          setPeriodEnd(e);
                          setHeaderTouched(true);
                        }}
                        disabled={committed || !canEdit}
                      />
                      {periodReadAs && !committed && periodStart && periodEnd && periodEnd !== periodReadAs.end && (
                        <span className="inline-flex items-start gap-1.5 text-xs leading-relaxed" style={{color: toneText('var(--status-warn)')}}>
                          <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                          <span>
                            Written as {shortDay(periodReadAs.start)} to {shortDay(periodReadAs.end)}, which ends before it starts; using {shortDay(periodStart)} to{' '}
                            {Number(periodEnd.slice(8))} (a form covers the 1st to the 15th, or the 16th to the month&apos;s end).
                          </span>
                        </span>
                      )}
                      {endDayRead != null && !committed && periodEnd && Number(periodEnd.slice(8)) !== endDayRead && (
                        <span className="inline-flex items-start gap-1.5 text-xs leading-relaxed" style={{color: toneText('var(--status-warn)')}}>
                          <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                          <span>
                            Written as {new Date(`${periodEnd}T00:00:00`).toLocaleString('en-US', {month: 'short'})} {endDayRead}; using the{' '}
                            {Number(periodEnd.slice(8))}th, the month&apos;s last day.
                          </span>
                        </span>
                      )}
                      {yearRead != null && !committed && periodStart && periodStart.slice(0, 4) !== String(yearRead) && (
                        <span className="inline-flex items-start gap-1.5 text-xs leading-relaxed" style={{color: toneText('var(--status-warn)')}}>
                          <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                          <span>
                            Year read as {yearRead}; using {periodStart.slice(0, 4)} like the rest of this scan.
                          </span>
                        </span>
                      )}
                    </div>
                    {showBa && (
                      // A div, not a <label>: a label hands focus back to the trigger on click,
                      // which pulled it out of the picker's search box.
                      <div className="flex min-w-0 flex-col gap-2">
                        <span className="text-[13px] font-medium">BA on the form</span>
                        {/* The roster as a combobox like the Store picker (Nov 29), not the browser's
                            datalist (an unstyled popup that only listed names matching what was
                            already typed). This store's BA first; a new name can still be typed. */}
                        <SearchableSelect
                          ariaLabel="BA on the form"
                          value={ba}
                          onChange={(v) => {
                            baEdited.current = true;
                            setBa(v.slice(0, 80));
                            setHeaderTouched(true);
                          }}
                          allowCustom
                          disabled={committed || !canEdit}
                          placeholder={storeBa ?? 'Full name'}
                          searchPlaceholder="Search or type a name…"
                          options={baOptions}
                          suggest={suggestBa}
                          className="h-10"
                        />
                        {baDefault?.note && ba === baDefault.name && !committed && (
                          <span className="inline-flex items-start gap-1.5 text-xs leading-relaxed text-[#3d6a99] dark:text-[#8eb2d9]">
                            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                            <span>{baDefault.note}</span>
                          </span>
                        )}
                      </div>
                    )}

                  </div>
                  {nav && !committed && storeNote && (
                    <div
                      role="status"
                      className="flex flex-col items-start gap-3 rounded-lg bg-[var(--amber-bg)] px-4 py-3 text-[13px] leading-relaxed text-[var(--bhr-warn)] @lg:flex-row @lg:items-center @lg:justify-between @lg:gap-x-5"
                    >
                      <span className="min-w-0 @lg:flex-1">{storeNote.text}</span>
                      {storeNote.action && canEdit && (
                        <button
                          type="button"
                          onClick={() => setStoreCode(storeNote.action!.code)}
                          className="shrink-0 rounded-md border border-[color-mix(in_oklab,var(--bhr-warn)_35%,transparent)] bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-transform duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                        >
                          {storeNote.action.label}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </fieldset>

              {/* Totals check, compact (Nov 29, second pass): one strip so the rows table shows on first
                  open. Coop's value is plain text (read-only); the paper TOTAL is an input that looks like
                  one (border, pencil, prompt), so it reads as editable at a glance. One colored status;
                  the gap panel only when the totals differ. */}
              <section aria-labelledby="totals-check-title" className="@container flex flex-col gap-2 border-t border-border pt-4">
                <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center">
                  <div className="flex min-w-0 items-baseline gap-x-3 gap-y-0.5 @max-xl:flex-wrap @xl:flex-1">
                    <h3 id="totals-check-title" className="text-[13px] font-medium">
                      Totals check
                    </h3>
                    <span
                      className="cursor-default text-xs text-muted-foreground"
                      onPointerEnter={() => setPointTotal(true)}
                      onPointerLeave={() => setPointTotal(false)}
                    >
                      Coop counted{' '}
                      <span className="font-mono text-sm font-medium text-foreground tabular-nums" title={`Each count × its price${totals.unpriced ? `; ${totals.unpriced} counted ${totals.unpriced === 1 ? 'item has' : 'items have'} no price` : ''}`}>
                        {peso(totals.total)}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <label htmlFor="form-total" className="sr-only">
                      Paper TOTAL, from the bottom of the form
                    </label>
                    <div
                      onPointerEnter={() => setPointTotal(true)}
                      onPointerLeave={() => setPointTotal(false)}
                      onFocus={() => setPointTotal(true)}
                      onBlur={() => setPointTotal(false)}
                      className={cn(
                        'group flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border bg-background px-3 transition-[border-color,box-shadow] duration-150 @xl:w-60',
                        'hover:border-foreground/30 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40',
                        !formTotal && canEdit ? 'border-dashed border-foreground/30' : 'border-border',
                        !canEdit && 'opacity-60',
                      )}
                    >
                      <PencilLine className="size-3.5 shrink-0 text-muted-foreground transition-colors group-focus-within:text-foreground" aria-hidden />
                      <span className="shrink-0 font-mono text-sm text-muted-foreground" aria-hidden>
                        ₱
                      </span>
                      <input
                        id="form-total"
                        inputMode="decimal"
                        value={formTotal}
                        onChange={(e) => {
                          setFormTotal(e.target.value);
                          if (totalState.kind !== 'idle') setTotalState({kind: 'idle'});
                        }}
                        onBlur={() => void saveFormTotal()}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        disabled={!canEdit}
                        aria-describedby="form-total-state"
                        placeholder="Type the paper TOTAL"
                        className="w-full min-w-0 bg-transparent font-mono text-sm font-medium tabular-nums outline-none placeholder:font-sans placeholder:font-normal placeholder:text-muted-foreground"
                      />
                      <span id="form-total-state" className="shrink-0 text-[11px]" aria-live="polite">
                        {totalState.kind === 'saving' ? (
                          <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="Saving" />
                        ) : totalState.kind === 'saved' ? (
                          <span className="inline-flex items-center gap-1 transition-opacity duration-200 starting:opacity-0" style={{color: toneText('var(--status-good)')}}>
                            <Check className="size-3.5" aria-hidden /> Saved
                          </span>
                        ) : totalState.kind === 'error' ? (
                          <span className="text-destructive" title={totalState.text}>
                            Not saved
                          </span>
                        ) : totalSaved == null && readTotal != null && parseWrittenTotal(formTotal) === readTotal ? (
                          // Coop's own reading of the TOTAL box (Dec 16): change it if it's wrong.
                          <span className="whitespace-nowrap text-muted-foreground">Read by Coop</span>
                        ) : null}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors duration-200',
                        check.state === 'none' && 'bg-muted text-muted-foreground',
                      )}
                      style={
                        check.state === 'match'
                          ? {color: toneText('var(--status-good)'), background: 'color-mix(in oklab, var(--status-good) 14%, transparent)'}
                          : check.state === 'off'
                            ? {color: toneText('var(--status-crit)'), background: 'color-mix(in oklab, var(--status-crit) 12%, transparent)'}
                            : undefined
                      }
                    >
                      {check.state === 'match' ? (
                        <>
                          <Check className="size-3.5" aria-hidden /> Matches
                        </>
                      ) : check.state === 'off' ? (
                        <>
                          <EqualNot className="size-3.5" aria-hidden /> {peso(Math.abs(check.diff))} {check.diff > 0 ? 'more' : 'less'}
                        </>
                      ) : (
                        'Not checked'
                      )}
                    </span>
                  </div>
                </div>
                {totalState.kind === 'error' && <p className="text-xs text-destructive">{totalState.text}</p>}
                {check.state === 'off' && (
                  <div
                    className="flex flex-col gap-2 rounded-lg border px-3.5 py-2.5 text-[13px] transition-[opacity,transform] duration-200 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:transition-none"
                    style={{borderColor: 'color-mix(in oklab, var(--status-crit) 28%, transparent)', background: 'color-mix(in oklab, var(--status-crit) 6%, transparent)'}}
                  >
                    <p className="font-medium">
                      Coop counted {peso(Math.abs(check.diff))} {check.diff > 0 ? 'more' : 'less'} than the BA&apos;s total.
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {check.diff > 0 ? 'Usually a count was read too high' : 'Usually a count was read too low or missed'}, or the addition on the paper is off.{' '}
                      {gapHelp.length ? 'Any of these changes would close the gap exactly. Check them against the scan:' : 'Check the flagged rows and any row with a big value against the scan.'}
                    </p>
                    {gapHelp.length > 0 && (
                      <ul className="flex flex-wrap gap-2">
                        {gapHelp.map((fix) => (
                          <li key={fix.map((c) => `${c.code}${c.delta}`).join('|')}>
                            <button
                              type="button"
                              onClick={() => {
                                setView('all');
                                goToFlag(fix[0].index);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none transition-[border-color,transform] duration-150 ease-out hover:border-foreground/25 active:scale-[0.97] focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transition-none"
                            >
                              {fix.map((c, k) => (
                                <span key={c.code} className="inline-flex items-center gap-1">
                                  {k > 0 && <span className="text-muted-foreground">and</span>}
                                  <span className="font-mono font-medium">{c.code}</span>
                                  {c.others?.length ? (
                                    <span className="text-muted-foreground">
                                      (or <span className="font-mono">{c.others.slice(0, 2).join(', ')}</span>
                                      {c.others.length > 2 ? ` +${c.others.length - 2}` : ''})
                                    </span>
                                  ) : null}
                                  <span className="text-muted-foreground">
                                    {c.delta < 0 ? (c.delta === -1 ? 'one fewer' : `${-c.delta} fewer`) : c.delta === 1 ? 'one more' : `${c.delta} more`} · {peso(c.price)}
                                  </span>
                                </span>
                              ))}
                              <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {committed && (
                      <p className="text-xs text-muted-foreground">
                        This page is flagged in Flags until the totals match. To fix a count, reopen the page for review.
                      </p>
                    )}
                  </div>
                )}
              </section>
            </CardContent>
          </Card>

          {suggestion?.versionUnsure && !committed && (upload.form_version === 'v1' || upload.form_version === 'v2' || upload.form_version === 'unknown') && (
            <p role="status" className="rounded-lg bg-[var(--amber-bg)] px-3.5 py-2.5 text-[13px] text-[var(--bhr-warn)]">
              {upload.form_version === 'unknown'
                ? 'Coop couldn’t tell whether this page is V1 or V2.'
                : `Coop read this page as ${upload.form_version.toUpperCase()}, but couldn’t confirm it from the printed layout.`}{' '}
              Check the counts sit under the right columns: on V2 the Delivery column stands on its own before the numbered columns; on V1 Delivery is column 4.
            </p>
          )}
          <ReviewFlagsProvider company={company} initial={marks} canFlag={canEdit && upload.kind === 'inventory_pdf'}>
          <ReviewRows
            uploadId={upload.id}
            addable={upload.kind === 'inventory_pdf' ? addable : undefined}
            page={extraction?.page ?? null}
            onAddRow={(row, at) => setRows((rs) => (at == null ? [...rs, row] : [...rs.slice(0, at), row, ...rs.slice(at)]))}
            onRemoveRow={(i) => setRows((rs) => (rs[i]?.added ? rs.filter((_, k) => k !== i) : rs))}
            onPulledOut={committed ? undefined : (i, on) => setRows((rs) => rs.map((r, k) => (k === i ? {...r, pulled_out: on} : r)))}
            rows={rows}
            onPoint={
              scanUrl
                ? (i: number) => {
                    // A product row always takes over from the paper-TOTAL pointer (owner QA, Nov 30:
                    // it could stay on the TOTAL line while a product was pointed at).
                    setPointTotal(false);
                    setPointRow(i);
                  }
                : undefined
            }
            pointed={pointRow}
            query={query}
            onQuery={setQuery}
            version={upload.form_version}
            productNames={productNames}
            rowNames={rowNames}
            catalog={catalog}
            flagged={flagged}
            cleared={cleared}
            rowNotes={rowNotes}
            bands={bands}
            onBandPrice={pickBandPrice}
            onBandPrices={pickBandPrices}
            resolved={resolved}
            active={active}
            view={view}
            editable={!committed && canEdit}
            onView={setView}
            onCell={updateCell}
            onResolve={(i) => {
              resolve(i);
              // Keep the reviewer's place: the next open flag below, not the first on the page.
              goToFlag(nextOpenFlag(flagged, resolved, i));
            }}
            onStep={(dir) => {
              setView('needs');
              // Walk the open flags first; once all are resolved, walk them all.
              goToFlag(stepFlag(open.length ? open : flagged, active, dir));
            }}
          />
          </ReviewFlagsProvider>

          {/* Commit bar. While it's below the fold on a long review, a copy floats at the bottom
              (FloatingCommitBar) and slides away once this one is in view (QA Nov 29). */}
          {!committed && canEdit && (
            <FloatingCommitBar target={commitBarRef}>
              <span className="px-1 text-xs tabular-nums" style={open.length ? {color: toneText('var(--status-warn)')} : {color: toneText('var(--status-good)')}}>
                {open.length ? `${open.length} flagged ${open.length === 1 ? 'row' : 'rows'} to resolve` : readiness.ready ? 'Ready: every check passed' : flagged.length ? 'All flags resolved' : 'No flags left'}
              </span>
              {open.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => goToFlag(open[0])}>
                  <ArrowDown className="size-3.5" aria-hidden /> Next flag
                </Button>
              )}
              {commitButton}
            </FloatingCommitBar>
          )}
          {!committed && canEdit && <ReadyStrip readiness={readiness} onShow={showCheck} />}
          {!committed && canEdit && (
            <div ref={commitBarRef} className="flex flex-wrap items-center gap-3">
              {commitButton}
              {open.length > 0 && !notice && (
                <button type="button" onClick={() => goToFlag(open[0])} className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                  Resolve {open.length} flagged {open.length === 1 ? 'row' : 'rows'} to commit
                </button>
              )}
              {notice && (
                <span className={cn('text-xs', notice.kind === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}>
                  {notice.text}
                </span>
              )}
            </div>
          )}
          {committed && notice && (
            <span className="text-xs text-emerald-700 dark:text-emerald-400">{notice.text}</span>
          )}
        </>
      )}
        </div>
      </div>

      {guard.dialog}
      {chainToast.stack}

      {/* Enlarged scan — full-screen lightbox. Escape / click backdrop / × to close. */}
      {scanUrl && lightboxOpen && createPortal(
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/70 p-4 transition-opacity duration-150 ease-out starting:opacity-0 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Scanned file"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setLightboxOpen(false);
          }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            {lightboxHighlight ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-background/90 px-2.5 py-1 text-xs font-medium">
                <Crosshair className="size-3.5" style={{color: 'var(--primary)'}} /> {lightboxHighlight.label}
                {lightboxHighlight.approximate && <span className="text-muted-foreground">· approximate</span>}
              </span>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <a href={scanUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="secondary" size="sm">
                  <ExternalLink className="size-3.5" /> Open in new tab
                </Button>
              </a>
              <Button variant="secondary" size="sm" autoFocus onClick={() => setLightboxOpen(false)}>
                <X className="size-4" /> Close
              </Button>
            </div>
          </div>
          {/* The page rendered to a canvas with the approximate row band drawn in the page's own
              coordinate space (same viewer the batch review uses), so the band stays locked on. */}
          <div className="min-h-0 w-full flex-1">
            <ScanPageViewer url={scanUrl} highlight={lightboxHighlight} tilt={head?.slant?.angle} lines={shownLines} rotation={rot.deg} onRotate={rot.toggle} fit="page" className="h-full" />
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setLightboxOpen(false)}
            className="absolute inset-0 -z-10 cursor-default"
          />
        </div>,
        document.body,
      )}
    </div>
  );
}

/** A page that didn't read (peak-end plan P3): calm, honest, two ways forward. Out of credits is
 *  said for what it is: re-reading works again once the account is topped up. */
function RecoveryCard({reason, canEdit, rereading, onReread, nextHref}: {reason: string | null; canEdit: boolean; rereading: boolean; onReread: () => void; nextHref: string | null}) {
  const paused = /out of credits|reading is paused/i.test(reason ?? '');
  const tone = 'var(--status-warn)';
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 py-6 sm:flex-row sm:items-start">
        <svg viewBox="0 0 64 72" aria-hidden className="h-auto w-14 shrink-0">
          <rect x={6} y={4} width={44} height={58} rx={6} fill="var(--card)" stroke="color-mix(in oklab, var(--foreground) 20%, transparent)" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={13} y={16 + i * 9} width={i % 2 ? 18 : 28} height={4} rx={2} fill="color-mix(in oklab, var(--foreground) 10%, transparent)" />
          ))}
          <circle cx={46} cy={56} r={13} fill={`color-mix(in oklab, ${tone} 16%, var(--card))`} stroke={tone} strokeWidth={1.5} />
          <path d="M40.5 56a5.5 5.5 0 0 1 9.6-3.6M51.5 56a5.5 5.5 0 0 1-9.6 3.6" fill="none" stroke={tone} strokeWidth={1.8} strokeLinecap="round" />
          <path d="M50.6 49.6v3.2h-3.2M41.4 62.4v-3.2h3.2" fill="none" stroke={tone} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="flex min-w-0 flex-col items-start gap-2">
          <span className="inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-medium" style={{color: toneText(tone), background: `color-mix(in oklab, ${tone} 14%, transparent)`}}>
            {paused ? 'Reading paused' : 'Not read yet'}
          </span>
          <h2 className="font-heading text-lg font-semibold tracking-tight">{paused ? 'Coop can’t read pages right now' : 'Coop couldn’t read this page yet'}</h2>
          <p className="max-w-prose text-sm text-pretty text-muted-foreground">
            {paused
              ? 'The AI account is out of credits, so reading stopped. Ask an admin to top it up; then re-read this page here.'
              : reason ?? 'The scan may be faint, cut off or at an angle. A second read often works.'}
          </p>
          <p className="text-xs text-muted-foreground">Nothing is lost: the scan is saved, and nothing from this page was committed.</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {canEdit && (
              <Button onClick={onReread} disabled={rereading}>
                {rereading ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <RefreshCw className="size-4" />}
                {rereading ? 'Reading it again…' : 'Read it again'}
              </Button>
            )}
            {nextHref && (
              <Link href={nextHref} replace className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-sm font-medium transition-[background-color,transform] duration-150 ease-out hover:bg-muted active:scale-[0.97] motion-reduce:active:scale-100">
                Skip to the next page <ChevronRight className="size-4" />
              </Link>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
