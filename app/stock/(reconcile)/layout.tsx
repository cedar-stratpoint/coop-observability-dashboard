import type {ReactNode} from 'react';
import {ReconFrame} from '@/components/analyst/recon-frame';

// Reconcile's three views (By store, By product, the PO form) share one frame: the title and
// the view switcher stay mounted while the view below changes. A route group, so the URLs
// (/stock/audit, /stock/audit/products, /stock/po-form) are unchanged.
export default function ReconcileLayout({children}: {children: ReactNode}) {
  return <ReconFrame>{children}</ReconFrame>;
}
