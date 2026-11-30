'use client';

// The Flags hub's frame (P0, Nov 26): one title, two views. All flags opens first (every
// check, reader and reviewer flag, Needs you on top); BA scorecard is today's tiles. Two
// tabs only (Hick's law). Switching is a navigation, so it is instant: no motion on a control
// used many times a day. Plan: knowledge/tasks/2026-11-26-nichido-flags-hub.md.

import {TabPanel, UnderlineTabs} from '@/components/analyst/underline-tabs';
import type {ReactNode} from 'react';
import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {RefreshCw} from 'lucide-react';
import {runChecksAction} from '@/app/flags/actions';
import {Button} from '@/components/ui/button';
import {GL_PAGE} from '@/src/goldline-ui';
import {cn} from '@/lib/utils';

export type HubTab = 'all' | 'ba';

const TABS: Array<{v: HubTab; label: string; href: string}> = [
  {v: 'all', label: 'All flags', href: '/flags'},
  {v: 'ba', label: 'BA scorecard', href: '/flags?view=ba'},
];

const INTRO: Record<HubTab, string> = {
  all: 'To do holds what still needs a look on pages in review. Once a page is committed, its flags move to Handled. Only Coop’s checks count against a BA, on the scorecard.',
  ba: 'Every flag Coop raises counts against the BA on the form. One tile per store and BA; open it to see the form with each flagged cell boxed.',
};

export function FlagsHubShell({view, company, canEdit, children}: {view: HubTab; company: string; canEdit: boolean; children: ReactNode}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ok: boolean; text: string} | null>(null);
  const runChecks = () =>
    start(async () => {
      setNotice(null);
      const res = await runChecksAction({company});
      setNotice(res.ok ? {ok: true, text: res.note ?? 'Checks ran.'} : {ok: false, text: res.error});
      if (res.ok) router.refresh();
    });

  return (
    <div className={cn(GL_PAGE, 'gap-0')}>
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="flex max-w-2xl flex-col gap-2">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Flags</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{INTRO[view]}</p>
        </div>
        {canEdit && (
          <Button size="sm" variant="outline" disabled={pending} onClick={runChecks}>
            <RefreshCw aria-hidden className={cn('size-3.5', pending && 'animate-spin motion-reduce:animate-none')} /> Run checks
          </Button>
        )}
      </header>
      {notice && (
        <p role="status" className={cn('mt-3 text-sm', notice.ok ? 'text-muted-foreground' : 'text-destructive')}>
          {notice.text}
        </p>
      )}
      <UnderlineTabs id="flags" label="Flags views" className="mt-8" active={view} tabs={TABS.map((t) => ({key: t.v, label: t.label, href: t.href}))} />
      <TabPanel tab={view} className="pt-8">
        {children}
      </TabPanel>
    </div>
  );
}
