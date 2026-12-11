"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

// The sign-in button shows it is working from the moment it is pressed (owner, Dec 3: "add a
// loading animation for the Google Sign in when clicked"). The server action and the hop to
// Google take a second or more, and a still button reads as a missed click, so people pressed
// it again. On press: the label becomes "Opening Google…", a thin ring turns around the G, and
// the button locks against a second press. The state clears if the action returns without
// leaving (an error) or the page comes back from the browser's back/forward cache, so Back
// from Google never shows a button stuck on "Opening Google…".

export function GoogleSignInButton() {
  const { pending } = useFormStatus();
  const [busy, setBusy] = useState(false);
  const wasPending = useRef(false);

  // The action finished without navigating away (an error): give the button back.
  useEffect(() => {
    if (wasPending.current && !pending) setBusy(false);
    wasPending.current = pending;
  }, [pending]);

  // Back from Google restores this page from the bfcache with its old state.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const working = busy || pending;

  return (
    <>
      <button
        type="submit"
        aria-disabled={working}
        aria-busy={working}
        onClick={(e) => {
          if (working) e.preventDefault();
          else setBusy(true);
        }}
        data-working={working || undefined}
        className="group/google relative inline-flex h-12 w-full items-center justify-center gap-3 rounded-full bg-foreground px-5 text-[15px] font-medium text-background outline-none transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[working]:cursor-progress not-data-[working]:pointer-fine:hover:shadow-[0_10px_28px_-12px_color-mix(in_oklab,var(--foreground)_55%,transparent)] not-data-[working]:active:scale-[0.98] active:duration-100 motion-reduce:active:scale-100"
      >
        <span className="relative grid size-7 place-items-center rounded-full bg-white">
          <GoogleGlyph />
          {/* A thin arc that turns around the G while Google opens. Reduced motion: it fades in
            and out instead of turning. */}
          <svg
            aria-hidden
            viewBox="0 0 36 36"
            className="signin-ring pointer-events-none absolute -inset-1 size-9"
          >
            <circle
              cx="18"
              cy="18"
              r="16.5"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.18"
              strokeWidth="2"
            />
            <circle
              cx="18"
              cy="18"
              r="16.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="26 78"
            />
          </svg>
        </span>
        {/* key: the new label fades up in place rather than snapping. */}
        <span key={working ? "working" : "idle"} className="signin-label">
          {working ? "Opening Google…" : "Continue with Google"}
        </span>
      </button>
      <span role="status" className="sr-only">
        {working ? "Opening Google sign-in" : ""}
      </span>
    </>
  );
}

function GoogleGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden>
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.02-3.7H.96v2.34A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.98 10.72a5.4 5.4 0 0 1 0-3.44V4.94H.96a9 9 0 0 0 0 8.12l3.02-2.34z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.94l3.02 2.34C4.68 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  );
}
