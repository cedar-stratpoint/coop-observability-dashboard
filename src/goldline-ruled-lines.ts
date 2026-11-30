// The printed lines of a scanned form, traced as curves (owner QA, Nov 30: "those are straight
// diagonals, these ones are arcs"). One slant angle per page can't follow a sheet that curls or sags
// in the feeder: the top of the table can slope 6 to 7 degrees while the TOTAL line is flat. The form
// is a ruled table, so the scan carries the truth: each printed row sits between two printed lines,
// and the lines bend with the paper. Trace every line across the table, fit a smooth curve through
// it, and the review's pointer can sit exactly between the two lines around a row (and the mouse
// guide can follow the nearest one). Pure; no image library.

/** Bumped whenever tracing changes, so cached maps are traced again. */
export const TRACE_VERSION = 6;

export type RuleMap = {
  /** Sample positions across the page, as fractions of its width (left to right). */
  xs: number[];
  /** Each printed line's height at every `xs`, as fractions of the page height; top to bottom. */
  lines: number[][];
  /** Where each line was actually seen, left and right (fractions of the width). A heading bar's
   *  edges only run across the count columns; beyond what was seen a line is only a guess, so a
   *  pointer isn't snapped to it there. */
  cover?: Array<[number, number]>;
};

/** A pointer shape: two curves (top and bottom of the row) sampled at `xs`, page fractions. */
export type CurveBand = {xs: number[]; top: number[]; bottom: number[]};

import {estimateSlant} from './goldline-slant';

const DARK = 150;
const STRIPS = 28;
const OUT_POINTS = 18;

type Cand = {y: number; strip: number};
type Chain = {pts: Cand[]; slope: number; miss: number};

/** Least-squares polynomial (degree 1 or 2) through points; coefficients a0 + a1 x + a2 x^2. */
function polyfit(xs: number[], ys: number[], deg: 1 | 2): number[] {
  const n = deg + 1;
  const A = Array.from({length: n}, () => new Array<number>(n + 1).fill(0));
  for (let k = 0; k < xs.length; k++) {
    const p = Array.from({length: n}, (_, i) => xs[k] ** i);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) A[r][c] += p[r] * p[c];
      A[r][n] += p[r] * ys[k];
    }
  }
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    if (Math.abs(A[c][c]) < 1e-12) return deg === 2 ? polyfit(xs, ys, 1).concat(0) : [ys.reduce((a, b) => a + b, 0) / Math.max(1, ys.length), 0];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[n] / row[i]);
}
const evalPoly = (c: number[], x: number) => c.reduce((s, a, i) => s + a * x ** i, 0);

/**
 * Trace the printed horizontal lines of an upright page (grayscale, one byte per pixel, row-major).
 * Each line is found in narrow vertical strips across the table and chained strip to strip (a line
 * moves only a pixel or two between neighbouring strips, even on an arc), so handwriting, which
 * never runs across most of the table, drops out. Each chain gets a smooth curve (quadratic: a sag or
 * a curl). Thick heading bars give two lines, their top and bottom edges. Null when the page has no
 * clear ruled table (a sales sheet, a blank page).
 */
