import {notFound} from 'next/navigation';
import {getProductDetail} from '@/src/pos-product-detail';
import {getBoxmeSkuDetail} from '@/src/boxme-inventory-data';
import {ProductDetailView} from '@/components/analyst/product-detail';
import {BoxmeSkuCard} from '@/components/analyst/boxme-sku-card';
import {getLocationStock} from '@/src/pos-location-data';
import {getStockPlaces} from '@/src/pos-event-stock-data';
import {eventStockLines} from '@/src/pos-event-stock';

export const dynamic = 'force-dynamic';

export default async function Page(props: {params: Promise<{sku: string}>; searchParams: Promise<{channel?: string}>}) {
  const [params, searchParams] = await Promise.all([props.params, props.searchParams]);
  const sku = decodeURIComponent(params.sku);
  const [detail, boxme, locations, places] = await Promise.all([
    getProductDetail(sku), getBoxmeSkuDetail(sku).catch(() => null),
    getLocationStock().catch(() => []), getStockPlaces().catch(() => []),
  ]);
  if (!detail) notFound();
  // The Stock card's hover: Office, then this product's count at each event (owner, Dec 14).
  const loc = locations.find((l) => l.product_id === sku);
  const placeStock = loc ? {office: loc.office, event: loc.event, pools: loc.pools, lines: eventStockLines(loc.pools, loc.event, places)} : null;
  const fromOnline = searchParams.channel === 'online' || searchParams.channel === 'boxme';
  return (
    <ProductDetailView detail={detail} placeStock={placeStock} places={places} backHref={fromOnline ? '/inventory?channel=online' : '/inventory'}
      boxme={<BoxmeSkuCard detail={boxme} />} boxmeFirst={fromOnline} />
  );
}
