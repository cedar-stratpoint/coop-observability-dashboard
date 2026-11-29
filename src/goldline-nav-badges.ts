import 'server-only';
import {unstable_cache} from 'next/cache';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {glTags} from './goldline-ref-data';
import {flagLines} from './goldline-flag-lines-data';
import {tierOf} from './goldline-flag-hub';

// Live counts beside the drawer's Uploads and Flags (owner decision, Nov 29): pages waiting for
// review, and open flags to act on (the hub's "Needs you" and "Open" tiers; FYI and cleared left
// out), with how many need you. Cached a minute per company and store scope, and dropped when
// uploads change, so the drawer never slows a page.

export type NavBadges = {uploads: number; flagsOpen: number; flagsNeeds: number};

export async function navBadges(companyId: string, scope: string[] | null): Promise<NavBadges> {
  if (!nichidoConfigured()) return {uploads: 0, flagsOpen: 0, flagsNeeds: 0};
  return unstable_cache(
    async (): Promise<NavBadges> => {
      const [uploads, lines] = await Promise.all([
        nichidoDb()
          .from('uploads')
          .select('id', {count: 'exact', head: true})
          .eq('company_id', companyId)
          .eq('kind', 'inventory_pdf')
          .eq('status', 'needs_review')
          .then((r) => (r.error ? 0 : (r.count ?? 0))),
        flagLines(companyId, scope)
          .then((d) => d.lines)
          .catch(() => []),
      ]);
      let flagsOpen = 0;
      let flagsNeeds = 0;
      for (const l of lines) {
        const t = tierOf(l);
        if (t === 'needs') flagsNeeds++;
        if (t === 'needs' || t === 'open') flagsOpen++;
      }
      return {uploads, flagsOpen, flagsNeeds};
    },
    ['gl-nav-badges', companyId, scope ? [...scope].sort().join(',') : 'all'],
    {tags: [glTags.uploads(companyId)], revalidate: 60},
  )();
}
