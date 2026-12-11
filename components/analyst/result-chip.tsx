// The result of an action, shown where the action was taken, for a beat before the row or panel moves on
// (design system, Dec 10; owner: "I like this animation and behavior"). The "land" step of
// working → land → leave → toast. Pair with useLeaving().land(keys, label) in components/analyst/leaving.ts.

import {Check, Loader2} from 'lucide-react';
import {cn} from '@/lib/utils';

/** "✓ Cleared", "✓ Hidden", "✓ Linked": green, full strength, pops in. `md` matches a 36px button (pickers). */
export function ResultChip({children, size = 'sm', className}: {children: React.ReactNode; size?: 'sm' | 'md'; className?: string}) {
  return (
    <span
      role="status"
      className={cn(
        'inline-flex items-center font-medium whitespace-nowrap text-[var(--status-good)] duration-200 animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none',
        size === 'md' ? 'h-9 gap-1.5 rounded-xl px-3 text-sm' : 'h-7 gap-1 rounded-full px-2.5 text-xs',
        className,
      )}
      style={{background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}
    >
      <Check className={size === 'md' ? 'size-4' : 'size-3.5'} aria-hidden /> {children}
    </span>
  );
}

/** The action is saving: a quiet spinner and a word, in the same spot the result will land. */
export function SavingChip({children = 'Saving…'}: {children?: React.ReactNode}) {
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> {children}
    </span>
  );
}
