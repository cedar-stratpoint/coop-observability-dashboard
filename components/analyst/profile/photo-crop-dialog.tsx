'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {Minus, Plus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import {AVATAR_MAX_BYTES, AVATAR_PX} from '@/src/profile-rules';

// Settings → Profile → a new photo. A round frame over the picture: drag it 1:1
// to place, zoom with the slider, the wheel or +/−, arrow keys nudge. Save crops
// in the browser to a 512px square (WebP, or JPEG where the browser can't make
// WebP: Safari), so the server only ever stores a small, clean file.

const STAGE = 288;
const MAX_ZOOM = 4;

type Img = {el: HTMLImageElement; w: number; h: number; url: string};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

async function encode(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const as = (type: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  let b = await as('image/webp', 0.86);
  if (!b || b.type !== 'image/webp') b = await as('image/jpeg', 0.88);
  if (b && b.size > AVATAR_MAX_BYTES) b = await as(b.type, 0.7);
  return b;
}

export function PhotoCropDialog({file, onCancel, onSave}: {file: File; onCancel: () => void; onSave: (photo: Blob, preview: string) => void}) {
  const {closing, close} = useModalExit(onCancel);
  const [img, setImg] = useState<Img | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({x: 0, y: 0});
  const [busy, setBusy] = useState(false);
  const drag = useRef<{id: number; x: number; y: number; px: number; py: number} | null>(null);

  useEffect(() => {
    let live = true;
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => {
      if (!live) return;
      setError(null);
      setImg({el, w: el.naturalWidth, h: el.naturalHeight, url});
    };
    el.onerror = () => live && setError('Coop can’t open that file. Try a JPG or PNG (iPhone photos: share as JPG first).');
    el.src = url;
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Smallest scale that still fills the round frame; zoom multiplies it.
  const base = img ? STAGE / Math.min(img.w, img.h) : 1;
  const k = base * zoom;
  const limit = useCallback(
    (p: {x: number; y: number}, z = zoom) => {
      if (!img) return p;
      const kk = base * z;
      return {x: clamp(p.x, -(img.w * kk - STAGE) / 2, (img.w * kk - STAGE) / 2), y: clamp(p.y, -(img.h * kk - STAGE) / 2, (img.h * kk - STAGE) / 2)};
    },
    [img, base, zoom],
  );
  const zoomTo = (z: number) => {
    const next = clamp(z, 1, MAX_ZOOM);
    setZoom(next);
    setPos((p) => limit(p, next));
  };

  async function save() {
    if (!img || busy) return;
    setBusy(true);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) return setError('This browser can’t crop photos. Try another browser.');
    ctx.imageSmoothingQuality = 'high';
    const side = STAGE / k;
    const sx = (img.w * k) / 2 - STAGE / 2 - pos.x;
    const sy = (img.h * k) / 2 - STAGE / 2 - pos.y;
    ctx.drawImage(img.el, sx / k, sy / k, side, side, 0, 0, AVATAR_PX, AVATAR_PX);
    const blob = await encode(canvas);
    if (!blob) {
      setBusy(false);
      return setError('Couldn’t prepare that photo. Try another one.');
    }
    onSave(blob, URL.createObjectURL(blob));
  }

  return (
    <ModalShell closing={closing} onBackdropClick={close} backdropLabel="Cancel" labelledBy="crop-title" panelClassName="w-full max-w-sm rounded-2xl border bg-popover p-5 shadow-xl">
      <div
        className="flex flex-col gap-4"
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
        }}
      >
        <div className="flex flex-col gap-0.5">
          <h2 id="crop-title" className="font-heading text-base font-semibold">
            Position your photo
          </h2>
          <p className="text-[13px] text-muted-foreground">Drag to move it. Zoom to fill the circle.</p>
        </div>

        <div
          tabIndex={0}
          role="application"
          aria-label="Photo position. Arrow keys move it, plus and minus zoom."
          className="relative mx-auto touch-none overflow-hidden rounded-xl bg-muted outline-none select-none focus-visible:ring-2 focus-visible:ring-ring cursor-grab active:cursor-grabbing"
          style={{width: STAGE, height: STAGE}}
          onPointerDown={(e) => {
            if (!img) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {id: e.pointerId, x: e.clientX, y: e.clientY, px: pos.x, py: pos.y};
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            setPos(limit({x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y}));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onWheel={(e) => zoomTo(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 24 : 6;
            const moves: Record<string, [number, number]> = {ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]};
            if (moves[e.key]) {
              e.preventDefault();
              setPos((p) => limit({x: p.x + moves[e.key][0], y: p.y + moves[e.key][1]}));
            } else if (e.key === '+' || e.key === '=') zoomTo(zoom + 0.2);
            else if (e.key === '-') zoomTo(zoom - 0.2);
          }}
        >
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL being cropped
            <img
              src={img.url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute top-1/2 left-1/2 max-w-none animate-in fade-in-0 duration-200 motion-reduce:animate-none"
              style={{width: img.w * k, height: img.h * k, transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`}}
            />
          ) : (
            !error && <span className="skel-bone absolute inset-0" aria-hidden />
          )}
          {/* The frame: everything outside the circle dims. */}
          <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(0_0_0/0.5)] ring-2 ring-white/80" />
        </div>

        <div className="flex items-center gap-3 px-1">
          <button type="button" aria-label="Zoom out" onClick={() => zoomTo(zoom - 0.25)} className="rounded-md p-1 text-muted-foreground transition-[color,transform] hover:text-foreground active:scale-[0.94]">
            <Minus className="size-4" />
          </button>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => zoomTo(Number(e.target.value))}
            aria-label="Zoom"
            className="zoom-range h-1.5 flex-1"
            disabled={!img}
          />
          <button type="button" aria-label="Zoom in" onClick={() => zoomTo(zoom + 0.25)} className="rounded-md p-1 text-muted-foreground transition-[color,transform] hover:text-foreground active:scale-[0.94]">
            <Plus className="size-4" />
          </button>
        </div>

        {error && <p className="text-[13px] text-[var(--status-warn)]">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!img || busy}>
            {busy ? 'Preparing…' : 'Save photo'}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}
