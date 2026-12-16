// One-time catch-up for the Watsons SKU matcher (Dec 16). The matcher only runs on a Watsons sales upload or when a
// suggestion is turned down, so products that reached the catalog in between (the Sept scan's 23, Nov 10) were never
// matched: Justin found the Tattoo Effect Eyeliner Pen (39003347) in the POS file but Coop showed no link.
// This links the high pairs the app's own matcher finds (planRelink, same rules as relinkWatsons) and, unlike an
// automatic relink, records each link in sku_decision_log ("Coop match") so it shows in SKU linking's activity with
// Undo. Then it refreshes the suggestions with relinkWatsons and re-runs the checks.
//
//   npx tsx --require <shim>/shim.cjs --env-file=.env.local scripts/nichido/relink-catch-up.ts            # plan only
//   ... same ... --apply                                                                                  # make the links
//
// Targets the Nichido project in NICHIDO_URL; production also needs --prod (and the owner's OK).
// Idempotent: a SKU or an item that is already linked is skipped.

import {COOP_ENVS, dbRefOf} from '../../src/coop-env';
import {nichidoDb} from '../../src/nichido-client';
import {loadRelinkInputs, planRelink, relinkWatsons} from '../../src/goldline-watsons-data';
import {recordDecision} from '../../src/goldline-sku-undo';
import {runChecks} from '../../src/goldline-checks-data';

const COMPANY = 'goldline';
const BY = 'Coop match';
const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);

async function main() {
  const ref = dbRefOf(process.env.NICHIDO_URL);
  const env = COOP_ENVS.find((e) => e.nichidoRef === ref);
  console.log(`Nichido project: ${ref} (${env?.key ?? 'unknown'})`);
  if (env?.key === 'production' && !flag('--prod')) throw new Error('NICHIDO_URL is the PRODUCTION Nichido project; pass --prod to confirm.');

  const inp = await loadRelinkInputs(COMPANY, {freshSales: true});
  const {links} = planRelink(inp);
  const name = new Map(inp.skus.map((s) => [s.sku_code, s.name]));
  console.log(`${links.length} high pairs to link:`);
  for (const l of links) console.log(`  ${l.skuCode} ${name.get(l.skuCode)} → ${l.itemCode} (${l.score})`);
  if (!flag('--apply')) {
    console.log('\nPlan only. Pass --apply to make the links.');
    return;
  }

  const db = nichidoDb();
  let done = 0;
  for (const l of links) {
    const id = await recordDecision(COMPANY, {target: 'sku', key: l.skuCode, action: 'linked', summary: l.itemCode, by: BY}, async () => {
      const res = await db
        .from('products')
        .update({sku_code: l.skuCode, sku_linked_by: 'match', sku_linked_at: new Date().toISOString()})
        .eq('company_id', COMPANY)
        .eq('item_code', l.itemCode)
        .is('sku_code', null);
      if (res.error) throw new Error(`link ${l.skuCode} → ${l.itemCode} failed: ${res.error.message}`);
    });
    if (id != null) done++;
    console.log(`  ${id != null ? 'linked' : 'skipped'} ${l.skuCode} → ${l.itemCode}${id != null ? ` (log ${id})` : ''}`);
  }
  const after = await relinkWatsons(COMPANY, {freshSales: true});
  console.log(`\nLinked ${done}. Relink after: ${after.linked.length} more links, ${after.suggested} suggestions.`);
  await runChecks(COMPANY);
  console.log('Checks re-run.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
