import 'server-only';
import {unstable_cache} from 'next/cache';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {glTags} from './goldline-ref-data';
import {flagLines} from './goldline-flag-lines-data';
import {todoCounts} from './goldline-flag-hub';

// Live counts beside the drawer's Uploads and Flags (owner decision, Nov 29): pages waiting for
// review, and flags to do (the hub's To do, notes left out; Nov 30), with how many block a
// commit. Cached a minute per company and store scope, and dropped when uploads or flags
// change, so the drawer never slows a page.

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
      const {todo, blocking} = todoCounts(lines);
      return {uploads, flagsOpen: todo, flagsNeeds: blocking};
    },
    ['gl-nav-badges', companyId, scope ? [...scope].sort().join(',') : 'all'],
    {tags: [glTags.uploads(companyId), glTags.flags(companyId)], revalidate: 60},
  )();
}
