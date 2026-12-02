import {describe, expect, it} from 'vitest';
import {curveThrough, flipBand, flipMap, lineAt, measuredAt, rowBand, traceRuledLines, type RuleMap} from '../src/goldline-ruled-lines';

// Owner QA (Nov 30): pointers that follow arced scans. A synthetic ruled form: rules that sag in
// the middle and run steeper at the top than at the bottom, a heading bar, vertical rules and pen
// strokes, so tracing, snapping and the measured-at column can be checked against known lines.
const W = 1000, H = 1300, PITCH = 30, TOP = 200, ROWS = 30;
const trueY = (k: number, x: number) => TOP + PITCH * k + 0.00006 * (x - 520) ** 2 * (1 - k / ROWS) + (x - 100) * 0.03 * (1 - k / ROWS);

function page(opts: {skip?: number[]} = {}) {
  const g = new Uint8Array(W * H).fill(250);
  const ink = (x: number, y: number) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[Math.round(y) * W + Math.round(x)] = 30;
  };
  for (let k = 0; k <= ROWS; k++) {
    if (opts.skip?.includes(k)) continue;
    for (let x = 100; x <= 900; x++) for (let t = 0; t < 2; t++) ink(x, trueY(k, x) + t);
  }
  // A heading bar over the count columns on row 12 (between rules 12 and 13).
  for (let x = 520; x <= 900; x++) for (let y = Math.ceil(trueY(12, x)); y < trueY(13, x); y++) ink(x, y);
  // Vertical rules and pen strokes (short, never across the table).
  for (const vx of [100, 220, 520, 640, 760, 900]) for (let y = TOP - 30; y < trueY(ROWS, vx) + 2; y++) ink(vx, y);
  for (let s = 0; s < 40; s++) for (let x = 0; x < 14; x++) ink(560 + ((s * 37) % 300) + x, TOP + 20 + ((s * 53) % 800) + x * 0.2);
  return g;
}

describe('traceRuledLines', () => {
  const map = traceRuledLines(page(), W, H) as RuleMap;

  it('finds every printed rule, curve and all, within a pixel and a half', () => {
    expect(map).not.toBeNull();
    for (let k = 0; k <= ROWS; k++) {
      // the line nearest rule k at the middle of the table
      const yMid = trueY(k, 520) / H;
      const l = map.lines.reduce((a, b) => (Math.abs(lineAt(map, b, 0.52) - yMid) < Math.abs(lineAt(map, a, 0.52) - yMid) ? b : a));
      for (const x of [150, 300, 520, 700, 880]) expect(Math.abs(lineAt(map, l, x / W) * H - (trueY(k, x) + 0.5))).toBeLessThan(1.5);
    }
  });

  it('returns null for a page with no ruled table', () => {
    expect(traceRuledLines(new Uint8Array(W * H).fill(250), W, H)).toBeNull();
  });
});

describe('rowBand', () => {
  const map = traceRuledLines(page(), W, H) as RuleMap;
  const box = (k: number, x: number) => ({y_top: (trueY(k, x) + 4) / H, y_bottom: (trueY(k + 1, x) - 2) / H});

  it('snaps a row to the two printed lines around it, following both across the page', () => {
    const b = rowBand(map, box(5, 160), 0.16)!;
    const at = (xs: number[], ys: number[], x: number) => ys[xs.findIndex((v) => v >= x)];
    expect(Math.abs(at(b.xs, b.top, 0.88) * H - trueY(5, 880))).toBeLessThan(2.5);
    expect(Math.abs(at(b.xs, b.bottom, 0.88) * H - trueY(6, 880))).toBeLessThan(2.5);
  });

  it('a box two rows tall keeps its own extent: no guessing which row (owner QA, Nov 30)', () => {
    const tall = {y_top: (trueY(8, 160) - 10) / H, y_bottom: (trueY(9, 160) + 22) / H};
    const b = rowBand(map, tall, 0.16)!;
    const i = b.xs.findIndex((x) => x >= 0.16);
    expect(b.top[i]).toBeCloseTo(tall.y_top, 3);
    expect(b.bottom[i]).toBeCloseTo(tall.y_bottom, 3);
  });

  it('never moves a pointer off its box: at most a quarter of a row, for any box position', () => {
    for (let y = 0.2; y < 0.85; y += 0.0037) {
      const box = {y_top: y, y_bottom: y + PITCH / H};
      const b = rowBand(map, box, 0.3)!;
      const i = b.xs.findIndex((x) => x >= 0.3);
      expect(Math.abs((b.top[i] + b.bottom[i]) / 2 - (y + PITCH / H / 2))).toBeLessThanOrEqual((PITCH / H) * 0.25);
    }
  });

  it('a rule the trace missed: the box stays where the reader put it', () => {
    const m = traceRuledLines(page({skip: [20]}), W, H) as RuleMap;
    const b = rowBand(m, box(20, 160), 0.16)!;
    const i = b.xs.findIndex((x) => x >= 0.5);
    expect(Math.abs(b.top[i] * H - trueY(20, b.xs[i] * W))).toBeLessThan(4);
    expect(Math.abs(b.bottom[i] * H - trueY(21, b.xs[i] * W))).toBeLessThan(4);
  });

  it('no lines: no band (the caller draws the straight box)', () => {
    expect(rowBand(null, box(3, 160), 0.16)).toBeNull();
  });
});

describe('measuredAt', () => {
  const map = traceRuledLines(page(), W, H) as RuleMap;
  it('finds the column the boxes were measured in', () => {
    const xm = 300;
    const boxes = Array.from({length: 12}, (_, k) => ({y_top: (trueY(k + 2, xm) + 6) / H, y_bottom: (trueY(k + 3, xm) - 6) / H}));
    const x = measuredAt(map, boxes, 0.12);
    // At that column every box sits in the middle of its row; far from it, the steep lines don't.
    for (const b of [boxes[0], boxes[6], boxes[11]]) {
      const band = rowBand(map, b, x)!;
      const i = band.xs.findIndex((v) => v >= xm / W);
      expect(band.top[i] * H).toBeLessThan(b.y_top * H);
      expect(band.bottom[i] * H).toBeGreaterThan(b.y_bottom * H);
    }
  });
  it('too little to judge: the fallback', () => {
    expect(measuredAt(map, [], 0.14)).toBe(0.14);
  });
});

describe('turning with the page', () => {
  const map = traceRuledLines(page(), W, H) as RuleMap;
  it('a flipped band and map are the same lines seen upside down', () => {
    const b = rowBand(map, {y_top: (trueY(4, 160) + 4) / H, y_bottom: (trueY(5, 160) - 2) / H}, 0.16)!;
    const f = flipBand(b);
    expect(f.xs[0]).toBeCloseTo(1 - b.xs[b.xs.length - 1]);
    expect(f.top[0]).toBeCloseTo(1 - b.bottom[b.bottom.length - 1]);
    const fm = flipMap(map);
    expect(fm.lines.length).toBe(map.lines.length);
    expect(lineAt(fm, fm.lines[0], 0.5)).toBeCloseTo(1 - lineAt(map, map.lines[map.lines.length - 1], 0.5), 3);
  });
  it('the mouse guide follows the lines around the pointer', () => {
    const y = (trueY(10, 400) + 15) / H;
    const c = curveThrough(map, 0.4, y, [0.15, 0.4, 0.85]);
    expect(c[1]).toBeCloseTo(y, 3);
    // halfway between rules 10 and 11 at both ends too
    expect(Math.abs(c[2] * H - (trueY(10, 850) + trueY(11, 850)) / 2)).toBeLessThan(2.5);
  });
});