export function traceRuledLines(gray: Uint8Array | Uint8ClampedArray | number[], w: number, h: number): RuleMap | null {
  if (!(w > 100 && h > 100) || gray.length < w * h) return null;
  // Table extent: columns inked in many rows (the vertical rules and the ITEM# column).
  const edge = Math.round(w * 0.02);
  let L = -1, R = -1;
  for (let x = edge; x < w - edge; x += 2) {
    let n = 0;
    for (let y = 0; y < h; y += 2) if (gray[y * w + x] < DARK) n++;
    if (n / (h / 2) > 0.08) {
      if (L < 0) L = x;
      R = x;
    }
  }
  if (L < 0 || R - L < w * 0.3) return null;

  const sw = Math.max(6, Math.round(w * 0.012));
  const centers = Array.from({length: STRIPS}, (_, k) => Math.round(L + sw / 2 + ((R - L - sw) * k) / (STRIPS - 1)));
  const maxRule = Math.max(4, Math.round(h * 0.0035));
  const minBar = maxRule + 2;
  const perStrip: Cand[][] = centers.map((cx, strip) => {
    const x0 = Math.max(0, cx - Math.floor(sw / 2));
    const x1 = Math.min(w, x0 + sw);
    const d = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      let n = 0;
      const row = y * w;
      for (let x = x0; x < x1; x++) if (gray[row + x] < DARK) n++;
      d[y] = n / (x1 - x0);
    }
    const out: Cand[] = [];
    for (let y = 0; y < h; y++) {
      if (d[y] < 0.55) continue;
      let y1 = y;
      while (y1 + 1 < h && d[y1 + 1] >= 0.55) y1++;
      const t = y1 - y + 1;
      if (t <= maxRule) {
        let s = 0, m = 0;
        for (let k = y; k <= y1; k++) {
          s += d[k] * k;
          m += d[k];
        }
        out.push({y: s / m, strip});
      } else if (t >= minBar) {
        out.push({y, strip}, {y: y1, strip}); // a heading bar: its two edges
      }
      y = y1;
    }
    return out;
  });

  // Chain candidates strip to strip. A line on an arc shifts a little between neighbours; the chain
  // carries its slope so the next strip is predicted, not assumed level.
  const dx = centers.length > 1 ? centers[1] - centers[0] : 1;
  // The page's row pitch, from the spacing of the rules in the middle strips: link windows are a
  // share of a row, so a steep line (8 degrees on a curled top) still links and never jumps a row.
  const diffs: number[] = [];
  for (let k = Math.floor(STRIPS * 0.3); k < Math.ceil(STRIPS * 0.7); k++) {
    const ys = perStrip[k].map((c) => c.y);
    for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > h * 0.006 && ys[i] - ys[i - 1] < h * 0.05) diffs.push(ys[i] - ys[i - 1]);
  }
  const pitch = diffs.length >= 5 ? [...diffs].sort((a, b) => a - b)[Math.floor(diffs.length / 2)] : h * 0.013;
  const tol = Math.max(3, pitch * 0.3);
  // A new line starts at the page's overall slant; its first link gets a wider window, still well
  // under half a row.
  const slant = estimateSlant(gray, w, h);
  const seedSlope = slant ? Math.tan((slant.angle * Math.PI) / 180) : 0;
  const firstTol = Math.max(tol, pitch * 0.42);
  const done: Chain[] = [];
  let active: Chain[] = [];
  for (let k = 0; k < STRIPS; k++) {
    const taken = new Set<number>();
    const pairs: Array<{c: Chain; j: number; err: number}> = [];
    for (const c of active) {
      const last = c.pts[c.pts.length - 1];
      const pred = last.y + c.slope * (k - last.strip) * dx;
      perStrip[k].forEach((cand, j) => {
        const err = Math.abs(cand.y - pred);
        const t = c.pts.length === 1 ? firstTol : tol;
        if (err <= t * (1 + 0.5 * (k - last.strip - 1))) pairs.push({c, j, err});
      });
    }
    pairs.sort((a, b) => a.err - b.err);
    const matched = new Set<Chain>();
    for (const p of pairs) {
      if (matched.has(p.c) || taken.has(p.j)) continue;
      const last = p.c.pts[p.c.pts.length - 1];
      const cand = perStrip[k][p.j];
      const s = (cand.y - last.y) / ((k - last.strip) * dx);
      p.c.slope = 0.35 * p.c.slope + 0.65 * s; // follow a knee quickly
      p.c.pts.push(cand);
      p.c.miss = 0;
      matched.add(p.c);
      taken.add(p.j);
    }
    const next: Chain[] = [];
    for (const c of active) {
      if (!matched.has(c)) c.miss++;
      if (c.miss > 3) done.push(c);
      else next.push(c);
    }
    perStrip[k].forEach((cand, j) => {
      if (!taken.has(j)) next.push({pts: [cand], slope: seedSlope, miss: 0});
    });
    active = next;
  }
  done.push(...active);

  // Stitch pieces of one line that broke where the paper bends hardest: a piece that starts just
  // after another ends, where that one was heading.
  done.sort((a, b) => a.pts[0].strip - b.pts[0].strip);
  for (let changed = true; changed; ) {
    changed = false;
    for (const a of done) {
      if (!a.pts.length) continue;
      const end = a.pts[a.pts.length - 1];
      let best: Chain | null = null, bestErr = Infinity;
      for (const b of done) {
        if (b === a || !b.pts.length) continue;
        const gap = b.pts[0].strip - end.strip;
        if (gap < 1 || gap > 4) continue;
        const err = Math.abs(b.pts[0].y - (end.y + a.slope * gap * dx));
        if (err <= firstTol * (1 + 0.3 * (gap - 1)) && err < bestErr) {
          best = b;
          bestErr = err;
        }
      }
      if (best) {
        a.pts.push(...best.pts);
        a.slope = best.slope;
        best.pts = [];
        changed = true;
      }
    }
  }

  // Keep chains that cross most of the table. Each is smoothed locally (a weighted straight fit over
  // its neighbouring strips at every output point), so the curve follows a sag, a curl or a knee
  // where the paper bends harder, instead of forcing one shape on the whole width. Stray points (a
  // pen stroke that joined the chain) are dropped first against a global curve.
  const minPts = Math.ceil(STRIPS * 0.55);
  const xsOut = Array.from({length: OUT_POINTS}, (_, i) => L + ((R - L) * i) / (OUT_POINTS - 1));
  const span = (R - L) / 4; // neighbourhood half-width
  const fits: number[][] = [];
  const covers: Array<[number, number]> = [];
  for (const c of done) {
    if (c.pts.length < minPts) continue;
    let px = c.pts.map((p) => centers[p.strip]);
    let py = c.pts.map((p) => p.y);
    const coef = polyfit(px.map((x) => x / w), py, 2);
    // A stray point sits off the line its neighbours draw (a straight fit through up to two on each
    // side); a knee doesn't, so the bend is kept.
    const keep = px.map((x, i) => {
      const nx: number[] = [], ny: number[] = [];
      for (let j = Math.max(0, i - 2); j <= Math.min(px.length - 1, i + 2); j++) if (j !== i) (nx.push(px[j]), ny.push(py[j]));
      if (nx.length < 2) return true;
      const [a0, a1] = polyfit(nx, ny, 1);
      return Math.abs(a0 + a1 * x - py[i]) <= Math.max(3, pitch * 0.25);
    });
    if (keep.filter(Boolean).length >= minPts) {
      px = px.filter((_, i) => keep[i]);
      py = py.filter((_, i) => keep[i]);
    }
    covers.push([Math.min(...px) / w, Math.max(...px) / w]);
    fits.push(
      xsOut.map((x0) => {
        let sw0 = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (let i = 0; i < px.length; i++) {
          const u = (px[i] - x0) / span;
          const wt = Math.abs(u) >= 1 ? 0 : (1 - Math.abs(u) ** 3) ** 3; // tricube
          if (!wt) continue;
          sw0 += wt;
          sx += wt * px[i];
          sy += wt * py[i];
          sxx += wt * px[i] * px[i];
          sxy += wt * px[i] * py[i];
        }
        if (sw0 < 1e-6) return evalPoly(coef, x0 / w);
        const den = sw0 * sxx - sx * sx;
        if (Math.abs(den) < 1e-6) return sy / sw0;
        const m = (sw0 * sxy - sx * sy) / den;
        return sy / sw0 + m * (x0 - sx / sw0);
      }),
    );
  }
  if (fits.length < 4) return null;

  const xs = xsOut.map((x) => x / w);
  const mid = Math.floor(OUT_POINTS / 2);
  let all = fits.map((ys, i) => ({l: ys.map((y) => y / h), c: covers[i]}));
  all.sort((a, b) => a.l[mid] - b.l[mid]);
  // Two chains on one line (a thick rule split in two): keep the longer.
  const near = 0.0025;
  all = all.filter((e, i) => {
    const prev = all[i - 1];
    if (!prev || e.l.some((y, k) => Math.abs(y - prev.l[k]) > near)) return true;
    if (e.c[1] - e.c[0] > prev.c[1] - prev.c[0]) prev.c = e.c;
    return false;
  });
  const r4 = (n: number) => Math.round(n * 10000) / 10000;
  return {xs: xs.map(r4), lines: all.map((e) => e.l.map(r4)), cover: all.map((e) => [r4(e.c[0]), r4(e.c[1])] as [number, number])};
}

