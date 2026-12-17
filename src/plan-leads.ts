/** Leads per plan month for the Business Health Report (BHR-16). Pure; kept out of plan-compute so the plan grid's bundle skips the contacts code. */
import {loggableKeys} from './customer-contacts';
import {samePerson, type Person} from './person-identity';
import {currentMonthKey} from './plan-compute';

/** A lead record for the leads chart: who (their contact keys) and when they first gave them. */
export type LeadRecord = {person: Person; at: string | null};
/** People captured per plan month, split by where we first met them. pawsport null = PawSport could not be read (unknown, never 0). */
export type LeadSplit = {booth: number[]; pawsport: number[] | null};

/**
 * CRM leads per plan month (BHR-16, owner 2026-12-17): booth sign-ups (spin_wheel_leads) and PawSport holders (Shopify), each PERSON
 * counted once, in the Manila month of their earliest record and under that record's source (a booth lead who later got a PawSport
 * stays a booth lead). Same person = RET-17 samePerson (email, Instagram handle, or mobile when the emails do not differ), so a
 * repeat spinner at two events counts once too. A record with no readable time is left out. Null when there is no record at all.
 */
export function leadSplitByMonth(months: readonly string[], booth: readonly LeadRecord[], pawsport: readonly LeadRecord[] | null): LeadSplit | null {
  const all = [...booth.map((r) => ({...r, src: 'booth' as const})), ...(pawsport ?? []).map((r) => ({...r, src: 'pawsport' as const}))]
    .map((r) => ({...r, t: r.at ? Date.parse(r.at) : NaN})).filter((r) => Number.isFinite(r.t)).sort((a, b) => a.t - b.t);
  if (!all.length) return null;
  // Candidates share a key, so samePerson runs on a handful of records, not the whole list.
  const byKey = new Map<string, Person[]>();
  const n = {booth: new Map<string, number>(), pawsport: new Map<string, number>()};
  for (const r of all) {
    const k = loggableKeys(r.person);
    const keys = [k.email && `e:${k.email}`, k.instagram && `i:${k.instagram}`, k.mobile && `m:${k.mobile}`].filter((x): x is string => !!x);
    const seen = keys.some((key) => (byKey.get(key) ?? []).some((p) => samePerson(r.person, p, [])));
    for (const key of keys) byKey.set(key, [...(byKey.get(key) ?? []), r.person]); // kept even when seen, so a chain A~B~C stays one person
    if (seen) continue;
    const m = currentMonthKey(new Date(r.t));
    n[r.src].set(m, (n[r.src].get(m) ?? 0) + 1);
  }
  const row = (src: 'booth' | 'pawsport') => months.map((m) => n[src].get(m.slice(0, 7)) ?? 0);
  return {booth: row('booth'), pawsport: pawsport ? row('pawsport') : null};
}
