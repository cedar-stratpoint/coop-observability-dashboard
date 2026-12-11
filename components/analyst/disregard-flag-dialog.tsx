'use client';

// Disregard a BA flag (owner QA, Dec 1: "ensure there will be a confirmation modal for this to
// avoid accidental clicks"). Says what changes with real numbers (the BA's points and tag before
// and after) and asks why, since it overrides Coop's check. Escape, the backdrop and Cancel close it.

import {useEffect, useId, useRef, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import {Button} from '@/components/ui/button';

export type DisregardSummary = {
  cause: string;
  product: string;
  where: string;
  ba: string;
  before: {points: number; tag: string};
  after: {points: number; tag: string};
};

const pts = (k: number) => `${k} ${k === 1 ? 'point' : 'points'}`;

export function DisregardFlagDialog({summary, onConfirm, onClose: rawClose}: {summary: DisregardSummary; onConfirm: (reason: string) => Promise<string | null>; onClose: () => void}) {
  const {closing, close} = useModalExit(rawClose);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, close]);

  const confirm = async () => {
    if (!reason.trim() || busy) return;
    setBusy(true);
    setError(null);
    const err = await onConfirm(reason.trim());
    setBusy(false);
    if (err) return setError(err);
    close();
  };

  const tagChanges = summary.before.tag !== summary.after.tag;
  return (
    <ModalShell closing={closing} onBackdropClick={() => !busy && close()} labelledBy={titleId} panelClassName="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-border bg-popover p-5 shadow-lg">
      <div className="flex flex-col gap-1.5">
        <h2 id={titleId} className="font-heading text-lg font-semibold tracking-tight">
          Disregard this flag?
        </h2>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{summary.cause}</span> on {summary.product} · {summary.where}
        </p>
      </div>

      <div className="flex flex-col gap-1.5 rounded-lg bg-muted/50 px-3.5 py-3 text-sm">
        <p>It stops counting against {summary.ba}:</p>
        <p className="flex flex-wrap items-center gap-2 tabular-nums">
          <span>
            {pts(summary.before.points)} · {summary.before.tag}
          </span>
          <ArrowRight aria-hidden className="size-3.5 text-muted-foreground" />
          <span className="font-medium">
            {pts(summary.after.points)} · {summary.after.tag}
          </span>
        </p>
        {!tagChanges && <p className="text-xs text-muted-foreground">The tag stays {summary.before.tag}.</p>}
      </div>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Why?</span>
        <textarea
          ref={box}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void confirm();
          }}
          maxLength={500}
          rows={3}
          placeholder="What you found, e.g. Sold out, confirmed with the store"
          className="w-full resize-y rounded-md border border-border bg-background px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
        />
        <span className="text-xs text-muted-foreground">Kept with the flag. You can count it again later.</span>
      </label>

      {error && (
        <p role="alert" className="text-sm" style={{color: 'var(--status-crit)'}}>
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button size="sm" variant="destructive" disabled={busy || !reason.trim()} onClick={() => void confirm()}>
          {busy ? 'Disregarding…' : 'Disregard flag'}
        </Button>
      </div>
    </ModalShell>
  );
}
