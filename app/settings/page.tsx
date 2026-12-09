import {getActiveContext, getNavContext, getSession} from '@/src/active-context';
import {shouldRedirectFromZoomy} from '@/src/company-nav';
import {fetchViewPrefs} from '@/src/company';
import {StartViewSettings} from '@/components/analyst/start-view-settings';
import {PreferencesForm} from '@/components/analyst/settings/preferences-form';
import {ProfileSettings, SectionHead} from '@/components/analyst/profile/profile-settings';

export const dynamic = 'force-dynamic';

// Settings, opened from the avatar menu (owner ask, Dec 10). Open to everyone now:
//  • Profile and Appearance: every person (photo, display name, theme).
//  • Starting view: only for people who hold more than one view.
//  • Zoomy's digest preferences: only in the Zoomy view (they're Zoomy-specific).
// The profile itself comes from the shell's ProfileProvider, already loaded.
export default async function Page() {
  const [ctx, nav, session] = await Promise.all([getActiveContext(), getNavContext(), getSession()]);
  const zoomy = !shouldRedirectFromZoomy(ctx);
  const views = nav?.views ?? [];
  const multi = views.length > 1;
  const prefs = multi ? await fetchViewPrefs(session?.user?.email) : null;
  const companies = [...new Set(views.filter((v) => v.companyId).map((v) => v.name))].sort();
  const coopAdmin = views.some((v) => !v.companyId);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-8 md:px-6 md:py-10">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Your profile, how Coop looks, and where you land.</p>
      </header>

      <ProfileSettings companies={companies} coopAdmin={coopAdmin} />

      {multi && nav && (
        <section id="starting-view" className="scroll-mt-24">
          <SectionHead title="Starting view" note="Where you land each time you sign in. You can still switch any time from the menu at the top." />
          <StartViewSettings views={nav.views} defaultView={prefs?.defaultView ?? null} lastView={prefs?.lastView ?? null} />
        </section>
      )}

      {zoomy && (
        <section id="digest" className="scroll-mt-24">
          <SectionHead title="Weekly digest" note="What the Zoomy digest leads with and when it arrives. Saved in this browser for now." />
          <PreferencesForm />
        </section>
      )}
    </div>
  );
}
