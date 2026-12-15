'use client';

import {createContext, useContext} from 'react';
import Link from 'next/link';
import {ArrowRight, ClipboardCheck, Flag, Link2, Package, Upload} from 'lucide-react';
import {nextStep, type FlowStep} from '@/src/goldline-flow';
import {startStepNav} from '@/components/analyst/step-pending';
import {cn} from '@/lib/utils';
import {Tooltip} from '@base-ui/react/tooltip';
import {Hint} from '@/components/analyst/goldline-combo-chart';

/** The drawer's live counts (fetched by the shell), shared so the next-step button reads the same numbers. */
export type ShellBadges = {uploads: number; flagsOpen: number; flagsNeeds: number; skus?: number; writtenIn?: number};

export const NavBadgesContext = createContext<ShellBadges | null>(null);

/** Ask the shell to fetch the drawer's counts again now (a commit or a link changed them without a navigation). */
export const NAV_BADGES_REFRESH = 'gl-nav-badges-refresh';
export function refreshNavBadges() {
  window.dispatchEvent(new Event(NAV_BADGES_REFRESH));
}

const ICON: Record<FlowStep, typeof Upload> = {uploads: Upload, skus: Link2, reconcile: ClipboardCheck, flags: Flag, inventory: Package};

/**
 * "Next: SKU linking · 12 to link": the one main button on a page whose own work is done, pointing at the next job
 * in Upload › SKU linking › Reconcile › Flags › Inventory (Justin's first session, Dec 14). Nothing shows while the
 * counts load or while this page still has work. Filled in the next page's colour, with the drawer's icon for it.
 */
export function NextStep({from, className}: {from: FlowStep; className?: string}) {
  const badges = useContext(NavBadgesContext);
  if (!badges) return null;
  const next = nextStep(from, {uploads: badges.uploads, skus: badges.skus ?? 0, writtenIn: badges.writtenIn ?? 0, flags: badges.flagsOpen});
  if (!next) return null;
  const Icon = ICON[next.step];
  return (
    <span className={cn('gl-steps tab-panel-in', className)}>
      <Tooltip.Provider delay={350} closeDelay={60}>
      <Hint hint={next.hint} side="bottom">
      <Link
        href={next.href}
        onClick={(e) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          startStepNav(next.href); // the shell shows that page's skeleton now
        }}
        className="gl-step group"
        data-filled
        style={{'--step-c': next.colour} as React.CSSProperties}
        aria-label={`${next.label}. ${next.hint}`}
      >
        <span className="gl-step-k" aria-hidden>
          <Icon className="size-3" strokeWidth={2.4} />
        </span>
        <span className="inline-flex items-center gap-1 font-semibold" aria-hidden>
          {next.label} <ArrowRight className="size-[13px] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5" strokeWidth={2.2} />
        </span>
      </Link>
      </Hint>
      </Tooltip.Provider>
    </span>
  );
}
