import {redirect} from 'next/navigation';

// The old "one day's POs" step (Dec 9 first-glance plan, P3: Orders is one list now). Kept so saved
// links still land somewhere useful.
export default function Page() {
  redirect('/stock/orders');
}
