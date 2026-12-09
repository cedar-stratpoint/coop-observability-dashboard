'use client';

import {useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Menu} from '@base-ui/react/menu';
import {ChevronRight, LogOut, Pencil, Settings} from 'lucide-react';
import {cn} from '@/lib/utils';
import {Avatar} from './avatar';
import {useProfile} from './profile-context';
import {ThemeSwitch} from './theme-switch';

// The avatar menu (owner ask, Dec 10): who you are (click to edit your profile),
// the theme, Settings just above Sign out, then Sign out. Opens from the avatar
// with a short scale + fade from its corner; Settings is prefetched when the menu
// opens so the page is ready by the time it's clicked.

const ITEM =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-foreground outline-none select-none transition-[background-color,transform] duration-150 data-[highlighted]:bg-muted active:scale-[0.99]';

export function AccountMenu({onSignOut}: {onSignOut: () => void}) {
  const {me, name} = useProfile();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);

  return (
    <Menu.Root
      onOpenChange={(open) => {
        if (open) {
          setErr(null);
          router.prefetch('/settings');
        }
      }}
    >
      <Menu.Trigger
        aria-label={`Account: ${name}`}
        className="group rounded-full outline-none transition-[box-shadow,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.96] pointer-fine:hover:ring-2 pointer-fine:hover:ring-primary/25 data-[popup-open]:ring-2 data-[popup-open]:ring-primary/40"
      >
        <Avatar src={me.avatar} name={name} size={32} tone="me" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={10} className="z-50 outline-none">
          <Menu.Popup
            className={cn(
              'w-72 origin-[var(--transform-origin)] overflow-hidden rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none',
              'transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]',
              'data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[ending-style]:duration-100',
            )}
          >
            {/* Who you are: the whole row opens Settings → Profile. */}
            <Menu.LinkItem
              render={<Link href="/settings#profile" />}
              closeOnClick
              className="group/me flex items-center gap-3 rounded-xl px-2.5 py-2.5 outline-none transition-colors duration-150 data-[highlighted]:bg-muted"
            >
              <Avatar src={me.avatar} name={name} size={40} tone="me" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[14px] font-semibold leading-snug text-foreground">{name}</span>
                {me.email && <span className="truncate text-[12px] text-muted-foreground" title={me.email}>{me.email}</span>}
              </span>
              <span
                aria-hidden
                className="flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground opacity-0 ring-1 ring-border transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] translate-x-1 group-data-[highlighted]/me:translate-x-0 group-data-[highlighted]/me:opacity-100"
              >
                <Pencil className="size-3" /> Edit
              </span>
            </Menu.LinkItem>

            <div className="my-1.5 h-px bg-border" role="separator" />

            <div className="flex flex-col gap-1.5 px-2.5 pt-1 pb-2">
              <span className="text-[11px] font-medium text-muted-foreground">Theme</span>
              <ThemeSwitch inMenu onError={setErr} />
              {err && <span className="text-[11px] text-[var(--status-warn)]">{err}</span>}
            </div>

            <div className="my-1.5 h-px bg-border" role="separator" />

            <Menu.LinkItem render={<Link href="/settings" />} closeOnClick className={ITEM}>
              <Settings className="size-4 text-muted-foreground" aria-hidden />
              <span className="flex-1">Settings</span>
              <ChevronRight className="size-3.5 text-muted-foreground/70" aria-hidden />
            </Menu.LinkItem>
            <Menu.Item onClick={onSignOut} className={ITEM}>
              <LogOut className="size-4 text-muted-foreground" aria-hidden />
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
