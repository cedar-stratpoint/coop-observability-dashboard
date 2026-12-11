import {getDataContext} from '@/src/active-context';
import {getUpload, signedUploadUrl} from '@/src/goldline-data';
import {csvPreview, readSheetPreview, sheetPage, type SheetPreview} from '@/src/goldline-sheet-preview';

// A stored spreadsheet upload (Watsons POS Sales Data .xlsx, or a POS .csv), one page at a time, for
// the upload page's viewer (owner QA, Dec 1: opening one downloaded the file instead of showing it).
// ?sheet= ?q= ?offset= ?limit= pick the sheet, a search and the page; only those rows go back, so a
// 70k-row sheet never makes a big response. Company-scoped like the file route: getUpload and
// signedUploadUrl check the upload belongs to the active company. A stored file never changes, so
// the parsed file is kept briefly per server instance and the browser may keep each page an hour.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const parsed = new Map<string, Promise<SheetPreview>>();
const KEEP = 4;

function load(key: string, read: () => Promise<SheetPreview>): Promise<SheetPreview> {
  let p = parsed.get(key);
  if (!p) {
    p = read();
    parsed.set(key, p);
    p.catch(() => parsed.delete(key));
    while (parsed.size > KEEP) parsed.delete(parsed.keys().next().value as string);
  }
  return p;
}

export async function GET(req: Request, {params}: {params: Promise<{id: string}>}): Promise<Response> {
  const {id} = await params;
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) return Response.json({error: 'Not authorized.'}, {status: 403});
  const companyId = ctx.companyId;
  const upload = await getUpload(companyId, id);
  if (!upload || (upload.kind !== 'pos_xlsx' && upload.kind !== 'pos_csv')) return Response.json({error: 'Not a spreadsheet upload.'}, {status: 404});
  const preview = await load(`${companyId}:${id}`, async () => {
    const url = await signedUploadUrl(companyId, id, 60);
    if (!url) return {sheets: [], error: 'The file isn’t stored.'};
    const res = await fetch(url);
    if (!res.ok) throw new Error(`fetch ${res.status}`);
    const bytes = await res.arrayBuffer();
    return upload.kind === 'pos_csv' ? csvPreview(new TextDecoder().decode(bytes), upload.filename) : readSheetPreview(bytes);
  }).catch(() => null);
  if (!preview) return Response.json({error: 'Couldn’t fetch the file. Please try again.'}, {status: 502});
  if (preview.error) return Response.json({error: preview.error}, {status: 422});
  const u = new URL(req.url);
  const num = (k: string, d: number) => {
    const v = Number(u.searchParams.get(k));
    return Number.isFinite(v) && u.searchParams.has(k) ? Math.floor(v) : d;
  };
  const page = sheetPage(preview, {sheet: num('sheet', 0), q: (u.searchParams.get('q') ?? '').slice(0, 100), offset: num('offset', 0), limit: num('limit', 100)});
  return Response.json(page, {headers: {'Cache-Control': 'private, max-age=3600'}});
}
