import {NextResponse} from 'next/server';
import {auth} from '@/auth';
import {devAuthEnabled} from '@/src/dev-auth';

// Protect every page. Excludes: all API routes (the chat route guards itself
// with auth() so a fetch gets a 401 not an HTML redirect), the sign-in page,
// Next internals, static files, and the PWA metadata assets (manifest + icons)
// — a manifest that 302s to /signin isn't installable, and browsers fetch icons
// without credentials. These carry no secrets (app name, colours, brand tiles).
// Also the files in public/ the pages load: pdf.js's worker (the review page's scan viewer) and
// the blank form-version pictures. Behind this middleware, the prebuilt GitLab deploys served
// them as the HTML 404 page, so every scan fell back to "Showing the plain file" and Try again
// could never help (Dec 15, Justin's first session). Neither holds data.
//
// Local dev with DEV_AUTH_BYPASS lets every request through (no sign-in gate);
// everywhere else NextAuth's middleware protects pages. The bypass can't reach
// a deployment — see src/dev-auth.ts.
export default devAuthEnabled() ? () => NextResponse.next() : auth;

export const config = {
  matcher: ['/((?!api|signin|_next/static|_next/image|favicon.ico|manifest.webmanifest|pwa-icon|apple-icon|icon.svg|sw.js|pdf.worker.min.mjs|form-versions/).*)'],
};
