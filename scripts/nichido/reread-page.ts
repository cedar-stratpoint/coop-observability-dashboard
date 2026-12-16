// Re-read ONE stored page through the same pipeline as the review page's "Read again" (runInventoryRead), from the
// command line, for checking a reader change on Staging (Dec 16: the page TOTAL). Refuses production.
//
//   npx tsx --require <shim>/shim.cjs --env-file=.env.local scripts/nichido/reread-page.ts <upload id>

import {COOP_ENVS, dbRefOf} from '../../src/coop-env';
import {downloadUpload, getBatch} from '../../src/goldline-data';
import {runInventoryRead} from '../../src/goldline-read-pipeline';

const COMPANY = 'goldline';

async function main() {
  const id = process.argv[2];
  if (!id) throw new Error('Give the upload id to re-read.');
  const env = COOP_ENVS.find((e) => e.nichidoRef === dbRefOf(process.env.NICHIDO_URL));
  if (env?.key !== 'staging') throw new Error(`Staging only (NICHIDO_URL is ${env?.key ?? 'unknown'}).`);
  const stored = await downloadUpload(COMPANY, id);
  if (!stored) throw new Error('No stored file for that page.');
  const batchStore = stored.batchId ? (await getBatch(COMPANY, stored.batchId))?.store_code ?? null : null;
  const result = await runInventoryRead({companyId: COMPANY, uploadId: id, bytes: stored.bytes, filename: stored.filename, fileSize: stored.fileSize, storeScope: null, batchStore});
  console.log(JSON.stringify({http: result.http, status: (result.body as {status?: string}).status, rows: (result.body as {rows?: number}).rows, flagged: (result.body as {flagged?: number}).flagged}));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
