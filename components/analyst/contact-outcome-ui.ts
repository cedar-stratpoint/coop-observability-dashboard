// One place for how a contact Result looks: the Log dialog (selected choice, history badge) and the leads status chip read it,
// so Liked / Replied / Wrong IG keep the same icon and colour everywhere. Full class strings, so Tailwind sees them.
import {Heart, Lock, Reply, ShoppingBag, TriangleAlert} from 'lucide-react';
import type {ContactOutcome} from '@/src/customer-contacts';

export const OUTCOME_UI: Readonly<
  Record<
    ContactOutcome,
    {
      icon: typeof Heart;
      /** Text colour only (the history badge). */
      text: string;
      /** The status chip: border, fill and text. */
      chip: string;
      /** The selected Result choice in the Log dialog. */
      on: string;
    }
  >
> = {
  liked: {
    icon: Heart,
    text: 'text-[var(--status-good)]',
    chip: 'border-[var(--status-good)]/30 bg-[var(--status-good)]/10 text-[var(--status-good)]',
    on: 'border-[var(--status-good)] bg-[var(--status-good)]/10 text-[var(--status-good)]',
  },
  replied: {
    icon: Reply,
    text: 'text-[var(--status-good)]',
    chip: 'border-[var(--status-good)]/30 bg-[var(--status-good)]/10 text-[var(--status-good)]',
    on: 'border-[var(--status-good)] bg-[var(--status-good)]/10 text-[var(--status-good)]',
  },
  invalid_handle: {
    icon: TriangleAlert,
    text: 'text-[var(--bhr-warn)] dark:text-[var(--amber-fg)]',
    chip: 'border-[var(--amber-fg)]/30 bg-[var(--amber-bg)] text-[var(--bhr-warn)] dark:text-[var(--amber-fg)]',
    on: 'border-[var(--amber-fg)] bg-[var(--amber-bg)] text-[var(--bhr-warn)] dark:text-[var(--amber-fg)]',
  },
  private_account: {
    icon: Lock,
    text: 'text-foreground',
    chip: 'border-border bg-muted text-foreground',
    on: 'border-foreground/40 bg-muted text-foreground',
  },
  // RET-24: they already bought, the best result; the same good tint as Replied.
  customer: {
    icon: ShoppingBag,
    text: 'text-[var(--status-good)]',
    chip: 'border-[var(--status-good)]/30 bg-[var(--status-good)]/10 text-[var(--status-good)]',
    on: 'border-[var(--status-good)] bg-[var(--status-good)]/10 text-[var(--status-good)]',
  },
};

/** RET-22: the crit tint of Stop (3 contacts in a row, no reply): the Stop chip, the banner, the Log warning and the "3+ contacts, no reply" toggle. No new colour token. */
export const CRIT_TINT = 'border-[color-mix(in_oklab,var(--status-crit)_30%,transparent)] bg-[color-mix(in_oklab,var(--status-crit)_8%,transparent)] text-[var(--status-crit)]';
/** RET-22: the small "Stop" tag beside the times-contacted count. */
export const STOP_CHIP = `inline-flex h-5 items-center rounded-full border px-1.5 text-[10.5px] font-semibold ${CRIT_TINT}`;
