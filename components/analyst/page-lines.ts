'use client';

import {useEffect, useState} from 'react';
import type {RuleMap} from '@/src/goldline-ruled-lines';

// The printed lines of a scanned page (owner QA, Nov 30: pointers that follow arced scans), fetched
// once per page after the review shows, so the page never waits on them. Until they arrive (or on a
// page without a ruled table) the pointer is drawn as before.

const cache = new Map<string, RuleMap | null>();
const pending = new Map<string, Promise<RuleMap | null>>();

function load(id: string): Promise<RuleMap | null> {
  if (cache.has(id)) return Promise.resolve(cache.get(id) ?? null);
  let p = pending.get(id);
  if (!p) {
    p = fetch(`/api/goldline/page-lines?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : {lines: null}))
      .then((j: {lines: RuleMap | null}) => {
        cache.set(id, j.lines ?? null);
        return j.lines ?? null;
      })
      .catch(() => null)
      .finally(() => pending.delete(id));
    pending.set(id, p);
  }
  return p;
}

/** The page's traced lines, or null (loading, none, or no scan). */
export function usePageLines(uploadId: string | null | undefined, enabled = true): RuleMap | null {
  const [state, setState] = useState<{id: string; map: RuleMap | null} | null>(null);
  useEffect(() => {
    if (!uploadId || !enabled) return;
    let live = true;
    void load(uploadId).then((map) => live && setState({id: uploadId, map}));
    return () => {
      live = false;
    };
  }, [uploadId, enabled]);
  return uploadId && state?.id === uploadId ? state.map : uploadId && cache.has(uploadId) ? (cache.get(uploadId) ?? null) : null;
}
