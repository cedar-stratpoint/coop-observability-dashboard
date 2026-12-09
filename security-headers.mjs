// Response headers for every route (next.config.mjs `headers()`). A deliberately SMALL Content-Security-Policy: only the
// directives below, so nothing the app already does (inline scripts and styles Next emits, Google sign-in, the service worker,
// Recharts) can break. `default-src` / `script-src` are NOT set on purpose; tightening them needs nonces (see
// node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md) and is a separate piece of work.
//  - img-src: same-origin, data: and blob:, plus exactly https://cdn.shopify.com (RET-20: the PawSport pet photo, a Shopify Files
//    upload, drawn only by components/analyst/pawsport-dialog.tsx; src/pawsport.ts drops any photo URL on another host). No
//    wildcard host. `session.user.image` (Google) is never drawn: profile photos (Dec 10) are served
//    same-origin from /api/avatar/<key>, and the crop step previews a local blob: URL, so img-src stays as it is. This is the second wall behind chat-markdown.tsx
//    dropping markdown images: a model-written image URL on any other host would be blocked here too.
//  - object-src 'none': no plugins. base-uri 'self': no <base> hijack. frame-ancestors 'none': never framed (clickjacking).
export const CSP_DIRECTIVES = ["img-src 'self' data: blob: https://cdn.shopify.com", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'"];

export const CSP_VALUE = CSP_DIRECTIVES.join('; ');

export const securityHeaders = [{key: 'Content-Security-Policy', value: CSP_VALUE}];

/** The shape next.config.mjs `headers()` returns: the same headers on every path. */
export const headerRules = () => [{source: '/:path*', headers: securityHeaders}];
