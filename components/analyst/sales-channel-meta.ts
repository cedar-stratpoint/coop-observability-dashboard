// The four sales channels' names, icons and accent colours, shared by the week view's blocks (chart, ads line, products, actions).
import type {ComponentType, CSSProperties} from 'react';
import {Globe, Store} from 'lucide-react';
import {ShopeeIcon, LazadaIcon} from './brand-icons';
import type {WeekChannel} from '../../src/sales-week-totals';

export type ChannelMeta = {key: WeekChannel; label: string; icon: ComponentType<{className?: string; style?: CSSProperties}>; accent: string};

export const CHANNEL_META: Record<WeekChannel, ChannelMeta> = {
  shopee: {key: 'shopee', label: 'Shopee', icon: ShopeeIcon, accent: '#ee4d2d'},
  lazada: {key: 'lazada', label: 'Lazada', icon: LazadaIcon, accent: '#2f6bd4'},
  website: {key: 'website', label: 'Website', icon: Globe, accent: 'var(--primary)'},
  offline: {key: 'offline', label: 'Offline', icon: Store, accent: '#c9873f'},
};

/** "₱12,345", a minus before the ₱ (Offline Net after event costs can be below zero). */
export const peso = (n: number) => `${n < 0 ? '−' : ''}₱${Math.round(Math.abs(n)).toLocaleString('en-PH')}`;
