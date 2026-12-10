import {existsSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import {describe, expect, it} from 'vitest';

// Design system guard (DESIGN.md, Dec 10). The owner asked for a design system "so I won't have to tell you again
// and again". Each rule below is a miss the owner corrected in QA. The codebase still has old cases, so this is a
// RATCHET: test/design-baseline.json holds today's count per file per rule, and a file may only go down. New code
// must follow DESIGN.md; when you fix old cases, lower the baseline with
//   UPDATE_DESIGN_BASELINE=1 npx vitest run test/design-system-guard.test.ts
// (it refuses to raise a count). Comments are ignored; only code and UI text are checked.

const ROOT = join(__dirname, '..');
const SCAN = ['app', 'components'];
const BASELINE = join(__dirname, 'design-baseline.json');

type Rule = {why: string; count: (code: string, file: string) => number};

const RULES: Record<string, Rule> = {
  dash: {
    why: 'No em or en dashes in UI text. Use a sentence, a comma, a colon, "·", or "to" for ranges. A lone "—" for "no data" is fine.',
    count: (s) => (s.match(/[—–]/g) || []).length - (s.match(/(['"`>{])\s*[—–]\s*(['"`<}])/g) || []).length,
  },
  nativeSelect: {why: 'No native <select>: use NativeSelect / FilterSelect / SearchableSelect.', count: (s) => (s.match(/<select[\s>]/g) || []).length},
  browserDialog: {why: 'No confirm() / alert() / prompt(): use ModalShell or a toast with Undo.', count: (s) => (s.match(/(?<![.\w])(?:window\.)?(?:confirm|alert|prompt)\(/g) || []).length},
  nativeDate: {why: 'No <input type="date"> or <datalist>: use DateField / SearchableSelect.', count: (s) => (s.match(/type=["']date["']|<datalist/g) || []).length},
  transitionAll: {why: 'Never transition "all": name the properties (color, background, border, shadow, opacity, transform).', count: (s) => (s.match(/\btransition-all\b|transition:\s*['"]?all\b/g) || []).length},
  sideStripe: {why: 'No coloured side-stripe borders on cards or callouts: show state with a tint, dot, pill or icon.', count: (s) => (s.match(/\bborder-l-(?:[2-9]|\[)|borderLeft:\s*['"`]?[2-9]/g) || []).length},
  bareTitle: {why: 'No bare title="" tooltips (slow, unstyled, invisible on touch): use Hint / InfoTip / a hover card.', count: (s) => (s.match(/<(?!title\b)[A-Za-z][\w.]*(?:\s[^<>]*?)?\stitle=["{]/g) || []).length},
  chartCard: {
    why: 'A hand-drawn chart hover card never covers the data: use ChartHoverCard (components/analyst/chart-hover-card.tsx), which sits beside the hovered month.',
    count: (s, f) =>
      f.endsWith('chart-hover-card.tsx') || !/<svg/.test(s) || !/onMouseEnter|onPointerMove|onMouseMove|onPointerEnter/.test(s) || /chart-hover-card/.test(s)
        ? 0
        : (s.match(/pointer-events-none absolute[^'"`]*-translate-y-full|-translate-y-full[^'"`]*pointer-events-none absolute/g) || []).length,
  },
};

function files(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, {withFileTypes: true})) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...files(p));
    else if (e.name.endsWith('.tsx')) out.push(p);
  }
  return out;
}

/** Blank out comments (keeping line breaks) so notes in comments never count. */
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

function measure(): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const abs of SCAN.flatMap((d) => files(join(ROOT, d)))) {
    const f = relative(ROOT, abs);
    const code = stripComments(readFileSync(abs, 'utf8'));
    for (const [k, r] of Object.entries(RULES)) {
      const n = Math.max(0, r.count(code, f));
      if (n) (out[k] ??= {})[f] = n;
    }
  }
  for (const k of Object.keys(out)) out[k] = Object.fromEntries(Object.entries(out[k]).sort(([a], [b]) => a.localeCompare(b)));
  return out;
}

describe('design system guard (DESIGN.md)', () => {
  const now = measure();
  const base: Record<string, Record<string, number>> = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};

  if (process.env.UPDATE_DESIGN_BASELINE) {
    it('lowers the baseline (never raises it)', () => {
      const raised = Object.entries(now).flatMap(([k, byFile]) => Object.entries(byFile).filter(([f, n]) => n > (base[k]?.[f] ?? (Object.keys(base).length ? 0 : n))).map(([f, n]) => `${k} ${f}: ${base[k]?.[f] ?? 0} → ${n}`));
      expect(raised, 'These went UP; fix them instead of raising the baseline').toEqual([]);
      writeFileSync(BASELINE, JSON.stringify(now, null, 2) + '\n');
    });
    return;
  }

  for (const [k, r] of Object.entries(RULES)) {
    it(`${k}: ${r.why}`, () => {
      const worse = Object.entries(now[k] ?? {})
        .filter(([f, n]) => n > (base[k]?.[f] ?? 0))
        .map(([f, n]) => `${f}: ${n} (allowed ${base[k]?.[f] ?? 0})`);
      expect(worse, `${r.why}\nSee DESIGN.md. New cases in:`).toEqual([]);
    });
  }
});
