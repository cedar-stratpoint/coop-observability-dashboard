import {pageItemNames} from '@/src/goldline-legacy-extract';
import {rowNames} from '@/src/row-names';
import {printedPageItems, withPrintedHeadings} from '@/src/goldline-printed-page';
import {committedRowsFor} from '@/src/goldline-reopen-data';
import {restoreCommitted} from '@/src/goldline-reopen';
import {notFound, redirect} from 'next/navigation';
import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {scanPeriodYear, catalogForCodes, formPageStrip, getBatch, getExtraction, getPageSuggestion, getUpload, listScanFiles, listStores} from '@/src/goldline-data';
import {getCurrentBas, getStoreBas} from '@/src/goldline-ba-data';
import {normName, shownBa} from '@/src/goldline-ba';
import {uploadSource} from '@/src/goldline-upload-groups';
import {fileListParams, fileNeighbours, fileReviewQuery, parseFileFilter, filePages} from '@/src/scan-file-nav';
import {scanPageLabel} from '@/src/upload-batch';
import type {FormVersion} from '@/src/goldline-extract';
import {duplicateMatchFor, scanScopeIds} from '@/src/goldline-triage-data';
import {committedSnapshotFor, previousCounts} from '@/src/goldline-inventory-data';
import {historyCheckEnabled, historyNotes, latestBefore} from '@/src/goldline-history-check';
import {UploadReview} from '@/components/analyst/upload-review';
import {marksForUploads} from '@/src/goldline-review-marks-data';
import {addableProducts} from '@/src/goldline-add-row-data';
import {DuplicateBanner} from '@/components/analyst/duplicate-banner';
import {snapPeriodYear, firstIsoDate, isoPeriod} from '@/src/period-date';
import {endMomentsEnabled} from '@/src/goldline-scan-filed';

export const dynamic = 'force-dynamic';

// Per-file review page. A scanned inventory PDF opens the review workbench (the
// staged Claude Vision extraction, editable before commit); a sales CSV has no
// extraction, so it shows a status summary. Scoped to the active company — a
// mismatched id (or another tenant's) resolves to notFound().
//
// Opened from a scan's Per file list (`?from=file`), it is the one-page-at-a-time review:
// no batch redirect, store/period/BA prefilled from what Coop read on THIS page, a commit
// for this page alone, and ‹ › arrows through the same filtered list the reviewer came from.
const VERSIONS: FormVersion[] = ['legacy', 'v1', 'v2', 'unknown'];

