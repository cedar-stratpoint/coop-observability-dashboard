import {getPlan, getPlanLog, getPlanReport, getPlanTargetChanges, getPlanVersions} from '@/src/plan-data';
import {planEditor} from '@/src/plan-auth';
import {currentMonthKey} from '@/src/plan-compute';
import {leadSplitByMonth} from '@/src/plan-leads';
import {getPawsportHolders} from '@/src/pawsport-data';
import {leadPerson} from '@/src/spin-leads-types';
import {getSpinLeads} from '@/src/spin-leads';
import {phDay} from '@/src/custom-range';
import {HealthReportView} from '@/components/analyst/health-report-view';

export const dynamic = 'force-dynamic';
export const metadata = {title: 'Business Health Report · Coop'};

export default async function HealthReportPage() {
  const livePlan = await getPlan();
  const nowKey = currentMonthKey(new Date());
  // Today's Manila month picks the cards and the mobile window. GMV actuals are computed per request from Coop's readers (BHR-02); a source that
  // fails or has no data for a month leaves that cell empty ("waiting"). Cost lines, stock bought, funding and one-time payments are the workbook's input rows, typed by admins (BHR-03) and read here fresh; cash, margins, coverage, customers and CAC are derived from them.
  // getPlanReport is the one read of what the page shows (BHR-14: Ask Coop's get_plan_pnl reads it too): Website orders are cached until an admin presses
  // Refresh (BHR-09; webSyncedAt is when the CRM Worker was read, null when it failed), and a closed month is judged against the plan version it closed under (BHR-05).
  const [{plan, gmv, webSyncedAt, webNet, mpSplit, typed, closes, closesOk}, editor, versions, log, targetChanges, spinLeads, pawsport] = await Promise.all([getPlanReport(livePlan, nowKey), planEditor(), getPlanVersions(), getPlanLog(livePlan.months), getPlanTargetChanges(), getSpinLeads(), getPawsportHolders()]);
  // CRM leads per month, booth and PawSport, one count per person (BHR-16): only the counts reach the browser, never a contact detail.
  // An unread or cut-off PawSport list is unknown (null), never "no PawSport".
  const holders = pawsport.status === 'ok' && !pawsport.incomplete ? pawsport.holders.map((h) => ({person: {email: h.email, instagram: null, mobile: h.phone}, at: h.issuedAt})) : null;
  const leads = leadSplitByMonth(plan.months, spinLeads.map((l) => ({person: leadPerson(l), at: l.collectedAt})), holders);
  // No inputs unless the saved lines could be read: nobody types blind over numbers the page failed to load.
  return <HealthReportView plan={plan} nowKey={nowKey} gmv={gmv} webNet={webNet} mpSplit={mpSplit} closes={closes ?? {}} leads={leads} today={phDay(Date.now())}
    lines={typed?.lines ?? {}}
    canEdit={editor !== null && typed !== null && closesOk}
    versions={versions} log={log} targetChanges={targetChanges}
    syncedAt={webSyncedAt} canSync={editor !== null}
    linesNotice={typed === null || !closesOk ? 'The typed cost lines or the closed months could not be read, so they are hidden and cannot be edited right now.' : null} />;
}
