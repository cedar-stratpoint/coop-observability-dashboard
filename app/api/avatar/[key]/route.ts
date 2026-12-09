import {getSession} from '@/src/active-context';
import type {Membership} from '@/src/company';
import {avatarFor} from '@/src/profile';
import {avatarTypeOf} from '@/src/profile-rules';

// A profile photo, for the signed-in person or a teammate in the same company
// (owner decision, Dec 10). Served from our own origin so the CSP keeps img-src
// 'self'. Each upload gets a fresh random key, so a hit can be cached for good.
// Unknown key and "not your teammate" both answer 404, so keys can't be probed.
export async function GET(_req: Request, {params}: {params: Promise<{key: string}>}) {
  const {key} = await params;
  const session = await getSession();
  const email = session?.user?.email;
  if (!email) return new Response('Sign in first.', {status: 401});
  const memberships = (session as {memberships?: Membership[]}).memberships ?? [];
  const file = await avatarFor(key, email, memberships);
  if (!file) return new Response('Not found.', {status: 404});
  return new Response(file, {
    headers: {
      'content-type': avatarTypeOf(key),
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
