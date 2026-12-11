/**
 * Which spin-the-wheel leads in Shopify are not in spin_wheel_leads yet, as
 * rows ready to insert. Feeds the "Update" button on /customers/leads, which
 * replaces the CSV export + scripts/import-spin-leads.mjs round trip.
 *
 * A lead is new when its CONTACT (email, or Instagram handle) is not in the
 * table. Contact alone is enough: the storefront refuses a second spin from
 * the same email or handle. The table's own key, (contact, collected_at),
 * could not be used here: rows imported from CSV carry minute-rounded times,
 * Shopify carries seconds, so every existing lead would look new.
 *
 * Pure, so it can be tested without a network.
 */

/** One lead as the CRM worker's GET /api/spin-leads returns it. */
export interface RemoteSpinLead {
  contact: string; // email, or "@handle"
  name: string | null; // full name; the booth form asks for it since 2026-10
  phone: string | null;
  pet: string | null;
  picky: string | null; // older leads only; the question was removed 2026-10
  prize: string | null; // storefront prize id
  campaign: string | null;
  subscribedAt: string | null;
  consentAt: string | null;
}

/** A public.spin_wheel_leads insert. */
export interface SpinLeadInsert {
  email: string | null;
  instagram: string | null;
  name: string | null;
  pet: string | null;
  picky: string | null;
  mobile: string | null;
  prize: string;
  campaign: string | null;
  collected_at: string;
  consent_at: string | null;
}

/**
 * Storefront prize id → the label the table already uses (the CSV export wrote
 * labels). Ids are the storefront's (app/components/SpinWin.jsx, plus its
 * retired ones in app/routes/admin.spin-wheel.jsx).
 * ponytail: a copy of the storefront's list; a brand-new prize shows its raw id
 * until it is added here.
 */
export const PRIZE_LABEL: Record<string, string> = {
  peso300: '₱300 Off',
  'poop-bag': 'Poop Bag',
  bandana: 'Zoomy! Bandana',
  'toy-collar': 'Zoomy! Toy or Collar',
  'free-item': 'Free Zoomy! Item',
  voucher30: '30% Off',
  voucher35: '35% Off',
  'free-ship': 'Free Shipping',
};

/**
 * RET-13B: the prizes that are vouchers (by label, the table stores labels). The item prizes (Poop Bag, bandana,
 * toy or collar, free item) are not. A brand-new storefront prize is not a voucher until it is added here.
 */
export const VOUCHER_PRIZES: readonly string[] = ['₱300 Off', '30% Off', '35% Off', 'Free Shipping'];
export const isVoucherPrize = (label: string | null | undefined): boolean => VOUCHER_PRIZES.includes((label ?? '').trim());

/** "@KylRvr" → {instagram: "kylrvr"}; "A@x.com" → {email: "A@x.com"}; junk → null. Same rules as the CSV import. */
export function splitContact(contact: string): {email: string | null; instagram: string | null} | null {
  const c = contact.trim();
  if (c.startsWith('@')) return c.length > 1 ? {email: null, instagram: c.slice(1).toLowerCase()} : null;
  if (c.includes('@')) return {email: c, instagram: null};
  return null;
}

/**
 * @param remote every lead Shopify holds
 * @param existing the contacts already in the table
 */
export function newSpinLeadRows(
  remote: RemoteSpinLead[],
  existing: {email: string | null; instagram: string | null; /** Set on a lead added by hand (RET-19). */ addedBy?: string | null}[],
): SpinLeadInsert[] {
  const known = new Set<string>();
  for (const e of existing) {
    // A hand-added lead is not a booth spin: the real spin of the same person must still come in.
    if (e.addedBy) continue;
    if (e.email) known.add(`e:${e.email.toLowerCase()}`);
    if (e.instagram) known.add(`i:${e.instagram.toLowerCase()}`);
  }
  const rows: SpinLeadInsert[] = [];
  for (const r of remote) {
    const who = splitContact(r.contact);
    // The spin itself is the consent; signup time is kept from a contact's
    // FIRST signup, so for a returning subscriber it predates the event.
    const collectedAt = r.consentAt ?? r.subscribedAt;
    if (!who || !collectedAt) continue;
    const key = who.email ? `e:${who.email.toLowerCase()}` : `i:${who.instagram}`;
    if (known.has(key)) continue;
    known.add(key); // a contact listed twice in Shopify is still one lead
    rows.push({
      ...who,
      name: r.name,
      pet: r.pet,
      picky: r.picky,
      mobile: r.phone,
      prize: (r.prize && PRIZE_LABEL[r.prize]) || r.prize || 'Unknown',
      campaign: r.campaign,
      collected_at: collectedAt,
      consent_at: r.consentAt,
    });
  }
  return rows;
}

/** An empty name on a stored lead that Shopify now has a name for. */
export interface NameFill {
  column: 'email' | 'instagram';
  value: string; // the contact exactly as stored, to match the row on
  name: string;
}

/**
 * Names for leads already in the table without one: the ones imported before
 * Coop stored names. Only an empty name is ever filled; a stored name and every
 * other column are left as they are.
 *
 * @param remote every lead Shopify holds
 * @param existing the contacts already in the table, with their stored name
 */
export function nameFills(
  remote: RemoteSpinLead[],
  existing: {email: string | null; instagram: string | null; name: string | null}[],
): NameFill[] {
  const names = new Map<string, string>();
  for (const r of remote) {
    const who = splitContact(r.contact);
    const name = r.name?.trim();
    if (!who || !name) continue;
    names.set(who.email ? `e:${who.email.toLowerCase()}` : `i:${who.instagram}`, name);
  }
  const fills: NameFill[] = [];
  for (const e of existing) {
    if (e.name) continue;
    const name = e.email ? names.get(`e:${e.email.toLowerCase()}`) : e.instagram ? names.get(`i:${e.instagram.toLowerCase()}`) : undefined;
    if (!name) continue;
    fills.push(e.email ? {column: 'email', value: e.email, name} : {column: 'instagram', value: e.instagram as string, name});
  }
  return fills;
}
