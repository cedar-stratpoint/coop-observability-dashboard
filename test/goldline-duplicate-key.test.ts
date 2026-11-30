import { describe, expect, it } from "vitest";
import {
  duplicateCheckKey,
  isMatchablePageKey,
  pageKey,
} from "../src/goldline-segment";

// QA Nov 30: store-less pages 2 to 5 shared `unknown-store|…|pN` and every one was flagged
// "already uploaded" against another store's page.
const base = {
  period_start: "2026-10-16",
  period_end: "2026-10-31",
  version: "v2" as const,
  page: 2,
};

describe("duplicateCheckKey", () => {
  it("keys a page with a store exactly as pageKey does", () => {
    const c = { ...base, store_code: "5300" };
    expect(duplicateCheckKey(c)).toBe(pageKey(c));
    expect(duplicateCheckKey(c)).toBe("5300|2026-10-H2|v2|p2");
  });

  it("gives no key when the page has no store", () => {
    expect(duplicateCheckKey({ ...base, store_code: null })).toBeNull();
    expect(duplicateCheckKey({ ...base, store_code: "  " })).toBeNull();
  });

  it("keeps two different stores apart and the same store/period/version/page together", () => {
    const a = duplicateCheckKey({ ...base, store_code: "473" });
    expect(a).not.toBe(duplicateCheckKey({ ...base, store_code: "854" }));
    expect(a).toBe(
      duplicateCheckKey({
        ...base,
        store_code: "473",
        period_start: "2026-10-17",
      }),
    );
    expect(a).not.toBe(
      duplicateCheckKey({ ...base, store_code: "473", page: 3 }),
    );
  });
});

describe("isMatchablePageKey", () => {
  it("matches real store keys", () => {
    expect(isMatchablePageKey("5300|2026-10-H2|v2|p1")).toBe(true);
  });

  it("never matches the store-less placeholder older reads saved, or no key", () => {
    expect(isMatchablePageKey("unknown-store|2026-10-H2|v2|p2")).toBe(false);
    expect(isMatchablePageKey(null)).toBe(false);
    expect(isMatchablePageKey(undefined)).toBe(false);
    expect(isMatchablePageKey("")).toBe(false);
  });
});
