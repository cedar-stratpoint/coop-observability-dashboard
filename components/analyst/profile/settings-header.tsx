'use client';

import {Settings} from 'lucide-react';
import {PageHeader} from '@/components/analyst/page-header';

// Settings' title, in the shared PageHeader every page uses (owner, Dec 10: use the whole page).
// A client wrapper because PageHeader takes the icon component itself.
export function SettingsHeader() {
  return <PageHeader icon={Settings} title="Settings" subtitle="Your profile, how Coop looks, and where you land." />;
}
