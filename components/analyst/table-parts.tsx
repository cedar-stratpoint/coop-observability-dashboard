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
// - Figure: a number cell's lead figure in semibold ink with its parts or context in a quiet line
//   under it (owner, Dec 9: "add highlight to 19 and 22"), so the eye lands on the figure first.
// - CODE: the code line under a record's name, a step quieter than other muted text (owner, Dec 9),
//   kept at 4.5:1 on cards in both themes.

import Link from 'next/link';
import {Tooltip} from '@base-ui/react/tooltip';
import {Menu} from '@base-ui/react/menu';
import {MoreHorizontal, type LucideIcon} from 'lucide-react';
import {cn} from '@/lib/utils';

export const TH = 'py-2 pr-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground';

/** The code under a name: 88% muted ink over the card (light #79736B on white, 4.7:1; dark 5.4:1). */
export const CODE = 'font-mono text-[10.5px] tracking-wide text-[color-mix(in_oklab,var(--muted-foreground)_88%,var(--card))]';

/** A number cell's lead figure, with its parts or context quieter underneath. */
export function Figure({children, sub, className}: {children: React.ReactNode; sub?: React.ReactNode; className?: string}) {
  return (
    <span className={cn('inline-flex flex-col items-end', className)}>
      <span className="font-semibold text-foreground tabular-nums">{children}</span>
      {sub != null && sub !== false && <span className="text-[11px] font-normal whitespace-nowrap text-muted-foreground tabular-nums">{sub}</span>}
    </span>
  );
}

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

// A job chip is filled in its job's colour, so each kind of job is told apart at a glance and the
// odd one out stands out (Von Restorff). Text is the page background colour: white on the light
// theme's dark status inks, near-black on the dark theme's light ones, both over 4.5:1.
//
// Hover (owner, Dec 3): the fill moves a step toward the text colour (deeper on light, brighter on
// dark), the label takes a little of the job's hue and goes from medium to semibold, and a soft
// halo in the same hue grows around it.
// Inter is loaded at fixed weights, so the weight can't tween; instead two copies of the label sit
// in one grid cell and cross-fade. The cell is as wide as the semibold copy, so nothing shifts.
// Everything runs on one 220ms strong ease-out; keyboard focus gets the same state; touch devices
// skip the hover (pointer-fine) and keep the press scale.
const EASE = 'ease-[cubic-bezier(0.23,1,0.32,1)]';
const CHIP =
  `group/chip relative z-10 inline-flex h-6 items-center rounded-full bg-[var(--chip)] px-2.5 text-xs whitespace-nowrap text-background outline-none transition-[background-color,color,box-shadow,transform,opacity] duration-[220ms] ${EASE} ` +
  'shadow-[0_0_0_0_color-mix(in_oklab,var(--chip)_0%,transparent)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:scale-[0.97] active:duration-150 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-[background-color,color,box-shadow,opacity] motion-reduce:active:scale-100 ' +
  'pointer-fine:hover:bg-[color-mix(in_oklab,var(--chip)_64%,var(--foreground))] pointer-fine:hover:text-[color-mix(in_oklab,var(--chip)_30%,var(--background))] pointer-fine:hover:shadow-[0_0_0_3px_color-mix(in_oklab,var(--chip)_30%,transparent),0_4px_14px_-4px_color-mix(in_oklab,var(--chip)_60%,transparent)] ' +
  'focus-visible:bg-[color-mix(in_oklab,var(--chip)_64%,var(--foreground))] focus-visible:text-[color-mix(in_oklab,var(--chip)_30%,var(--background))] ' +
  // Inside a whole-card job (`group/job`, Overview's Needs you, Dec 3) hovering anywhere on the card
  // lights the chip as if it were hovered itself, since the card goes to the same place.
  'pointer-fine:group-hover/job:bg-[color-mix(in_oklab,var(--chip)_64%,var(--foreground))] pointer-fine:group-hover/job:text-[color-mix(in_oklab,var(--chip)_30%,var(--background))] pointer-fine:group-hover/job:shadow-[0_0_0_3px_color-mix(in_oklab,var(--chip)_30%,transparent),0_4px_14px_-4px_color-mix(in_oklab,var(--chip)_60%,transparent)]';
// A quiet job (Dec 3 UI/UX laws audit, 04): the same chip as an outline, in the job's ink, for a job
// that repeats on most rows (Restock's row Approve) so the filled ones keep standing out. Hover fills it
// lightly in the hue and the label goes semibold, as the filled chip does.
const QUIET =
  `group/chip relative z-10 inline-flex h-6 items-center rounded-full border border-[color-mix(in_oklab,var(--chip)_45%,transparent)] bg-transparent px-2.5 text-xs whitespace-nowrap text-[color-mix(in_oklab,var(--chip)_85%,var(--foreground))] outline-none transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-[220ms] ${EASE} ` +
  'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:scale-[0.97] active:duration-150 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-[background-color,border-color,color,opacity] motion-reduce:active:scale-100 ' +
  'pointer-fine:hover:border-[color-mix(in_oklab,var(--chip)_70%,transparent)] pointer-fine:hover:bg-[color-mix(in_oklab,var(--chip)_14%,transparent)] focus-visible:bg-[color-mix(in_oklab,var(--chip)_14%,transparent)]';
