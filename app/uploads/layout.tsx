import type {ReactNode} from 'react';
import {CommitHandoffHost} from '@/components/analyst/commit-handoff';
import {ScanFiledHost} from '@/components/analyst/scan-filed';

// Only here so the "committed, opening the next page" card (CommitHandoffHost) survives the
// navigation from one page review to the next; it renders nothing until a commit starts one.
export default function UploadsLayout({children}: {children: ReactNode}) {
  return (
    <>
      {children}
      <CommitHandoffHost />
      <ScanFiledHost />
    </>
  );
}
