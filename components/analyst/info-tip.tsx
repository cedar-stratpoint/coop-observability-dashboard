'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Popover} from '@base-ui/react/popover';
import {Info} from 'lucide-react';
import {cn} from '@/lib/utils';

const TIP_W = 220;

/** A small ⓘ trigger that reveals an explanatory tooltip on hover, keyboard focus and tap. The
 *  bubble is portaled to <body> with fixed positioning + viewport clamping, so
 *  it is never cropped by an ancestor's overflow or the screen edge.
 *  `children` replaces the ⓘ as the trigger (a pill, say); `label` overrides the button's aria-label (default: the text). */
export function InfoTip({text, className, children, label, triggerClassName}: {text: string; className?: string; children?: React.ReactNode; label?: string; triggerClassName?: string}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{top: number; left: number} | null>(null);

  const show = useCallback(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    // Center under the icon, but clamp so the bubble stays fully on screen.
    const half = TIP_W / 2;
    const left = Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8);
    setPos({top: r.bottom + 7, left});
  }, []);
  const hide = useCallback(() => setPos(null), []);
  const touch = useRef(false);
  // A tap (no hover on a phone) toggles it; a tap elsewhere or Esc closes it. A mouse click keeps what hover opened.
  useEffect(() => {
    if (!pos) return;
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setPos(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPos(null);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [pos]);

  return (
    <span className={cn('inline-flex align-middle', className)}>
      <button
        ref={ref}
        type="button"
        aria-label={label ?? text}
        onPointerDown={(e) => {
          touch.current = e.pointerType === 'touch' || e.pointerType === 'pen';
        }}
        onClick={() => {
          if (!touch.current) return;
          if (pos) hide();
          else show();
        }}
        onMouseEnter={() => !touch.current && show()}
        onMouseLeave={hide}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && show()}
        onBlur={hide}
        className={cn('inline-flex items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40', triggerClassName ?? 'text-muted-foreground/55 hover:text-foreground focus-visible:text-foreground')}
      >
        {children ?? <Info className="size-[13px]" />}
      </button>
      {pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            role="tooltip"
            style={{position: 'fixed', top: pos.top, left: pos.left, width: 'max-content', maxWidth: TIP_W, transform: 'translateX(-50%)'}}
            className="pointer-events-none z-[200] rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] font-normal normal-case leading-snug tracking-normal text-background shadow-lg"
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}

/** The ⓘ for a longer explainer (a list of what each value means): a popover that opens on hover or on a tap, so a phone can read it
 *  too, and stays open while the pointer is over it. Scales in from its trigger. */
export function InfoPop({label, children, className, delay = 120}: {label: string; children: React.ReactNode; className?: string; delay?: number}) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={delay}
        aria-label={label}
        className={cn(
          'inline-flex items-center rounded-full align-middle text-muted-foreground/55 outline-none transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40 data-[popup-open]:text-foreground',
          className,
        )}
      >
        <Info className="size-[13px]" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={8} className="z-[200]">
          <Popover.Popup className="w-72 max-w-[calc(100vw-16px)] origin-[var(--transform-origin)] space-y-1.5 rounded-lg border bg-popover p-3 text-left text-xs font-normal normal-case leading-snug tracking-normal text-popover-foreground shadow-md outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
