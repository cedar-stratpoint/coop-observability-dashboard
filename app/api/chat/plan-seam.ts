// The server seam for the chat's get_plan_pnl tool (BHR-14, plan knowledge/tasks/2026-12-07-bhr-14-implementation-plan.md). It lives outside src/chat
// on purpose: src/chat may not import the data layer (test/chat-architecture.test.ts). It calls the very loaders /health-report calls (getPlan, then
// getPlanReport), with the same service-role reads, so the chat quotes what a signed-in viewer sees there; no new database role or view.
import {getPlan, getPlanReport} from '@/src/plan-data';
import {currentMonthKey} from '@/src/plan-compute';
import type {PlanPnlSource} from '@/src/plan-pnl';

export async function loadPlanPnl(now: Date): Promise<PlanPnlSource> {
  const live = await getPlan();
  const nowKey = currentMonthKey(now);
  const r = await getPlanReport(live, nowKey);
  // The page's notices, as words the model repeats: what could not be read is "waiting", never 0.
  const notes = [
    ...(r.plan.notice ? [r.plan.notice] : []),
    ...(r.typed === null ? ['The typed cost lines could not be read: every line that needs them is waiting.'] : []),
    ...(!r.closesOk ? ['The closed months, or the plan versions they closed under, could not be read: a closed month may show the newest targets instead of its own.'] : []),
  ];
  return {plan: r.plan, nowKey, gmv: r.gmv, lines: r.typed?.lines ?? {}, closes: r.closes ?? {}, notes};
}
