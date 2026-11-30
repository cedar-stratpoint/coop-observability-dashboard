import {cn} from '@/lib/utils';

/** The thin sweep along a row's foot while its action runs (owner QA, Nov 30). Put it inside the
 *  row's content wrapper (made `relative` by rowWorking). Under reduced motion the sweep holds
 *  still as a faint full-width line (.review-sweep's own rule). */
export function RowProgress({on, className}: {on: boolean; className?: string}) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden transition-opacity duration-200 ease-out',
        on ? 'opacity-100' : 'opacity-0',
        className,
      )}
    >
      {on && <span className="review-sweep absolute inset-y-0 left-0 w-1/3 rounded-full bg-primary" />}
    </span>
  );
}