// The incoming label fades in at once and the outgoing one waits 70ms before fading out, so the
// text never dips to two half-faded copies mid-way (transition-delay is read from the new state).
const LABEL = `col-start-1 row-start-1 transition-opacity duration-[200ms] ${EASE}`;

/** A job chip. `tone` is a CSS colour (a status var) that fills it; the words carry the meaning. */
export function TodoChip({
  label,
  tone,
  hint,
  href,
  onClick,
  srSuffix,
  disabled,
  quiet,
}: {
  label: string;
  tone: string;
  disabled?: boolean;
  /** Outline instead of filled: for a job that repeats on most rows. */
  quiet?: boolean;
  hint: string;
  href?: string;
  onClick?: () => void;
  /** Row context for screen readers, appended after the visible words ("for Amber"). */
  srSuffix?: string;
}) {
  const inner = (
    <>
      <span className="grid place-items-center">
        <span
          className={cn(
            LABEL,
            'font-medium delay-0 pointer-fine:group-hover/chip:opacity-0 pointer-fine:group-hover/chip:delay-[70ms] pointer-fine:group-hover/job:opacity-0 pointer-fine:group-hover/job:delay-[70ms] group-focus-visible/chip:opacity-0 group-focus-visible/chip:delay-[70ms]',
          )}
        >
          {label}
        </span>
        <span
          aria-hidden
          className={cn(
            LABEL,
            'font-semibold opacity-0 delay-[70ms] pointer-fine:group-hover/chip:opacity-100 pointer-fine:group-hover/chip:delay-0 pointer-fine:group-hover/job:opacity-100 pointer-fine:group-hover/job:delay-0 group-focus-visible/chip:opacity-100 group-focus-visible/chip:delay-0',
          )}
        >
          {label}
        </span>
      </span>
      {srSuffix && <span className="sr-only"> {srSuffix}</span>}
    </>
  );
  const cls = quiet ? QUIET : CHIP;
  const style = {'--chip': tone} as React.CSSProperties;
  const trigger = href ? (
    <Link href={href} className={cls} style={style}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} disabled={disabled} className={cls} style={style}>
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

export const MENU_POPUP =
  'z-50 min-w-48 origin-[var(--transform-origin)] rounded-lg border bg-popover p-1 text-popover-foreground shadow-md outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0';
// Phone (<768px): every item is a 44px tap target.
export const MENU_ITEM =
  'flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-muted max-md:min-h-11';

export type RowMenuItem = {
  label: string;
  icon?: LucideIcon;
  /** The icon's colour (default muted; red for danger). */
  iconClassName?: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
  /** Why a disabled item is off: a second muted line under it, and its aria-description. */
  hint?: string;
};

/** The items of a row menu, rendered inside a Menu.Popup: safe items first, destructive ones last after a separator. */
export function RowMenuItems({items}: {items: RowMenuItem[]}) {
  const safe = items.filter((i) => !i.danger);
  const danger = items.filter((i) => i.danger);
  const item = (i: RowMenuItem) => {
    const Icon = i.icon;
    const hint = i.disabled && i.hint ? i.hint : undefined;
    const body = (
      <>
        {Icon && <Icon aria-hidden className={cn('size-4 shrink-0', i.danger ? 'text-[var(--status-crit)]' : (i.iconClassName ?? 'text-muted-foreground'))} />}
        {hint ? (
          <span className="flex flex-col items-start leading-tight">
            {i.label}
            <small aria-hidden className="text-[11.5px] text-muted-foreground">{hint}</small>
          </span>
        ) : (
          i.label
        )}
      </>
    );
    return i.href ? (
      <Menu.Item key={i.label} className={MENU_ITEM} disabled={i.disabled} aria-description={hint} render={<Link href={i.href} />}>
        {body}
      </Menu.Item>
    ) : (
      <Menu.Item key={i.label} className={cn(MENU_ITEM, i.danger && 'text-[var(--status-crit)]')} disabled={i.disabled} aria-description={hint} onClick={i.onClick}>
        {body}
      </Menu.Item>
    );
  };
  return (
    <>
      {safe.map(item)}
      {safe.length > 0 && danger.length > 0 && <Menu.Separator className="my-1 h-px bg-border" />}
      {danger.map(item)}
    </>
  );
}

/**
 * The ⋯ menu at the end of a row. `name` is the row's record ("Page 4 of 4"), used in the trigger's label. `finalFocus` is passed to
 * the popup (where focus goes on close; false when an item hands focus to something else, such as a popover).
 */
export function RowMenu({
  name,
  items,
  className,
  triggerRef,
  finalFocus,
}: {
  name: string;
  items: RowMenuItem[];
  className?: string;
  triggerRef?: React.Ref<HTMLButtonElement>;
  finalFocus?: React.ComponentProps<typeof Menu.Popup>['finalFocus'];
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        ref={triggerRef}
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
          <Menu.Popup className={MENU_POPUP} finalFocus={finalFocus}>
            <RowMenuItems items={items} />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
