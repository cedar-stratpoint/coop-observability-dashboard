'use client';

import {useMemo, useState} from 'react';
import {closestStoreCodes, suggestStore} from '@/src/store-suggest';
import type {StoreOption} from '@/src/goldline-data';
import {SearchableSelect} from '@/components/analyst/searchable-select';
import {cn} from '@/lib/utils';

// Store picker for an inventory count: a searchable list of the company's stores
// ("1 · CUBAO"), with "Other store code…" for a store that isn't listed yet — so an
// upload is never blocked on the store list. A code that came from page 1's printed
// header (or an old upload) and isn't in the list opens in "other" mode with it filled.

const OTHER = '__other__';

// Closest stores first (Nov 29, like the BA picker): when the code on the field isn't a known store
// ("851"), the known codes one digit off ("850", "852") and the store whose name matches what the
// form wrote lead the list; typing a code or a name offers the same.

export function StoreCodeField({
  value,
  onChange,
  stores,
  disabled,
  className,
  fill = false,
  readName = null,
}: {
  value: string;
  onChange: (code: string) => void;
  stores: StoreOption[];
  disabled?: boolean;
  className?: string;
  /** Fill the width it is given (a form grid cell), at the grid's taller field height. */
  fill?: boolean;
  /** The store name written on the form, if read: its match leads the list. */
  readName?: string | null;
}) {
  const listed = stores.some((s) => s.code === value);
  const [other, setOther] = useState(Boolean(value) && !listed);
  const showOther = other || (Boolean(value) && !listed);
  const label = (code: string) => {
    const st = stores.find((x) => x.code === code);
    return st ? `${st.code} · ${st.name}` : code;
  };
  const options = useMemo(() => {
    const named = suggestStore(readName, stores);
    const lead = [
      ...(!listed ? closestStoreCodes(value, stores) : []).map((c) => ({value: c, label: label(c), hint: 'closest match'})),
      ...(named && named !== value && !(!listed && closestStoreCodes(value, stores).includes(named)) ? [{value: named, label: label(named), hint: 'name on the form'}] : []),
    ];
    return [
      ...lead,
      ...stores.filter((st) => !lead.some((l) => l.value === st.code)).map((st) => ({value: st.code, label: `${st.code} · ${st.name}`})),
      {value: OTHER, label: 'Other store code…', hint: 'not in the list yet', short: 'Other'},
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- label reads stores
  }, [stores, value, listed, readName]);
  const suggest = (q: string) => {
    const codes = /^\d+$/.test(q.trim()) ? closestStoreCodes(q, stores) : [suggestStore(q, stores)].filter((c): c is string => Boolean(c));
    return codes.map((c) => ({value: c, label: label(c), hint: 'closest match'}));
  };

  return (
    <div className={cn('flex items-center gap-2', fill ? 'w-full' : 'flex-wrap', className)}>
      <div className={cn(fill ? 'min-w-0 flex-1' : 'w-56', disabled && 'pointer-events-none opacity-60')}>
        <SearchableSelect
          ariaLabel="Store"
          value={showOther ? OTHER : value}
          placeholder={stores.length ? 'Choose a store…' : 'No stores listed yet'}
          onChange={(v) => {
            if (v === OTHER) {
              setOther(true);
              if (listed) onChange('');
              return;
            }
            setOther(false);
            onChange(v);
          }}
          options={options}
          suggest={suggest}
          className={fill ? 'h-10' : 'h-9'}
        />
      </div>
      {showOther && (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          autoFocus={other && !value}
          aria-label="Store code"
          placeholder="Store code"
          className={cn(
            'border border-border bg-background text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60',
            fill ? 'h-10 w-32 rounded-lg px-3' : 'h-9 w-28 rounded-md px-2.5',
          )}
        />
      )}
    </div>
  );
}