/** A line's height at `x` (fraction), linear between samples and held level beyond the table
 *  (there's nothing printed out there to follow; extending the end slope made the band kink). Pure. */
export function lineAt(map: RuleMap, line: number[], x: number): number {
  const xs = map.xs;
  if (x <= xs[0]) return line[0];
  const n = xs.length;
  if (x >= xs[n - 1]) return line[n - 1];
  let i = 1;
  while (xs[i] < x) i++;
  const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return line[i - 1] + t * (line[i] - line[i - 1]);
}

/** The lines seen at `x` (not just extended there), ordered top to bottom at `x`. */
function linesSeenAt(map: RuleMap, x: number): number[][] {
  const margin = 0.1; // row rules are seen from the product column in; bar edges only over the counts
  return map.lines
    .filter((_, i) => {
      const c = map.cover?.[i];
      return !c || (x >= c[0] - margin && x <= c[1] + margin);
    })
    .sort((a, b) => lineAt(map, a, x) - lineAt(map, b, x));
}

/** Output positions for a pointer: the whole page width, through the traced samples. */
function bandXs(map: RuleMap): number[] {
  return [0, ...map.xs.filter((x) => x > 0 && x < 1), 1];
}

/** A curve through height `y` at `x0`, shaped like the traced lines around it (blended between the
 *  one above and the one below). Used for a row whose own lines weren't traced, and for the mouse
 *  guide. Pure. */