export default async function Page(props: {params: Promise<{id: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const {id} = await props.params;
  const sp = await props.searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
  const fromFile = one('from') === 'file';
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">Sign in to a company you belong to to review uploads.</p>
      </div>
    );
  }
  // Speed (Nov 30): this page was a chain of ~10 round trips one after another (p95 1.4s on
  // prod). The upload and its read are fetched together, and everything that only needs the
  // upload row starts at once below and is awaited at the end, so the slowest call sets the
  // pace instead of the sum of them all.
  const [upload, pageReadAny] = await Promise.all([getUpload(ctx.companyId, id), getExtraction(ctx.companyId, id)]);
  if (!upload) notFound();
  // A page of a single store's FORM batch is reviewed WITH its batch: one place for the
  // store, period, every page and the commit, whichever way you got here (a file in the
  // batch, the Files list, a page link). A server-ingested SCAN batch is different, it spans
  // many pages across many stores, so it is never "one store's form": its pages are reviewed
  // one at a time here and sorted from the triage board, never funnelled into batch-review.
  // Committed, failed and single-file uploads keep this page too.
  // The Per file list opts out as well: there a page is reviewed and committed on its own.
  if (!fromFile && upload.kind === 'inventory_pdf' && upload.status === 'needs_review' && upload.batch_id) {
    const batch = await getBatch(ctx.companyId, upload.batch_id);
    if (batch?.status === 'open' && batch.kind !== 'scan') redirect(`/uploads/batch/${batch.id}?page=${upload.id}${one('from') === 'flags' ? '&from=flags' : ''}${one('item') ? `&item=${encodeURIComponent(one('item') as string)}` : ''}${one('row') ? `&row=${encodeURIComponent(one('row') as string)}` : ''}`);
  }
  const pageRead = upload.kind === 'inventory_pdf' ? pageReadAny : null;
  // Needs only the upload row: started now, awaited just before render.
  const reviewable = upload.kind === 'inventory_pdf' && upload.status === 'needs_review';
  const duplicateP = reviewable ? duplicateMatchFor(ctx.companyId, upload.id) : Promise.resolve(null);
  // Review flags (NICH-42). A database without the table yet (p6_review_marks.sql) just shows none.
  const marksP = upload.kind === 'inventory_pdf'
    ? marksForUploads(ctx.companyId, [upload.id]).catch((e) => (console.error('review marks', e), []))
    : Promise.resolve([]);
  // Add product row (NICH-42): only while the page can still be edited and committed.
  const addableP = reviewable && canEditData(ctx.role)
    ? addableProducts(ctx.companyId, upload.form_version).catch((e) => (console.error('addable products', e), []))
    : Promise.resolve([]);
  const snapP = upload.status === 'committed' ? committedSnapshotFor(ctx.companyId, upload.id) : Promise.resolve(null);
  // A committed page shows what was committed, every field (QA Nov 29): the counts as saved in
  // Inventory over the read's rows, and its store, period and BA, not what the reader saw. Same
  // restore as Reopen for review; nothing is written.
  const committedRows = pageRead?.data && upload.status === 'committed' ? await committedRowsFor(ctx.companyId, upload.id).catch(() => []) : [];
  const extraction =
    pageRead?.data && committedRows.length
      ? {...pageRead, data: {...restoreCommitted(pageRead.data, committedRows, {version: upload.form_version, pageNo: pageRead.page, at: '', by: null}).page, reopened: null}}
      : pageRead;
  // Same-origin proxy (streams the private file) so the browser can embed it in an
  // <iframe> under the app CSP; null when there's no stored file.
  // A sales spreadsheet isn't a scan: the page shows it in the sheet viewer, full width, instead of a
  // scan pane that made the browser download the file (owner QA, Dec 1).
  const scanUrl = upload.storage_path && upload.kind === 'inventory_pdf' ? `/api/goldline/uploads/${upload.id}/file` : null;
  // Product names come from the detected page's manifest (item_code → printed product),
  // so the reviewer sees names next to the codes.
  const productNames: Record<string, string> = {};
  // A Legacy page names its rows from the Legacy form's own list (it has rows the shared list lacks).
  Object.assign(productNames, pageItemNames(upload.form_version, extraction?.page));
  // Once committed, link straight to the store + period this scan fed in Inventory.
  const snap = await snapP;
  const inventoryHref = snap
    ? `/stock?store=${encodeURIComponent(snap.store_code)}&period=${snap.period_start}_${snap.period_end}`
    : null;
  // Catalog line + price for this page's items (form grid, totals check) and the
  // latest scan of each form page (page strip). Only for a scan with an extraction.
  const codes = extraction?.data?.rows?.map((r) => r.item_code) ?? [];
  const pageDataP = extraction
    ? Promise.all([catalogForCodes(ctx.companyId, codes), fromFile ? Promise.resolve(null) : formPageStrip(ctx.companyId, upload.id), listStores(ctx.companyId)])
    : Promise.resolve([{}, null, []] as [Awaited<ReturnType<typeof catalogForCodes>>, null, Awaited<ReturnType<typeof listStores>>]);
  // The one-page view's inputs (below) start now too, alongside the catalog and stores.
  const navDataP = fromFile
    ? Promise.all([
        listScanFiles(ctx.companyId, uploadSource(upload.filename)),
        getPageSuggestion(ctx.companyId, upload.id),
        upload.batch_id ? getBatch(ctx.companyId, upload.batch_id) : Promise.resolve(null),
        extraction ? getCurrentBas(ctx.companyId) : Promise.resolve(undefined),
        extraction ? scanPeriodYear(ctx.companyId, upload).catch(() => null) : Promise.resolve(null),
      ])
    : null;
  const [catalogRaw, pageStrip, stores] = await pageDataP;
  // Headings and prices as printed on this version's form, so the grid matches the paper.
  const catalog = withPrintedHeadings(catalogRaw, printedPageItems(upload.form_version, extraction?.page));

  // The one-page view: where this page sits in the scan's Per file list (same filter, same
  // order, so the arrows step through what the reviewer was looking at), and Coop's
  // suggestion for its store, period and BA: this page's own read first, then the batch.
  let nav = null;
  let suggestion = null;
  let bas: {byStore: Record<string, string>; names: string[]; roster?: string[]} | undefined;
  // The BA as read (after the form's vote), for the BA field's default below.
  let readBa: {written: string | null; formRead?: string | null} | null = null;
  if (fromFile) {
    const source = uploadSource(upload.filename);
    const version = VERSIONS.find((v) => v === one('version')) ?? null;
    const filter = parseFileFilter({type: one('type'), status: one('status'), fv: one('fv')});
    // Opened from a chosen store or BA (the triage board): the arrows, Back and breadcrumb all
    // stay inside that store/BA, not the whole scan. BA wins when both are present (the BA view
    // drills into the store view narrowed by BA). No scope = the plain Per file list.
    const baParam = one('ba');
    const storeParam = one('store');
    const scope = baParam ? ({kind: 'ba', name: baParam} as const) : storeParam ? ({kind: 'store', code: storeParam} as const) : null;
    const query = fileReviewQuery(filter, version, scope);
    const [all, read, batch, baReg, scanYear] = await navDataP!;
    const allFiles = all.filter((u) => uploadSource(u.filename) === source && (!version || (u.form_version ?? 'unknown') === version));
    // Narrow the ‹ › stepper to just this store's / BA's pages, grouped the same way the board is.
    const scopedIds = scope ? await scanScopeIds(ctx.companyId, source, scope, scope.kind === 'ba' ? baReg?.names ?? [] : []) : null;
    const files = scopedIds ? allFiles.filter((u) => scopedIds.has(u.id)) : allFiles;
    const {prev, next} = fileNeighbours(files, filter, upload.id);
    const enc = encodeURIComponent;
    const scanBase = `/uploads/scan/${enc(source)}`;
    // Keep the scan detail scoped to THIS upload drop (its batch) across Back and the breadcrumb,
    // so returning from a page review lands on this batch's scan — not every re-upload of the same
    // filename merged back together (PR #639's `?batch=` scope). upload.batch_id is the drop here.
    const batchQ = upload.batch_id ? `batch=${enc(upload.batch_id)}` : '';
    const scanWith = (qs: string) => {
      const parts = [batchQ, qs].filter(Boolean);
      return parts.length ? `${scanBase}?${parts.join('&')}` : scanBase;
    };
    const scanHref = scanWith('');
    const back = fileListParams(filter, version);
    // Back / the breadcrumb's scope link return to the board the way the reviewer left it: the
    // store (or BA) filtered view, or the Per file list with its filters when there's no scope.
    const scopeLabel = scope ? (scope.kind === 'ba' ? scope.name : stores.find((s) => s.code === scope.code)?.name ?? `Store ${scope.code}`) : null;
    const scopeHref = scope
      ? scanWith(scope.kind === 'ba' ? `view=store&ba=${enc(scope.name)}` : `view=store&store=${enc(scope.code)}`)
      : null;
    const backHref = scopeHref ?? scanWith(back.toString());
    nav = {
      source,
      label: scanPageLabel(upload.filename).title,
      prevHref: prev ? `/uploads/${prev.id}?${query}` : null,
      nextHref: next ? `/uploads/${next.id}?${query}` : null,
      // The picker behind "Page n of N": the same pages the arrows walk.
      pages: filePages(files, filter).map((p) => ({...p, href: `/uploads/${p.id}?${query}`})),
      // Peak-end plan P2: every page of this scan (or store/BA scope), whatever the list filter,
      // for the progress strip and the halfway note. Only with the end-moments flag.
      progress: endMomentsEnabled(ctx.companyId) ? filePages(files, parseFileFilter({})).map(({id, n, status, kind}) => ({id, n, status, kind, href: `/uploads/${id}?${query}`})) : undefined,
      backHref,
      // The clickable trail: the scan, then the chosen store/BA (when scoped).
      crumbs: [{label: source, href: scope ? scanHref : backHref}, ...(scope ? [{label: scopeLabel!, href: scopeHref!}] : [])],
    };
    const head = extraction?.data;
    const v = (x: string | null | undefined) => (x && x.trim() ? x.trim() : null); // '' is "not read"
    const pageStore = v(read.storeCode) ?? v(head?.store_code);
    // The page sort's date (YYYY-MM-DD, year-checked) first; else the reader's written date
    // converted ("10/16/2026"), since a non-ISO value blanks the date box.
    // A misread year (a handwritten 2026 read as 2024) moves to the year most of this scan reads,
    // as the board already does; the review says so beside Period (QA Nov 27).
    const pagePeriod = snapPeriodYear(isoPeriod([read.periodStart, head?.period_start], [read.periodEnd, head?.period_end]), scanYear);
    const {start: pageStart, end: pageEnd} = pagePeriod;
    // The batch's store is only a fair guess for a page of the same count: in a shuffled
    // pile the batch carries one form's store, and a page dated another period is another
    // form. Better an honest blank (filled from the last committed page) than a wrong store.
    const samePeriod = !pageStart || (pageStart === batch?.period_start && (!pageEnd || pageEnd === batch?.period_end));
    const batchStore = samePeriod ? v(batch?.store_code) : null;
    suggestion = {
      storeCode: pageStore ?? batchStore,
      storeFrom: pageStore ? ('page' as const) : batchStore ? ('batch' as const) : null,
      // Doubt about the store read on this page (not a known store, corrected, or the written name
      // disagrees), so the review says so next to Store instead of a plain "Coop read Store N".
      storeCheck: read.storeCheck,
      storeName: read.storeName,
      versionUnsure: read.versionUnsure,
      periodStart: pageStart ?? firstIsoDate(batch?.period_start),
      periodEnd: pageEnd ?? firstIsoDate(batch?.period_end),
      periodYearRead: pageStart || pageEnd ? pagePeriod.yearRead : null,
      periodEndDayRead: pageEnd ? (pagePeriod.endDayRead ?? null) : null,
      periodReadAs: pagePeriod.readAs ?? null,
      consultant: v(read.consultant) ?? v(head?.consultant),
      // The form's agreed BA replaced this page's own read: what the page read, for the note.
      ...(read.consultantRead !== undefined ? {consultantRead: read.consultantRead} : {}),
    };
    bas = baReg;
    readBa = {written: suggestion.consultant, ...(read.consultantRead !== undefined ? {formRead: read.consultantRead} : {})};
  }
  // Opened on its own (not from the scan's page list, e.g. a direct or "earlier copy" link):
  // still fill the period boxes from the page sort's date, else the reader's converted text.
  let periodDefault: {start: string | null; end: string | null; yearRead?: number | null; endDayRead?: number; readAs?: {start: string; end: string}} | null = null;
  if (!suggestion && extraction) {
    const [read, scanYear, baReg] = await Promise.all([
      getPageSuggestion(ctx.companyId, upload.id),
      scanPeriodYear(ctx.companyId, upload).catch(() => null),
      getCurrentBas(ctx.companyId),
    ]);
    periodDefault = snapPeriodYear(isoPeriod([read.periodStart, extraction.data?.period_start], [read.periodEnd, extraction.data?.period_end]), scanYear);
    // Every page gets the BA field, not only the scan's Per file view (owner QA, Dec 1: a page
    // opened from Flags had no way to correct a misread BA, and committed the read as is).
    bas = baReg;
    const v = (x: string | null | undefined) => (x && x.trim() ? x.trim() : null);
    readBa = {written: v(read.consultant) ?? v(extraction.data?.consultant), ...(read.consultantRead !== undefined ? {formRead: read.consultantRead} : {})};
  }
  // The BA field's default on a page still in review: a recorded spelling of what the page reads,
  // else the store's BA for the period from the BA list, else the read (shownBa). The note under
  // the field says when it isn't the page's own read. The Flags list shows the same name.
  let baDefault: {name: string | null; note: string | null} | null = null;
  if (readBa && extraction && upload.status === 'needs_review') {
    const store = suggestion?.storeCode ?? (extraction.data?.store_code?.trim() || null);
    const periodEnd = suggestion?.periodEnd ?? periodDefault?.end ?? null;
    const storeBas = store ? ((await getStoreBas(ctx.companyId, [store]).catch(() => new Map())).get(store) ?? []) : [];
    const shown = shownBa({written: readBa.written, storeBas, known: bas?.roster ?? bas?.names, periodEnd});
    const onPage = readBa.formRead !== undefined ? readBa.formRead : readBa.written;
    const same = (a: string | null | undefined, b: string | null | undefined) => normName(a ?? '') === normName(b ?? '');
    const note =
      shown.from === 'store'
        ? onPage
          ? `This page reads “${onPage}”; using this store’s BA for the period from the BA list.`
          : 'No BA name on this page; using this store’s BA for the period from the BA list.'
        : !same(shown.name, readBa.written) && readBa.written
          ? `This page reads “${onPage ?? readBa.written}”; using the BA list’s spelling.`
          : readBa.formRead !== undefined
            ? readBa.formRead
              ? `This page reads “${readBa.formRead}”; the rest of the form agrees on this name.`
              : 'No BA name on this page; the rest of the form agrees on this name.'
            : null;
    baDefault = {name: shown.name, note};
  }
  // History check (flags only): rows the same store's last committed count can't explain.
  let rowNotes: Record<number, string> = {};
  if (extraction && upload.status === 'needs_review' && historyCheckEnabled(ctx.companyId)) {
    const head = extraction.data;
    const store = suggestion?.storeCode ?? (head?.store_code?.trim() || null);
    const start = suggestion?.periodStart ?? periodDefault?.start ?? null;
    const prev = await previousCounts(ctx.companyId, store, start, codes);
    if (start && prev.length) rowNotes = historyNotes(head?.rows ?? [], latestBefore(prev, start), upload.form_version);
  }
  // Phase 2: a re-upload / duplicate of the same form page, with a count diff. Only
  // meaningful while this page is still under review (not after it's committed itself).
  // Started next to the upload read above; collected here.
  const [duplicate, marks, addable] = await Promise.all([duplicateP, marksP, addableP]);
  return (
    <div className="flex flex-col gap-4">
      {duplicate && (
        <div className="mx-auto w-full max-w-[140rem] px-4 pt-6 xl:px-6">
          <DuplicateBanner match={duplicate} />
        </div>
      )}
      <UploadReview
      // Remount on commit or reopen, so the rows and header start from the page's new state.
      key={`${upload.id}:${upload.status}`}
      company={ctx.companyId}
      canEdit={canEditData(ctx.role)}
      upload={upload}
      marks={marks}
      addable={addable}
      extraction={extraction}
      scanUrl={scanUrl}
      productNames={productNames}
      rowNames={rowNames(extraction?.data?.rows ?? [], upload.form_version, extraction?.page)}
      inventoryHref={inventoryHref}
      decideStore={snap?.store_code ?? null}
      committedHead={snap}
      catalog={catalog}
      pageStrip={pageStrip}
      stores={stores}
      nav={nav}
      suggestion={suggestion}
      periodDefault={periodDefault}
      rowNotes={rowNotes}
      endMoments={endMomentsEnabled(ctx.companyId)}
      bas={bas}
      baDefault={baDefault}
    />
    </div>
  );
}
