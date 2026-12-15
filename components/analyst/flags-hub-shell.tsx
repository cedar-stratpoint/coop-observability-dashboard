'use client';

// The Flags hub's frame (P0, Nov 26): one title, two views. All flags opens first (every
// check, reader and reviewer flag, Needs you on top); BA scorecard is today's tiles. Two
// tabs only (Hick's law). Switching is a navigation, so it is instant: no motion on a control
// used many times a day. Plan: knowledge/tasks/2026-11-26-nichido-flags-hub.md.

import {TabPanel, UnderlineTabs} from '@/components/analyst/underline-tabs';
import type {ReactNode} from 'react';
import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {CircleAlert, CircleCheck, RefreshCw} from 'lucide-react';
import {Tooltip} from '@base-ui/react/tooltip';
import {runChecksAction} from '@/app/flags/actions';
import {Button} from '@/components/ui/button';
import {GL_PAGE} from '@/src/goldline-ui';
import {cn} from '@/lib/utils';
import {NextStep} from '@/components/analyst/next-step';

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
      setNotice(res.ok ? {ok: true, text: res.note ?? 'Checks done.'} : {ok: false, text: res.error});
      if (res.ok) router.refresh();
    });

  return (
    <div className={cn(GL_PAGE, 'gap-0')}>
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="flex max-w-2xl flex-col gap-2">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Flags</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{INTRO[view]}</p>
        </div>
        <div className="flex flex-col items-end gap-2 max-sm:items-start">
          <NextStep from="flags" />
          {canEdit && (
            <>
            {/* Owner QA, Dec 1: say what it does before it's pressed, and say it worked after. */}
            <Tooltip.Provider delay={350} closeDelay={60}>
              <Tooltip.Root>
                <Tooltip.Trigger render={<span className="inline-flex" />}>
                  <Button size="sm" variant="outline" disabled={pending} onClick={runChecks}>
                    <RefreshCw aria-hidden className={cn('size-3.5', pending && 'animate-spin motion-reduce:animate-none')} /> {pending ? 'Checking…' : 'Run checks'}
                  </Button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={12} className="z-50">
                    <Tooltip.Popup className="max-w-[19rem] origin-[var(--transform-origin)] rounded-lg bg-foreground px-3 py-2 text-xs leading-snug text-pretty text-background shadow-[0_8px_24px_-8px_rgb(0_0_0/0.45)] transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
                      Checks every committed form again: rows that don&apos;t add up, counts at 0 or below, and counts against POS sales. New problems become flags and fixed ones clear. Coop already does this for a store when its page is committed. Run it after adding POS sales or linking SKUs.
                    </Tooltip.Popup>
                  </Tooltip.Positioner>
                </Tooltip.Portal>
              </Tooltip.Root>
            </Tooltip.Provider>
            {notice && !pending && (
              <p
                role="status"
                className="tab-panel-in inline-flex max-w-[22rem] items-start gap-1.5 text-right text-xs leading-snug max-sm:text-left"
                style={{color: notice.ok ? 'var(--status-good)' : 'var(--status-crit)'}}
              >
                {notice.ok ? <CircleCheck aria-hidden className="mt-px size-3.5 shrink-0" /> : <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />}
                <span>{notice.text}</span>
              </p>
            )}
            </>
          )}
        </div>
      </header>
      <UnderlineTabs id="flags" label="Flags views" className="mt-8" active={view} tabs={TABS.map((t) => ({key: t.v, label: t.label, href: t.href}))} />
      <TabPanel tab={view} className="pt-8">
        {children}
      </TabPanel>
    </div>
  );
}