export function curveThrough(map: RuleMap, x0: number, y: number, xs = bandXs(map)): number[] {
  const seen = linesSeenAt(map, x0);
  const at = seen.map((l) => lineAt(map, l, x0));
  let a = -1;
  for (let i = 0; i < at.length; i++) if (at[i] <= y) a = i;
  const b = a + 1 < at.length ? a + 1 : -1;
  if (a >= 0 && b >= 0 && at[b] > at[a]) {
    const t = (y - at[a]) / (at[b] - at[a]);
    return xs.map((x) => {
      const ya = lineAt(map, seen[a], x), yb = lineAt(map, seen[b], x);
      return ya + t * (yb - ya);
    });
  }
  const only = a >= 0 ? a : b;
  if (only < 0) return xs.map(() => y);
  return xs.map((x) => y + lineAt(map, seen[only], x) - at[only]);
}

/**
 * The pointer for a row whose box (from the row positions, or an estimate) was measured around
 * `x0`: the band between the two printed lines that hold the box's middle, following both lines
 * across the page. When those two lines aren't a plausible row (one wasn't traced, so the gap spans
 * two rows), the box keeps its own height and bends like the lines around it. Pure.
 */
export function rowBand(map: RuleMap | null | undefined, box: {y_top: number; y_bottom: number}, x0: number): CurveBand | null {
  if (!map || map.lines.length < 4 || !(box.y_bottom > box.y_top)) return null;
  const xs = bandXs(map);
  const seen = linesSeenAt(map, x0);
  const at = seen.map((l) => lineAt(map, l, x0));
  const gaps = at.slice(1).map((y, i) => y - at[i]).filter((g) => g > 0.004);
  const pitch = gaps.length ? [...gaps].sort((p, q) => p - q)[Math.floor(gaps.length / 2)] : 0;
  const mid = (box.y_top + box.y_bottom) / 2;
  let a = -1;
  for (let i = 0; i < at.length; i++) if (at[i] <= mid) a = i;
  const b = a + 1;
  if (a >= 0 && b < at.length && pitch > 0) {
    const gap = at[b] - at[a];
    const between = (t: number) => xs.map((x) => {
      const ya = lineAt(map, seen[a], x), yb = lineAt(map, seen[b], x);
      return ya + t * (yb - ya);
    });
    if (gap >= pitch * 0.55 && gap <= pitch * 1.6) return {xs, top: between(0), bottom: between(1)};
    // A rule the trace missed: the gap holds k rows at an even pitch; take the one with the middle.
    const k = Math.round(gap / pitch);
    if (k >= 2 && k <= 4 && Math.abs(gap / k - pitch) <= pitch * 0.25) {
      const i = Math.min(k - 1, Math.max(0, Math.floor(((mid - at[a]) / gap) * k)));
      return {xs, top: between(i / k), bottom: between((i + 1) / k)};
    }
  }
  // No clean pair of lines: one row's height (the page's own pitch; the row boxes can be two rows
  // tall) around the box's middle, bent like the lines around it.
  const half = (pitch > 0 ? Math.min(pitch, box.y_bottom - box.y_top) : box.y_bottom - box.y_top) / 2;
  return {xs, top: curveThrough(map, x0, mid - half, xs), bottom: curveThrough(map, x0, mid + half, xs)};
}

