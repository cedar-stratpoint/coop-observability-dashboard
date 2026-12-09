'use client';

// Switching Restock's tabs (Run · Inputs · Hit or miss) without a frozen page (owner, Dec 9: "a
// skeleton loader when switching tabs… alongside the optimistic UI"). The tab indicator already
// moves on click (UnderlineTabs' `shown`); this shows the clicked tab's skeleton under the same
// title and tabs while its data loads, instead of leaving the old tab on screen. The tabs are a
// search param, so loading.tsx never runs for them.

import {createContext, useContext, useState, type ReactNode} from 'react';
import {TabPendingContext} from '@/components/analyst/underline-tabs';
import {RestockTabBodySkeleton} from '@/components/analyst/skeletons';

export type RestockTab = 'run' | 'inputs' | 'hits';

const Switching = createContext<RestockTab | null>(null);

/** Wraps the page: remembers the tab clicked until that tab's page arrives. */
export function RestockTabSwitch({view, children}: {view: RestockTab; children: ReactNode}) {
  const [pending, setPending] = useState<RestockTab | null>(null);
  const [forView, setForView] = useState(view);
  if (view !== forView) {
    setForView(view);
    setPending(null);
  }
  return (
    <TabPendingContext.Provider value={(key) => setPending(key === view ? null : (key as RestockTab))}>
      <Switching.Provider value={pending}>{children}</Switching.Provider>
    </TabPendingContext.Provider>
  );
}

/** A tab's own content: swapped for the clicked tab's skeleton while that tab loads. */
export function RestockBody({tab, fallback, children}: {tab: RestockTab; fallback?: ReactNode; children: ReactNode}) {
  const pending = useContext(Switching);
  if (pending && pending !== tab) return <>{fallback === undefined ? <RestockTabBodySkeleton tab={pending} /> : fallback}</>;
  return <>{children}</>;
}
