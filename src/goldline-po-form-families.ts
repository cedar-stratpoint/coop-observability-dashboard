// Goldline · the PO form, tidied for reading (owner QA, Nov 30). PURE, unit-tested.
//
// The PO form is a spreadsheet laid out for print: product names in one column, selling notes
// and keywords in the columns beside them, shades indented with spaces, lash codes printed as
// '86619. Drawn as printed it looks scattered. This turns the lines Coop read into families:
// a heading ("Nichido Mineral Multi Stick with Collagen Booster") with its shades under it
// ("Oh Lala", "Amore"), and runs of one-line products ("Bombshell Eyeshadow Palette",
// "Obsession Eyeshadow Palette") kept together. Notes are left out; the "As printed" view
// still has them. Each entry keeps its row and column, so a pick still points at the paper.

/** A line Coop read off the form (one per phrase), with what it was tied to. */
export type PoLine = {
  page: string;
  row: number;
  column: number;
  /** The family heading in force for this line. */
  heading: string | null;
  /** The shade / variant; null when the line is a heading or a one-line product. */
  shade: string | null;
  /** The product it points at, or null. */
  item: string | null;
  /** Nothing in the catalog matched it on upload. */
  unmatched: boolean;
};

export type PoEntry = PoLine & {label: string};

export type PoFamily = {
  key: string;
  /** The family's name, abbreviations spelled out; null for a run of one-line products. */
  title: string | null;
  /** The heading as printed, when the title spells something out. */
  printed: string | null;
  /** The heading line itself, when it is a product too ("TSP So Natural" over its shades). */
  head: PoEntry | null;
  entries: PoEntry[];
};

/** The form's own abbreviations, spelled out for a heading. */
const SPELL: Array<[RegExp, string]> = [
  [/\bTWC\b/g, 'Two Way Cake'],
  [/\bTCC\b/g, 'True Colors'],
  [/\bTSP\b\s*-?/g, 'Translucent Setting Powder '],
  [/\bE\/S\b/gi, 'Eye Shadow'],
  [/\bL\/S\b/gi, 'Lipstick'],
  [/\bw\/\s*/gi, 'with '],
];

export function spellOut(heading: string): string {
  let t = heading;
  for (const [re, rep] of SPELL) t = t.replace(re, rep);
  return tidyLabel(t);
}

/** A printed fragment, readable: no "(keywords)", no dangling dash or colon, single spaces. */
export function tidyLabel(s: string): string {
  return s
    .replace(/\(\s*keywords?\s*\)/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s\-–:;,]+$/, '')
    .replace(/^[\s\-–]+/, '')
    .trim();
}

const marked = (l: PoLine) => Boolean(l.item || l.unmatched);

/** Group a form's lines, page by page, into families in reading order (left column, then right). */
export function poFamilies(lines: readonly PoLine[]): Map<string, PoFamily[]> {
  const sorted = [...lines].filter((l) => l.row >= 0).sort((a, b) => a.page.localeCompare(b.page, undefined, {numeric: true}) || a.column - b.column || a.row - b.row);
  const out = new Map<string, PoFamily[]>();
  type Open = PoFamily & {
    kind: 'family' | 'intro' | 'singles';
    heading: string | null;
    last: PoLine;
  };
  let cur: Open | null = null;
  let page = '';
  const entry = (l: PoLine, label: string): PoEntry => ({
    ...l,
    label: tidyLabel(label) || label,
  });
  const start = (l: PoLine, kind: Open['kind'], head: PoEntry | null): Open => {
    const title = kind === 'singles' ? null : spellOut(l.heading ?? '');
    const fam: Open = {
      key: `${l.page}|${l.column}|${l.row}`,
      title,
      printed: title && l.heading && tidyLabel(l.heading) !== title ? tidyLabel(l.heading) : null,
      head,
      entries: [],
      kind,
      heading: l.heading,
      last: l,
    };
    out.get(l.page)!.push(fam);
    return fam;
  };

  sorted.forEach((l, i) => {
    if (l.page !== page) {
      page = l.page;
      out.set(page, []);
      cur = null;
    }
    const c = cur as Open | null;
    if (l.shade != null) {
      // A shade: under its family when the heading is the one in force, else a family of its own.
      if (c && c.kind !== 'singles' && c.heading === l.heading) c.entries.push(entry(l, l.shade));
      else (cur = start(l, 'family', null)).entries.push(entry(l, l.shade));
      if (cur) cur.last = l;
      return;
    }
    const next = sorted[i + 1];
    const opensShades = next != null && next.page === l.page && next.shade != null && next.heading === l.heading;
    if (opensShades || !marked(l)) {
      // A heading over shades (a product itself when it was read as one), or a bare heading
      // that only introduces what follows ("Icy Pout Serum Lip Stain" over its flavours).
      cur = start(l, opensShades ? 'family' : 'intro', opensShades && marked(l) ? entry(l, spellOut(l.heading ?? '')) : null);
      return;
    }
    // A one-line product. Under a bare heading just above it (its flavours, one per line), else
    // with the one-line products around it.
    if (c && c.kind === 'intro' && c.last.column === l.column && c.last.row === l.row - 1) {
      c.entries.push(entry(l, spellOut(l.heading ?? '')));
      c.last = l;
      return;
    }
    if (c && c.kind === 'singles') {
      c.entries.push(entry(l, spellOut(l.heading ?? '')));
      c.last = l;
      return;
    }
    (cur = start(l, 'singles', null)).entries.push(entry(l, spellOut(l.heading ?? '')));
  });

  // A bare heading nothing followed: nothing to show.
  for (const [p, fams] of out)
    out.set(
      p,
      fams
        .filter((f) => f.entries.length || f.head)
        .map(({key, title, printed, head, entries}) => ({
          key,
          title,
          printed,
          head,
          entries,
        })),
    );
  return out;
}
