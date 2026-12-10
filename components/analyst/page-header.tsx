'use client';

// The page title, the way modern tools do it (owner, Dec 9: "it just turned into a (i) tooltip… I want
// it to look like modern systems, and aesthetic"). An icon tile that names the page by its drawer icon,
// the title, one short line of what the page holds, the page's actions on the right, and live figures
// under it that read at a glance: each a pill with a status dot, a hint on hover, and a click that
// filters the page to it.

import {Tooltip} from '@base-ui/react/tooltip';
import type {LucideIcon} from 'lucide-react';
import {Hint} from '@/components/analyst/goldline-combo-chart';
import {cn} from '@/lib/utils';

export type HeaderStat = {key: string; value: number | string; label: string; tone?: string; hint: React.ReactNode; onClick?: () => void; active?: boolean};

export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  actions,
  stats,
  strip,
  className,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  stats?: HeaderStat[];
  /** The stock step strip, between the title row and the stats (Uploads). */
  strip?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-col gap-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-[color-mix(in_oklab,var(--primary)_22%,var(--border))] bg-[color-mix(in_oklab,var(--primary)_10%,var(--card))] text-primary shadow-[var(--elev-1)]"
          >
            <Icon className="size-5" strokeWidth={1.75} />
          </span>
          <div className="flex min-w-0 flex-col">
            <h1 className="font-heading text-2xl leading-tight font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="text-sm text-pretty text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {strip}
      {stats && stats.length > 0 && (
        <Tooltip.Provider delay={350} closeDelay={60}>
          <ul aria-label="At a glance" className="flex flex-wrap items-center gap-2">
            {stats.map((s) => {
              const body = (
                <>
                  {s.tone && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: s.tone}} />}
                  <span className="font-semibold text-foreground tabular-nums">{typeof s.value === 'number' ? s.value.toLocaleString('en-US') : s.value}</span>
                  <span className="text-muted-foreground">{s.label}</span>
                </>
              );
              const cls = cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-xs outline-none shadow-[var(--elev-1)] transition-[transform,background-color,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring',
                s.onClick
                  ? cn(
                      s.active ? 'border-[color-mix(in_oklab,var(--foreground)_30%,transparent)]' : 'border-border/80 dark:border-[color-mix(in_oklab,var(--foreground)_22%,transparent)]',
                      'cursor-pointer pointer-fine:hover:-translate-y-px pointer-fine:hover:border-[color-mix(in_oklab,var(--foreground)_22%,transparent)] active:scale-[0.97] motion-reduce:transform-none',
                    )
                  : // A figure that only explains itself: flat, so it doesn't read as a button (Dec 10).
                    'cursor-help border-transparent bg-[color-mix(in_oklab,var(--muted)_70%,transparent)] shadow-none',
              );
              return (
                <li key={s.key}>
                  <Hint hint={s.hint} side="bottom">
                    <button type="button" onClick={s.onClick} aria-pressed={s.onClick ? Boolean(s.active) : undefined} className={cls}>
                      {body}
                    </button>
                  </Hint>
                </li>
              );
            })}
          </ul>
        </Tooltip.Provider>
      )}
    </header>
  );
}