/**
 * Where across the page the row boxes were measured (owner QA, Nov 30). The row positions come from
 * the model looking at the page, and on a sheet that bends hard (8 degrees under the item codes,
 * flat over the counts) the same height is one row apart at the two ends, so it matters where. Try
 * columns across the table and keep the one where the boxes' middles sit most squarely inside the
 * row bands, rows in order. Falls back to `fallback` when there's too little to judge. Pure.
 */
export function measuredAt(map: RuleMap | null | undefined, boxes: ReadonlyArray<{y_top: number; y_bottom: number} | null | undefined>, fallback: number): number {
  const mids = boxes.flatMap((b) => (b && b.y_bottom > b.y_top ? [(b.y_top + b.y_bottom) / 2] : []));
  if (!map || map.lines.length < 6 || mids.length < 5) return fallback;
  const lo = map.xs[0], hi = map.xs[map.xs.length - 1];
  let best = fallback, bestScore = Infinity;
  for (let x = lo; x <= lo + (hi - lo) * 0.6; x += (hi - lo) / 40) {
    const at = linesSeenAt(map, x).map((l) => lineAt(map, l, x));
    if (at.length < 6) continue;
    let err = 0, n = 0, prev = -1, dup = 0;
    for (const m of mids) {
      let a = -1;
      for (let i = 0; i < at.length; i++) if (at[i] <= m) a = i;
      if (a < 0 || a + 1 >= at.length) continue;
      const t = (m - at[a]) / (at[a + 1] - at[a]);
      err += Math.abs(t - 0.5);
      n++;
      if (a === prev) dup++;
      prev = a;
    }
    if (n < mids.length * 0.6) continue;
    const score = err / n + (dup / n) * 0.5; // two rows in one band: wrong place
    if (score < bestScore) {
      bestScore = score;
      best = x;
    }
  }
  return Math.round(best * 1000) / 1000;
}

/** The same band turned with the page when the reviewer flipped it 180 degrees. Pure. */
export function flipBand(b: CurveBand): CurveBand {
  return {xs: b.xs.map((x) => 1 - x).reverse(), top: b.bottom.map((y) => 1 - y).reverse(), bottom: b.top.map((y) => 1 - y).reverse()};
}

/** The map turned 180 degrees (for the mouse guide on a flipped page). Pure. */
export function flipMap(m: RuleMap): RuleMap {
  return {
    xs: m.xs.map((x) => 1 - x).reverse(),
    lines: m.lines.map((l) => l.map((y) => 1 - y).reverse()).reverse(),
    ...(m.cover ? {cover: m.cover.map(([l, r]) => [1 - r, 1 - l] as [number, number]).reverse()} : {}),
  };
}
