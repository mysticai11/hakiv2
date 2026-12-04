import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Minus, Plus, RotateCcw, Image as ImageIcon } from 'lucide-react';
import { feedback } from '../lib/feedback.js';
import { Sheet, Button, useSkin } from '../ui/index.js';

const VIEWPORT_SIZE = 240;
const EXPORT_SIZE = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

function clampOffsets(offsetX, offsetY, imgW, imgH, coverScale, zoom) {
  if (!imgW || !imgH) return { x: 0, y: 0 };
  const drawnW = imgW * coverScale * zoom;
  const drawnH = imgH * coverScale * zoom;
  const maxX = Math.max(0, (drawnW - VIEWPORT_SIZE) / 2);
  const maxY = Math.max(0, (drawnH - VIEWPORT_SIZE) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, offsetX)),
    y: Math.max(-maxY, Math.min(maxY, offsetY)),
  };
}

export default function AvatarCropSheet({
  isOpen,
  imageSrc,
  onClose,
  onSave,
  onPickAnother,
  onError,
}) {
  const { skin } = useSkin();
  const [imgState, setImgState] = useState(null); // { src, width, height, coverScale }
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const imgMeta = isOpen && imgState?.src === imageSrc ? imgState : null;

  const imgRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const onErrorRef = useRef(onError);
  const pointersRef = useRef(new Map());
  const gestureRef = useRef({
    mode: 'none', // 'pan' | 'pinch'
    startX: 0,
    startY: 0,
    origOffsetX: 0,
    origOffsetY: 0,
    startDist: 0,
    startZoom: 1,
    midDx: 0,
    midDy: 0,
  });

  useEffect(() => {
    onCloseRef.current = onClose;
    onErrorRef.current = onError;
  }, [onClose, onError]);

  useEffect(() => {
    if (!isOpen || !imageSrc) {
      imgRef.current = null;
      return undefined;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const w = img.naturalWidth || img.width || 1;
      const h = img.naturalHeight || img.height || 1;
      const coverScale = Math.max(VIEWPORT_SIZE / w, VIEWPORT_SIZE / h);
      imgRef.current = img;
      setImgState({ src: imageSrc, width: w, height: h, coverScale });
      setZoom(1);
      // Slight upward bias for portrait photos so faces sit naturally in frame
      const biasY = h > w ? Math.round(((h * coverScale) - VIEWPORT_SIZE) * 0.18) : 0;
      setOffset(clampOffsets(0, biasY, w, h, coverScale, 1));
    };
    img.onerror = () => {
      if (cancelled) return;
      onErrorRef.current?.('Could not load that image');
      onCloseRef.current?.();
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [isOpen, imageSrc]);

  const applyZoom = useCallback(
    (nextZoomRaw) => {
      if (!imgMeta) return;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoomRaw * 100) / 100));
      setZoom(nextZoom);
      setOffset((prev) => clampOffsets(prev.x, prev.y, imgMeta.width, imgMeta.height, imgMeta.coverScale, nextZoom));
    },
    [imgMeta]
  );

  const handleResetView = () => {
    if (!imgMeta) return;
    feedback.tap();
    setZoom(1);
    const biasY =
      imgMeta.height > imgMeta.width
        ? Math.round(((imgMeta.height * imgMeta.coverScale) - VIEWPORT_SIZE) * 0.18)
        : 0;
    setOffset(clampOffsets(0, biasY, imgMeta.width, imgMeta.height, imgMeta.coverScale, 1));
  };

  const handlePointerDown = (e) => {
    if (!imgMeta) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setIsDragging(true);

    if (pointersRef.current.size === 1) {
      gestureRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origOffsetX: offset.x,
        origOffsetY: offset.y,
        startDist: 0,
        startZoom: zoom,
        midDx: 0,
        midDy: 0,
      };
    } else if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      gestureRef.current = {
        mode: 'pinch',
        startX: (pts[0].x + pts[1].x) / 2,
        startY: (pts[0].y + pts[1].y) / 2,
        origOffsetX: offset.x,
        origOffsetY: offset.y,
        startDist: dist,
        startZoom: zoom,
        midDx: 0,
        midDy: 0,
      };
    }
  };

  const handlePointerMove = (e) => {
    if (!imgMeta || !pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestureRef.current;

    if (pointersRef.current.size >= 2 && g.mode === 'pinch') {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, g.startZoom * (dist / g.startDist)));
      const clamped = clampOffsets(
        g.origOffsetX + (midX - g.startX),
        g.origOffsetY + (midY - g.startY),
        imgMeta.width,
        imgMeta.height,
        imgMeta.coverScale,
        nextZoom
      );
      setZoom(nextZoom);
      setOffset(clamped);
      return;
    }

    if (pointersRef.current.size === 1 && g.mode === 'pan') {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      setOffset(
        clampOffsets(
          g.origOffsetX + dx,
          g.origOffsetY + dy,
          imgMeta.width,
          imgMeta.height,
          imgMeta.coverScale,
          zoom
        )
      );
    }
  };

  const handlePointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 1 && imgMeta) {
      const [pt] = Array.from(pointersRef.current.values());
      gestureRef.current = {
        mode: 'pan',
        startX: pt.x,
        startY: pt.y,
        origOffsetX: offset.x,
        origOffsetY: offset.y,
        startDist: 0,
        startZoom: zoom,
        midDx: 0,
        midDy: 0,
      };
    } else if (pointersRef.current.size === 0) {
      gestureRef.current.mode = 'none';
      setIsDragging(false);
    }
  };

  const handleConfirmSave = () => {
    if (!imgRef.current || !imgMeta) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = EXPORT_SIZE;
      canvas.height = EXPORT_SIZE;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const totalScale = imgMeta.coverScale * zoom;
      const drawnW = imgMeta.width * totalScale;
      const drawnH = imgMeta.height * totalScale;
      const ratio = EXPORT_SIZE / VIEWPORT_SIZE;

      const left = ((VIEWPORT_SIZE - drawnW) / 2 + offset.x) * ratio;
      const top = ((VIEWPORT_SIZE - drawnH) / 2 + offset.y) * ratio;

      ctx.drawImage(imgRef.current, left, top, drawnW * ratio, drawnH * ratio);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      feedback.success();
      onSave?.(dataUrl);
    } catch {
      onError?.('Failed to crop image');
    }
  };

  const drawnW = imgMeta ? imgMeta.width * imgMeta.coverScale * zoom : VIEWPORT_SIZE;
  const drawnH = imgMeta ? imgMeta.height * imgMeta.coverScale * zoom : VIEWPORT_SIZE;

  return (
    <Sheet isOpen={isOpen} onClose={onClose} title="Adjust profile photo">
      <div className="space-y-4">
        <p className="text-caption text-text-2 text-center">
          Drag to reposition · Pinch or slide to zoom
        </p>

        {/* Square-with-rounded-corners Crop Frame */}
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-60 h-60 rounded-md overflow-hidden relative touch-none select-none bg-surface-2 border border-line-strong cursor-grab active:cursor-grabbing"
          >
            {imageSrc && imgMeta && (
              <img
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  width: `${drawnW}px`,
                  height: `${drawnH}px`,
                  maxWidth: 'none',
                  left: '50%',
                  top: '50%',
                  transform: `translate3d(${-drawnW / 2 + offset.x}px, ${-drawnH / 2 + offset.y}px, 0)`,
                }}
                className="absolute pointer-events-none select-none"
              />
            )}

            {/* Rule-of-thirds alignment grid while dragging */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 transition-opacity duration-fast ${
                isDragging ? 'opacity-100' : 'opacity-40'
              }`}
            >
              <span className="absolute left-1/3 top-0 bottom-0 border-l border-line-strong" />
              <span className="absolute left-2/3 top-0 bottom-0 border-l border-line-strong" />
              <span className="absolute top-1/3 left-0 right-0 border-t border-line-strong" />
              <span className="absolute top-2/3 left-0 right-0 border-t border-line-strong" />
            </div>
          </div>
        </div>

        {/* Zoom Stepper & Slider */}
        <div className="flex items-center gap-2 px-1">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => {
              feedback.tap();
              applyZoom(zoom - 0.15);
            }}
            className="w-11 h-11 rounded-md ui-keycap flex items-center justify-center text-text-1 shrink-0"
          >
            <Minus size={15} strokeWidth={skin.iconStroke} />
          </button>

          <input
            type="range"
            aria-label="Photo zoom"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.05}
            value={zoom}
            onChange={(e) => applyZoom(Number(e.target.value))}
            className="flex-1 accent-[var(--ember)] cursor-pointer"
          />

          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => {
              feedback.tap();
              applyZoom(zoom + 0.15);
            }}
            className="w-11 h-11 rounded-md ui-keycap flex items-center justify-center text-text-1 shrink-0"
          >
            <Plus size={15} strokeWidth={skin.iconStroke} />
          </button>

          <span className="font-clock text-caption text-text-2 w-10 text-right shrink-0">
            {zoom.toFixed(1)}×
          </span>

          <button
            type="button"
            aria-label="Reset photo framing"
            onClick={handleResetView}
            className="w-11 h-11 rounded-md bg-surface-2 border border-line flex items-center justify-center text-text-2 hover:text-text-1 ui-press shrink-0"
          >
            <RotateCcw size={14} strokeWidth={skin.iconStroke} />
          </button>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2 pt-1">
          {onPickAnother && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              icon={<ImageIcon size={15} strokeWidth={skin.iconStroke} />}
              onClick={() => {
                feedback.tap();
                onPickAnother();
              }}
              className="shrink-0"
            >
              Replace
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            disabled={!imgMeta}
            onClick={handleConfirmSave}
          >
            Save photo
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
