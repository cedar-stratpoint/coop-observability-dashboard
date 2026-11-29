'use client';

// Page review safety nets (QA Nov 29).
//  • useLeaveGuard: while the page has edits that aren't committed, leaving asks first. A link or
//    button inside Coop opens a confirmation modal; a reload or closing the tab gets the browser's
//    own "Leave site?" prompt (browsers don't allow a custom one there). The edits are also kept as
//    a draft in this browser, so leaving never loses them; the modal says so.
//  • FloatingCommitBar: on a long review the commit bar sits far below. While it's off screen, a
//    small bar floats at the bottom with what's left and the same Commit button; it slides away once
//    the real bar comes into view.

import {useCallback, useEffect, useRef, useState, type ReactNode, type RefObject} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from '@/components/ui/button';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import {cn} from '@/lib/utils';

export function useLeaveGuard(dirty: boolean) {
  const router = useRouter();
  const [to, setTo] = useState<{href: string; replace: boolean} | null>(null);
  const allowed = useRef(false);
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    const blocked = () => dirtyRef.current && !allowed.current;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!blocked()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    // Capture phase on the document runs before Next's <Link> handler, so the navigation can wait.
    const onClick = (e: MouseEvent) => {
      if (!blocked() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page
      e.preventDefault();
      e.stopPropagation();
      setTo({href: `${url.pathname}${url.search}${url.hash}`, replace: false});
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, []);

  /** Navigate from code (the ← / → keys): asks first when there are edits. */
  const go = useCallback(
    (href: string, replace = false) => {
      if (dirtyRef.current && !allowed.current) return setTo({href, replace});
      if (replace) router.replace(href);
      else router.push(href);
    },
    [router],
  );
  /** Let the next navigation through (a commit moving on to the next page). */
  const allow = useCallback(() => {
    allowed.current = true;
  }, []);

  const dialog = to ? (
    <LeaveDialog
      onStay={() => setTo(null)}
      onLeave={() => {
        allowed.current = true;
        if (to.replace) router.replace(to.href);
        else router.push(to.href);
        setTo(null);
      }}
    />
  ) : null;
  return {go, allow, dialog};
}

function LeaveDialog({onStay, onLeave}: {onStay: () => void; onLeave: () => void}) {
  const {closing, close} = useModalExit(onStay);
  return (
    <ModalShell closing={closing} onBackdropClick={close} labelledBy="leave-title" panelClassName="w-full max-w-md rounded-xl border bg-popover p-5 shadow-lg">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 id="leave-title" className="font-heading text-base font-semibold tracking-tight">
            Leave without committing?
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            You changed this page and haven&apos;t committed it, so the changes aren&apos;t in Inventory yet. They stay saved in this
            browser as a draft: come back to this page to finish and commit.
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onLeave}>
            Leave page
          </Button>
          <Button autoFocus onClick={close}>
            Stay and finish
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}

/** Floats `children` at the bottom of the screen while `target` (the real commit bar) is below the fold. */
export function FloatingCommitBar({target, children}: {target: RefObject<HTMLElement | null>; children: ReactNode}) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = target.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top > 0), {threshold: 0});
    io.observe(el);
    return () => io.disconnect();
  }, [target]);
  return (
    <div
      aria-hidden={!show}
      inert={!show}
      className={cn(
        'pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-40 flex justify-center md:bottom-6',
        'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-opacity',
        show ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0',
      )}
    >
      <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-popover/95 px-3 py-2 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.45)] backdrop-blur-sm">
        {children}
      </div>
    </div>
  );
}
