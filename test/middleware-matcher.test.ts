import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';

// The middleware's matcher, read from the file (Next needs it as a literal there, so it can't be
// imported without pulling in auth). A path the matcher covers goes through the sign-in check.
const src = readFileSync(new URL('../middleware.ts', import.meta.url), 'utf8');
const pattern = src.match(/matcher:\s*\['([^']+)'\]/)![1];
const covered = (path: string) => new RegExp(`^${pattern}$`).test(path);

describe('middleware matcher', () => {
  it('lets the static files the pages load through without the sign-in check', () => {
    // Behind the middleware, the prebuilt deploys served these as the HTML 404 page (Dec 15).
    expect(covered('/pdf.worker.min.mjs')).toBe(false);
    expect(covered('/form-versions/v2-1.jpg')).toBe(false);
    expect(covered('/sw.js')).toBe(false);
    expect(covered('/icon.svg')).toBe(false);
  });

  it('still guards every page', () => {
    for (const path of ['/', '/uploads', '/uploads/08af1ff6-45cf-4cfb-8188-ee2bae50a8e8', '/flags', '/stock/skus', '/form-versions']) {
      expect(covered(path)).toBe(true);
    }
  });
});

describe('service worker precache', () => {
  it('never precaches public/ files (they were cached as the 404 page, Dec 15)', () => {
    const cfg = readFileSync(new URL('../next.config.mjs', import.meta.url), 'utf8');
    expect(cfg).toMatch(/globPublicPatterns:\s*\[\]/);
  });
});
