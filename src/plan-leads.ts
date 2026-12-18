/** Leads per plan month for the Business Health Report (BHR-16). Pure; kept out of plan-compute so the plan grid's bundle skips the contacts code. */
import {loggableKeys} from './customer-contacts';
import {samePerson, type Person} from './person-identity';
import {currentMonthKey} from './plan-compute';

/** A lead record for the leads chart: who (their contact keys) and when they first gave them. */
export type LeadRecord = {person: Person; at: string | null};
/** People per plan month. booth / pawsport: the All view, each person once under the source where we first met them. boothOwn /
 * pawsportOwn: each source on its own (Booth or PawSport toggle), everyone in it once. PawSport null = could not be read (unknown, never 0). */
export type LeadSplit = {booth: number[]; pawsport: number[] | null; boothOwn: number[]; pawsportOwn: number[] | null};

type Rec = LeadRecord & {src: 'booth' | 'pawsport'; t: number};
/** Each person's earliest record (RET-17 samePerson); candidates share a key, so samePerson runs on a handful of records, not the whole list. */
function firstOfEach(recs: readonly Rec[]): Rec[] {
  const byKey = new Map<string, Person[]>();
  const out: Rec[] = [];
  for (const r of [...recs].sort((a, b) => a.t - b.t)) {
    const k = loggableKeys(r.person);
    const keys = [k.email && `e:${k.email}`, k.instagram && `i:${k.instagram}`, k.mobile && `m:${k.mobile}`].filter((x): x is string => !!x);
    const seen = keys.some((key) => (byKey.get(key) ?? []).some((p) => samePerson(r.person, p, [])));
    for (const key of keys) byKey.set(key, [...(byKey.get(key) ?? []), r.person]); // kept even when seen, so a chain A~B~C stays one person
    if (!seen) out.push(r);
  }
  return out;
}

/**
 * Lead count per plan month (BHR-16, owner 2026-12-17): booth sign-ups (spin_wheel_leads) and PawSport holders (Shopify), each PERSON
 * counted once, in the Manila month of their earliest record. All: under that record's source (a booth lead who later got a PawSport
 * stays booth). Booth / PawSport: that source alone. Same person = RET-17 samePerson (email, Instagram handle, or mobile when the emails
 * do not differ), so a repeat spinner at two events counts once. A record with no readable time is left out. Null when there is none.
 */
export function leadSplitByMonth(months: readonly string[], booth: readonly LeadRecord[], pawsport: readonly LeadRecord[] | null): LeadSplit | null {
  const tag = (rs: readonly LeadRecord[], src: Rec['src']): Rec[] => rs.map((r) => ({...r, src, t: r.at ? Date.parse(r.at) : NaN})).filter((r) => Number.isFinite(r.t));
  const b = tag(booth, 'booth'), p = tag(pawsport ?? [], 'pawsport');
  if (!b.length && !p.length) return null;
  const row = (recs: readonly Rec[], src: Rec['src']) => {
    const n = new Map<string, number>();
    for (const r of recs) if (r.src === src) { const m = currentMonthKey(new Date(r.t)); n.set(m, (n.get(m) ?? 0) + 1); }
    return months.map((m) => n.get(m.slice(0, 7)) ?? 0);
  };
  const all = firstOfEach([...b, ...p]);
  return {booth: row(all, 'booth'), pawsport: pawsport ? row(all, 'pawsport') : null, boothOwn: row(firstOfEach(b), 'booth'), pawsportOwn: pawsport ? row(firstOfEach(p), 'pawsport') : null};
}

/** What the Lead count chart draws for one view (BHR-17): months not yet started are 0 in the parts and null in the series; total = Σ series. */
export function leadsShown(leads: LeadSplit, view: 'all' | 'booth' | 'pawsport', past: readonly boolean[]): {booth: number[] | null; pawsport: number[] | null; series: (number | null)[]; total: number} {
  const zero = (vals: readonly number[] | null) => (vals ? vals.map((v, k) => (past[k] ? v : 0)) : null);
  const booth = zero(view === 'pawsport' ? null : view === 'booth' ? leads.boothOwn : leads.booth);
  const pawsport = zero(view === 'booth' ? null : view === 'pawsport' ? leads.pawsportOwn : leads.pawsport);
  const series = past.map((p, k) => (p ? (booth?.[k] ?? 0) + (pawsport?.[k] ?? 0) : null));
  return {booth, pawsport, series, total: series.reduce<number>((t, v) => t + (v ?? 0), 0)};
}
