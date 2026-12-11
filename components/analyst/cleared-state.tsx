import type {ReactNode} from 'react';
import {cn} from '@/lib/utils';

// "Cleared" (peak-end plan P1, Nov 30): the end of a flags session. A clipboard whose lines are
// ticked, the same paper language as the drop zone and "Scan filed". Calm when you arrive at an
// empty list; when you clear the last flag yourself (`celebrate`) the ticks draw in turn and the
// card rises once, about 700ms, transform/opacity/stroke only; static under reduced motion.

const ink = (pct: number) => `color-mix(in oklab, var(--foreground) ${pct}%, transparent)`;

export function ClearedState({
  title,
  body,
  celebrate = false,
  compact = false,
  children,
}: {
  title: string;
  body?: ReactNode;
  celebrate?: boolean;
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      role="status"
      data-celebrate={celebrate || undefined}
      className={cn('cleared flex flex-col items-center text-center', compact ? 'gap-2 py-12' : 'gap-2.5 py-16')}
    >
      <svg viewBox="0 0 120 112" aria-hidden className={cn('h-auto', compact ? 'w-20' : 'w-24')}>
        <rect x={22} y={14} width={76} height={92} rx={9} fill="var(--card)" stroke={ink(20)} />
        <rect x={44} y={8} width={32} height={13} rx={4} fill={ink(10)} stroke={ink(22)} />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={34} y={36 + i * 20} width={11} height={11} rx={3} fill="color-mix(in oklab, var(--status-good) 14%, var(--card))" stroke="var(--status-good)" strokeWidth={1.4} />
            <path
              d={`M36.6 ${41.8 + i * 20}l2.4 2.4 4.4-4.8`}
              pathLength={1}
              className="cleared-tick"
              style={{['--i' as string]: i}}
              fill="none"
              stroke="var(--status-good)"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x={52} y={39 + i * 20} width={i === 1 ? 26 : 34} height={5} rx={2.5} fill={ink(13)} />
          </g>
        ))}
      </svg>
      <p className={cn('font-heading font-semibold tracking-tight', compact ? 'text-base' : 'text-lg')}>{title}</p>
      {body && <p className="max-w-md text-sm text-pretty text-muted-foreground">{body}</p>}
      {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
