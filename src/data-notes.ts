// The Sales page's coverage notes grouped by the channel each one is about, for the "Data notes" modal (owner 2026-12-10: the full-width
// amber "Coverage notes (11)" bar became one small button + a modal). A note belongs to the first channel it names; the rest are general. Pure.
export type NoteGroup = {group: string; items: string[]};

const GROUPS = ['Shopee', 'Lazada', 'Website', 'Offline'] as const;

export function groupNotes(notes: readonly string[]): NoteGroup[] {
  const by = new Map<string, string[]>();
  for (const n of notes) {
    const hit = GROUPS.map((g) => ({g, at: n.search(new RegExp(`\\b${g}\\b`, 'i'))})).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0];
    const g = hit ? hit.g : 'All channels';
    // Under its own heading a note drops the channel name it starts with ("Shopee ads: …" → "Ads: …").
    const lead = hit && hit.at === 0 ? n.replace(new RegExp(`^${hit.g}(?=( [a-z ]{1,24})?:)\\s*:?\\s*`, 'i'), '') : n;
    const item = lead.charAt(0).toUpperCase() + lead.slice(1);
    by.set(g, [...(by.get(g) ?? []), item]);
  }
  return [...GROUPS, 'All channels'].filter((g) => by.has(g)).map((g) => ({group: g, items: by.get(g) as string[]}));
}
