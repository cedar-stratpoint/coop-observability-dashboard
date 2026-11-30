import 'server-only';
import {unstable_cache} from 'next/cache';
import {nichidoDb} from './nichido-client';
import {GOLDLINE_BUCKET, getUpload} from './goldline-data';
import {TRACE_VERSION, traceRuledLines, type RuleMap} from './goldline-ruled-lines';

// The printed lines of a scanned page, for the review's pointer (owner QA, Nov 30: arced scans).
// Traced on demand from the stored scan, the first time a page is opened, then cached: the file
// never changes, so this costs no AI and fixes pages read before it existed. The page is turned
// upright first (the stored file keeps the scanner's orientation; row boxes are measured upright).

/** Width the page is traced at: rules stay 2 to 3 px thick, and a page traces in well under a second. */
const TRACE_WIDTH = 1400;

async function trace(path: string, upsideDown: boolean): Promise<RuleMap | null> {
  const {data, error} = await nichidoDb().storage.from(GOLDLINE_BUCKET).download(path);
  if (error || !data) throw new Error(`scan read failed: ${error?.message ?? 'no data'}`);
  const {pdf} = await import('pdf-to-img');
  const {createCanvas, loadImage} = await import('@napi-rs/canvas');
  const doc = await pdf(Buffer.from(await data.arrayBuffer()), {scale: 2.5});
  let png: Buffer | null = null;
  for await (const p of doc) {
    png = p;
    break;
  }
  if (!png) return null;
  const img = await loadImage(png);
  if (!(img.width > 0 && img.height > 0)) return null;
  const w = TRACE_WIDTH, h = Math.round((img.height * TRACE_WIDTH) / img.width);
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
  if (upsideDown) gray.reverse(); // 180 degrees: the last pixel becomes the first
  return traceRuledLines(gray, w, h);
}

/** The page's traced lines, or null (no stored scan, no ruled table, or the render failed). */
export async function pageLines(companyId: string, uploadId: string): Promise<RuleMap | null> {
  const upload = await getUpload(companyId, uploadId); // company-scoped ownership check
  if (!upload?.storage_path) return null;
  const path = upload.storage_path;
  const upsideDown = upload.orientation === 180;
  try {
    return await unstable_cache(() => trace(path, upsideDown), [`gl-page-lines-v${TRACE_VERSION}`, companyId, uploadId, path, String(upsideDown)], {revalidate: 60 * 60 * 24 * 30})();
  } catch (e) {
    console.warn('page lines unavailable', uploadId, (e as Error).message);
    return null;
  }
}
