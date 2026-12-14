import {describe, expect, it} from 'vitest';
import {axisTicks, fmtAxisTick} from '../src/plan-axis';

// Owner, 2026-11-06 ("sure ka tama to?"): the cash chart's y-axis read 0k, 0k, 1k, 1k, 2k. The gridlines sat on padded, un-round values and each label was
// rounded to the nearest thousand. Ticks are now round steps and a label keeps the decimals its step needs, so no two labels repeat.
describe('chart y-axis ticks', () => {
  it('round steps covering the data, never two equal labels', () => {
    const {ticks} = axisTicks(120, 1890);
    expect(ticks).toEqual([0, 500, 1000, 1500, 2000]);
    const labels = ticks.map((v) => fmtAxisTick(v, 500));
    expect(labels).toEqual(['0', '500', '1k', '1.5k', '2k']);
    expect(new Set(labels).size).toBe(labels.length);
  });
  it('a range that goes below zero', () => {
    const {ticks, lo, hi} = axisTicks(-340, 760);
    expect(lo).toBeLessThanOrEqual(-340);
    expect(hi).toBeGreaterThanOrEqual(760);
    expect(ticks).toContain(0);
    expect(ticks.map((v) => fmtAxisTick(v, ticks[1] - ticks[0]))).toEqual(['−500', '0', '500', '1k']);
  });
  it('millions', () => {
    const {ticks} = axisTicks(0, 4_200_000);
    expect(ticks.map((v) => fmtAxisTick(v, ticks[1] - ticks[0]))).toEqual(['0', '2M', '4M', '6M']);
  });
  it('a flat line still gets a range', () => {
    const {ticks} = axisTicks(800, 800);
    expect(ticks.length).toBeGreaterThan(1);
  });
});

describe('the target stock chart keeps its bars tall', () => {
  it('a peak near 550k reads 0, 200k, 400k, 600k (not up to 1M)', () => {
    const {ticks, hi} = axisTicks(0, 551_000, 3);
    expect(ticks.map((v) => fmtAxisTick(v, ticks[1] - ticks[0]))).toEqual(['0', '200k', '400k', '600k']);
    expect(551_000 / hi).toBeGreaterThan(0.85);
  });
});

// MR 2026-12-14: the GMV and offline-leads cards got y-axis labels; a half step must keep its decimal, and a count never steps by 2.5.
describe('half steps and counts', () => {
  it('a 2.5k step reads 2.5k, 5k, 7.5k', () => {
    expect([0, 2500, 5000, 7500].map((v) => fmtAxisTick(v, 2500))).toEqual(['0', '2.5k', '5k', '7.5k']);
  });
  it('whole steps for a count', () => {
    expect(axisTicks(0, 7, 3).ticks).toEqual([0, 2.5, 5, 7.5]);
    expect(axisTicks(0, 7, 3, true).ticks).toEqual([0, 3, 6, 9]);
    expect(axisTicks(0, 1, 3, true).ticks).toEqual([0, 1]);
  });
});
