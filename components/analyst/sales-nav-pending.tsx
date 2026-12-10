'use client';

// Sales: show that new dates are loading (owner 2026-12-10: changing the picker loaded data "wala man lang icon or indication"). Every
// Period / Week change (menu, ‹ ›, calendar) runs router.push inside a React transition; while it is pending the Period button shows a
// spinner and the page below fades and is announced as loading. The old figures stay until the new ones arrive (no blank page).
import {createContext, useContext, useTransition, type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {cn} from '@/lib/utils';

type Nav = {pending: boolean; go: (href: string) => void};
const Ctx = createContext<Nav | null>(null);

export function SalesNavProvider({children}: {children: ReactNode}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (href: string) => start(() => router.push(href, {scroll: false}));
  return <Ctx.Provider value={{pending, go}}>{children}</Ctx.Provider>;
}

/** The page's navigation; outside a provider it still navigates, just without a pending state. */
export function useSalesNav(): Nav {
  const router = useRouter();
  return useContext(Ctx) ?? {pending: false, go: (href) => router.push(href, {scroll: false})};
}

/** The blocks under the filter bar: faded and busy while new dates load. The fade waits 120ms so a fast load never flickers. */
export function SalesPendingArea({children}: {children: ReactNode}) {
  const {pending} = useSalesNav();
  return (
    <div aria-busy={pending} className={cn('transition-opacity duration-200 ease-out motion-reduce:transition-none', pending && 'pointer-events-none opacity-50 delay-[120ms]')}>
      <span role="status" className="sr-only">{pending ? 'Loading the new dates' : ''}</span>
      {children}
    </div>
  );
}
