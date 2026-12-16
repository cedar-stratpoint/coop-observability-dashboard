'use client';

import {useCallback} from 'react';
import {undoChainPriceAction, type ChainApplied} from '@/app/uploads/actions';
import {peso} from '@/src/band-prices';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';

const CHAIN_NAME = {watsons: 'Watsons', robinsons: 'Robinsons'} as const;
/** "NICHIDO LIP AND CHEEK TINT" → "Lip and Cheek Tint" (the brand is every band's first word). */
const bandName = (g: string) =>
  g
    .replace(/^NICHIDO\s+/i, '')
    .toLowerCase()
    .replace(/(^|[\s/(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(And|Of|With|For)\b/g, (w) => w.toLowerCase());

/**
 * A band price picked on one form also answers the chain (p21, Dec 16). Say how far it went, with Undo: "₱99 for Lip
 * and Cheek Tint, applied to 9 more Watsons forms." Undo takes it off those forms; this form keeps its own pick.
 */
export function useChainPriceToast(company: string | null) {
  const {toasts, push, dismiss} = useToasts();
  const announce = useCallback(
    (applied: ChainApplied[] | undefined) => {
      for (const a of applied ?? []) {
        if (!a.forms) continue;
        const chain = CHAIN_NAME[a.chain];
        push({
          kind: 'ok',
          text: `${peso(a.answer.price)} for ${bandName(a.answer.group)}, applied to ${a.forms} more ${chain} ${a.forms === 1 ? 'form' : 'forms'}.`,
          action: {
            label: 'Undo',
            onClick: async () => {
              const r = await undoChainPriceAction({company, chain: a.chain, answer: a.answer});
              push(r.ok ? {kind: 'ok', text: `Taken off ${r.forms} ${chain} ${r.forms === 1 ? 'form' : 'forms'}. This form keeps its pick.`} : {kind: 'error', text: r.error});
            },
          },
        });
      }
    },
    [company, push],
  );
  return {announce, stack: <ToastStack toasts={toasts} dismiss={dismiss} />};
}
