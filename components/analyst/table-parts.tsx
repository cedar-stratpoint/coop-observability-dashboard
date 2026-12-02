'use client';

// Shared table pieces from the Dec 3 table audit (table-fixes skill + coop-house overlay).
// - TableScroll: the box a wide table scrolls in. Keyboard-scrollable, named, positioned (so
//   sr-only text can't widen the page), with a visible focus ring.
// - TodoChip: a job, verb first ("Ship now", "Review"), quiet chip with the colour in its dot,
//   a hint on hover and focus that says what it does. Starts its job on click.
// - Exception: the one-line "only flag what's unusual" note under a record's name, in status ink.
// - RowMenu: the ⋯ menu for rare actions. Destructive items sit last, in red only inside the menu;
//   their confirmation (ModalShell) names the record. The trigger's name includes the row.
// - TH: sentence-case header classes, so no table shouts in capitals.

import Link from 'next/link';
import {Tooltip} from '@base-ui/react/tooltip';
import {Menu} from '@base-ui/react/menu';
import {MoreHorizontal, type LucideIcon} from 'lucide-react';
import {cn} from '@/lib/utils';

export const TH = 'py-2 pr-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground';

export function TableScroll({label, labelledBy, className, children}: {label?: string; labelledBy?: string; className?: string; children: React.ReactNode}) {
  return (
    <div
      role="region"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      tabIndex={0}
      className={cn('relative overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', className)}
    >
      {children}
    </div>
  );
}

const POPUP =
  'max-w-[17rem] origin-[var(--transform-origin)] rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-pretty text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] transition-[opacity,transform] duration-150 ease-out data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none';

const CHIP =
  'relative z-10 inline-flex h-6 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 text-xs font-medium whitespace-nowrap text-foreground outline-none transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100 pointer-fine:hover:border-foreground/25 pointer-fine:hover:bg-muted';

/** A job chip. `tone` is a CSS colour (a status var); the dot carries it, the words carry the meaning. */
export function TodoChip({
  label,
  tone,
  hint,
  href,
  onClick,
  srSuffix,
}: {
  label: string;
  tone: string;
  hint: string;
  href?: string;
  onClick?: () => void;
  /** Row context for screen readers, appended after the visible words ("for Amber"). */
  srSuffix?: string;
}) {
  const inner = (
    <>
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: tone}} />
      <span>{label}</span>
      {srSuffix && <span className="sr-only"> {srSuffix}</span>}
    </>
  );
  const trigger = href ? (
    <Link href={href} className={CHIP}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={CHIP}>
      {inner}
    </button>
  );
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={350} render={trigger} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6} className="z-50">
          <Tooltip.Popup className={POPUP}>{hint}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** The unusual thing about a row, said once under its name. Neutral (no tone) for a quiet note. */
export function Exception({tone, children, className}: {tone?: string | null; children: React.ReactNode; className?: string}) {
  return (
    <span
      className={cn('block truncate text-[11.5px] font-medium', !tone && 'font-normal text-muted-foreground', className)}
      style={tone ? {color: `color-mix(in oklab, ${tone} 80%, var(--foreground))`} : undefined}
    >
      {children}
    </span>
  );
}

const MENU_POPUP =
  'z-50 min-w-48 origin-[var(--transform-origin)] rounded-lg border bg-popover p-1 text-popover-foreground shadow-md outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0';
const MENU_ITEM =
  'flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-muted';

export type RowMenuItem = {label: string; icon?: LucideIcon; onClick?: () => void; href?: string; danger?: boolean; disabled?: boolean};

/** The ⋯ menu at the end of a row. `name` is the row's record ("Page 4 of 4"), used in the trigger's label. */
export function RowMenu({name, items, className}: {name: string; items: RowMenuItem[]; className?: string}) {
  const safe = items.filter((i) => !i.danger);
  const danger = items.filter((i) => i.danger);
  const item = (i: RowMenuItem) => {
    const Icon = i.icon;
    const body = (
      <>
        {Icon && <Icon aria-hidden className={cn('size-4', i.danger ? 'text-[var(--status-crit)]' : 'text-muted-foreground')} />}
        {i.label}
      </>
    );
    return i.href ? (
      <Menu.Item key={i.label} className={MENU_ITEM} disabled={i.disabled} render={<Link href={i.href} />}>
        {body}
      </Menu.Item>
    ) : (
      <Menu.Item key={i.label} className={cn(MENU_ITEM, i.danger && 'text-[var(--status-crit)]')} disabled={i.disabled} onClick={i.onClick}>
        {body}
      </Menu.Item>
    );
  };
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`More actions for ${name}`}
        className={cn(
          'relative z-10 grid size-7 place-items-center rounded-md text-muted-foreground outline-none transition-[background-color,color,transform] duration-150 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] data-[popup-open]:bg-muted',
          className,
        )}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-50">
          <Menu.Popup className={MENU_POPUP}>
            {safe.map(item)}
            {safe.length > 0 && danger.length > 0 && <Menu.Separator className="my-1 h-px bg-border" />}
            {danger.map(item)}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
