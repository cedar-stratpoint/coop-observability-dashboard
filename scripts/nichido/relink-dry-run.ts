// What the Watsons SKU matcher would do now, without writing anything (Dec 16). Prints, with and without the
// one-letter typo rule: the pairs it would link (high) and every suggestion that differs from what's saved.
// Run before shipping a scoring change: no existing link moves (links are never changed), and only the intended
// suggestions may differ.
//
//   npx tsx --require <shim>/shim.cjs --env-file=.env.local scripts/nichido/relink-dry-run.ts [--json]
//
// The shim maps 'server-only' to an empty module, next/cache to pass-throughs and React's cache to the identity
// (as for apply-scan-sku-links.ts). Targets the Nichido project in NICHIDO_URL.

import {loadRelinkInputs, planRelink} from '../../src/goldline-watsons-data';

const COMPANY = 'goldline';

async function main() {
  const t0 = Date.now();
  const inp = await loadRelinkInputs(COMPANY);
  const t1 = Date.now();
  const before = planRelink(inp, {typo: false});
  const t2 = Date.now();
  const after = planRelink(inp);
  const t3 = Date.now();
  const saved = new Map(inp.skus.map((s) => [s.sku_code, s.suggested_item_code]));
  const name = new Map(inp.skus.map((s) => [s.sku_code, s.name]));
  const item = new Map(inp.catalog.map((c) => [c.item_code, `${c.product_line ?? ''} · ${c.variant ?? ''}`]));
  const linkKey = (m: {skuCode: string; itemCode: string}) => `${m.skuCode}|${m.itemCode}`;

  const fmt = (m: {skuCode: string; itemCode: string; score: number; tier: string}) =>
    `${m.skuCode} ${name.get(m.skuCode)} → ${m.itemCode} (${item.get(m.itemCode)}) ${m.tier} ${m.score}`;
  const report = (label: string, plan: ReturnType<typeof planRelink>) => {
    const changed = [...inp.skus]
      .filter((s) => (plan.suggestions.get(s.sku_code)?.itemCode ?? null) !== (s.suggested_item_code ?? null) && !plan.links.some((l) => l.skuCode === s.sku_code))
      .map((s) => `${s.sku_code} ${s.name}: saved ${saved.get(s.sku_code) ?? 'none'} → ${plan.suggestions.get(s.sku_code)?.itemCode ?? 'none'}`);
    console.log(`\n== ${label}: ${plan.links.length} links, ${plan.suggestions.size} suggestions, ${changed.length} suggestions differ from saved`);
    for (const l of plan.links) console.log('  LINK', fmt(l));
    for (const c of changed) console.log('  SUGG', c);
  };
  console.log(`linked already: ${inp.taken.length} · SKUs: ${inp.skus.length} · catalog: ${inp.catalog.length} · with sales: ${inp.stats.filter((s) => s.units > 0).length}`);
  console.log(`load ${t1 - t0}ms · plan without typo ${t2 - t1}ms · plan with typo ${t3 - t2}ms`);
  report('Today (no typo rule)', before);
  report('With the typo rule', after);
  const onlyAfter = after.links.filter((l) => !before.links.some((b) => linkKey(b) === linkKey(l)));
  const onlyBefore = before.links.filter((l) => !after.links.some((b) => linkKey(b) === linkKey(l)));
  console.log(`\n== Typo rule changes links: +${onlyAfter.length} −${onlyBefore.length}`);
  for (const l of onlyAfter) console.log('  +', fmt(l));
  for (const l of onlyBefore) console.log('  −', fmt(l));
  const sugDiff = [...new Set([...before.suggestions.keys(), ...after.suggestions.keys()])].filter((k) => before.suggestions.get(k)?.itemCode !== after.suggestions.get(k)?.itemCode);
  console.log(`== Typo rule changes suggestions: ${sugDiff.length}`);
  for (const k of sugDiff) console.log(`  ${k} ${name.get(k)}: ${before.suggestions.get(k)?.itemCode ?? 'none'} → ${after.suggestions.get(k)?.itemCode ?? 'none'}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
