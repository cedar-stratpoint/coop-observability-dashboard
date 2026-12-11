'use client';

import {Children, Fragment, isValidElement, type ChangeEvent, type ComponentProps, type ReactNode} from 'react';
import {Select} from '@base-ui/react/select';
import {Check, ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';
import {FILTER_POPUP} from '@/components/ui/filter-select';

// The app's dropdown (owner QA, Nov 30: "use our own styled one instead of the browser default").
// Same API as a <select> (value, onChange(e) with e.target.value, <option> children), so every
// call site keeps working, but the list is Coop's own popup: themed, scales in from the field,
// a check on the chosen row, keyboard and typeahead from Base UI. The field reserves the width of
// its longest option, like a native select, so it never changes size as the choice changes.

type Opt = {value: string; label: string; disabled: boolean};

function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{children?: ReactNode}>(node)) return textOf(node.props.children);
  return '';
}

function readOptions(children: ReactNode, out: Opt[] = []): Opt[] {
  Children.forEach(children, (child) => {
    if (!isValidElement<{value?: string | number; children?: ReactNode; disabled?: boolean}>(child)) return;
    if (child.type === 'option') {
      const label = textOf(child.props.children);
      out.push({value: String(child.props.value ?? label), label, disabled: Boolean(child.props.disabled)});
    } else if (child.type === Fragment || child.type === 'optgroup') {
      readOptions(child.props.children, out);
    }
  });
  return out;
}

const FIELD = cn(
  'group inline-grid h-8 w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background pr-2 pl-2.5 text-left text-sm text-foreground outline-none select-none',
  'transition-[border-color,background-color,box-shadow,transform] duration-150 ease-out',
  'pointer-fine:hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.985] motion-reduce:active:scale-100',
  'data-[popup-open]:border-foreground/30 data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
);

export function NativeSelect({
  className,
  wrapperClassName,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  id,
  title,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: ComponentProps<'select'> & {wrapperClassName?: string}) {
  const opts = readOptions(children);
  const current = String(value ?? defaultValue ?? opts[0]?.value ?? '');
  const longest = opts.reduce((a, o) => (o.label.length > a.length ? o.label : a), '');
  const emit = (next: string) =>
    onChange?.({target: {value: next}, currentTarget: {value: next}} as unknown as ChangeEvent<HTMLSelectElement>);

  return (
    <Select.Root
      items={opts.map((o) => ({value: o.value, label: o.label}))}
      value={current}
      onValueChange={(v) => v != null && String(v) !== current && emit(String(v))}
      disabled={disabled}
    >
      <span className={cn('relative inline-flex min-w-0', wrapperClassName)}>
        <Select.Trigger id={id} title={title} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} className={cn(FIELD, className)}>
          {/* The longest option holds the width; the chosen one shows on top of it. */}
          <span className="grid min-w-0">
            <span aria-hidden className="invisible col-start-1 row-start-1 truncate">
              {longest}
            </span>
            <Select.Value className="col-start-1 row-start-1 truncate" />
          </span>
          <ChevronDown
            aria-hidden
            className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-data-[popup-open]:rotate-180"
          />
        </Select.Trigger>
      </span>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} side="bottom" align="start" sideOffset={6} collisionPadding={12} className="z-50 outline-none select-none">
          <Select.Popup className={cn(FILTER_POPUP, 'min-w-[max(var(--anchor-width),10rem)]')}>
            <Select.List className="max-h-[min(22rem,var(--available-height))] overflow-y-auto overscroll-contain">
              {opts.map((o) => (
                <Select.Item
                  key={o.value}
                  value={o.value}
                  disabled={o.disabled}
                  className={cn(
                    'grid cursor-default grid-cols-[1rem_minmax(0,1fr)] items-center gap-2 rounded-lg py-1.5 pr-3 pl-2 text-sm outline-none select-none',
                    'text-foreground/85 transition-colors duration-100 data-[highlighted]:bg-muted data-[highlighted]:text-foreground data-[selected]:font-medium data-[selected]:text-foreground data-[disabled]:opacity-45',
                  )}
                >
                  <Select.ItemIndicator className="flex">
                    <Check aria-hidden className="size-3.5 text-primary" />
                  </Select.ItemIndicator>
                  <Select.ItemText className="col-start-2 truncate tabular-nums">{o.label}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
