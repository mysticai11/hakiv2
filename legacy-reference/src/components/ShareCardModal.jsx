import React, { useState, useEffect, useRef } from 'react';
import { Download, Share2, ImagePlus, X } from 'lucide-react';
import { Sheet, SegmentedControl, Button, useSkin } from '../ui/index.js';
import { renderShareCardToCanvas, renderRecapShareCardToCanvas, getRecapWorkouts } from '../data/shareCard.js';
import { store } from '../data/store.js';
import { nativeBridge } from '../data/native.js';
import { feedback } from '../lib/feedback.js';

const RECAP_PERIOD_OPTIONS = [
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
];

const FORMAT_OPTIONS = [
  { id: 'feed', label: '4:5' },
  { id: 'story', label: '9:16' },
];

const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

const PHOTO_LAYOUT_OPTIONS = [
  { id: 'full', label: 'Full' },
  { id: 'framed', label: 'Framed' },
];

export default function ShareCardModal({
  isOpen,
  onClose,
  session,
  workout,
  recapMode = null, // null | 'week' | 'month'
  recapMonthPrefix = null,
  workouts = [],
  onToast,
}) {
  const { skin } = useSkin();
  const activeWorkout = session || workout;
  const isRecap = Boolean(recapMode && !activeWorkout);
  const workingSetsCount = (activeWorkout?.exercises || []).reduce(
    (sum, ex) => sum + (ex.sets || []).filter((s) => s.isCompleted !== false && s.setType !== 'warmup').length,
    0
  );

  const [recapPeriod, setRecapPeriod] = useState(recapMode === 'month' ? 'month' : 'week');
  const [photoLayout, setPhotoLayout] = useState('full'); // 'full' | 'framed'
  const [format, setFormat] = useState('feed'); // 'feed' | 'story'
  const [posterTheme, setPosterTheme] = useState(store.theme);
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  const style = !isRecap && customPhotoUrl ? 'photo' : 'editorial';
  const effectiveMonthPrefix = recapPeriod === 'month' ? recapMonthPrefix : null;
  const recapMatches = isRecap
    ? getRecapWorkouts(workouts, { period: recapPeriod, monthPrefix: effectiveMonthPrefix })
    : { workouts: [], rangeLabel: '' };
  const canShare = isRecap
    ? recapMatches.workouts.length > 0
    : Boolean(activeWorkout && workingSetsCount > 0);

  const openSyncKey = isOpen && (activeWorkout || isRecap)
    ? `${isRecap ? `recap:${recapMode}:${recapMonthPrefix || ''}` : `${activeWorkout.id || ''}:${activeWorkout.dateKey || ''}:${workingSetsCount}`}:${store.theme}`
    : null;
  const [prevOpenSyncKey, setPrevOpenSyncKey] = useState(openSyncKey);
  if (openSyncKey !== null && openSyncKey !== prevOpenSyncKey) {
    setPrevOpenSyncKey(openSyncKey);
    setPosterTheme(store.theme);
    setPhotoLayout('full');
    setCustomPhotoUrl('');
    setPreviewUrl('');
    if (recapMode) setRecapPeriod(recapMode === 'month' ? 'month' : 'week');
  } else if (openSyncKey === null && prevOpenSyncKey !== null) {
    setPrevOpenSyncKey(null);
    setCustomPhotoUrl('');
    setPreviewUrl('');
  }

  useEffect(() => {
    return () => {
      if (customPhotoUrl && customPhotoUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(customPhotoUrl); } catch {}
      }
    };
  }, [customPhotoUrl]);

  useEffect(() => {
    if (!isOpen || !canShare) return;
    if (!isRecap && !activeWorkout) return;
    let cancelled = false;
    const renderOpts = {
      style,
      photoLayout,
      format,
      theme: posterTheme,
      unit: store.activeProfile.unit,
      showProfilePhoto: false,
      showBodyWeight: false,
      bodyWeightLabel: '',
      photoUrl: customPhotoUrl,
      profile: store.activeProfile,
      streakDays: store.getStreakDays(),
      exportScale: 1,
    };
    async function draw() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (isRecap) {
        await renderRecapShareCardToCanvas(canvas, workouts, {
          ...renderOpts,
          period: recapPeriod,
          monthPrefix: effectiveMonthPrefix,
        });
      } else {
        await renderShareCardToCanvas(canvas, activeWorkout, renderOpts);
      }
      if (!cancelled) {
        try {
          setPreviewUrl(canvas.toDataURL('image/png'));
        } catch {}
      }
    }
    draw();
    return () => { cancelled = true; };
  }, [isOpen, isRecap, recapPeriod, effectiveMonthPrefix, workouts, activeWorkout, canShare, style, photoLayout, format, posterTheme, customPhotoUrl]);

  const handlePhotoPick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customPhotoUrl && customPhotoUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(customPhotoUrl); } catch {}
    }
    setPreviewUrl('');
    setPhotoLayout('full');
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (typeof ev.target?.result === 'string') {
          setCustomPhotoUrl(ev.target.result);
          feedback.success();
        }
      };
      reader.onerror = () => {
        try {
          const url = URL.createObjectURL(file);
          setCustomPhotoUrl(url);
          feedback.tap();
        } catch {}
      };
      reader.readAsDataURL(file);
    } else {
      const url = URL.createObjectURL(file);
      setCustomPhotoUrl(url);
      feedback.tap();
    }
    e.target.value = '';
  };

  const handleExport = async (mode) => {
    if (!canShare || busy) return;
    if (!isRecap && !activeWorkout) return;
    setBusy(true);
    try {
      let exportDataUrl = previewUrl;
      if (typeof document !== 'undefined') {
        const hiRes = document.createElement('canvas');
        const exportOpts = {
          style,
          photoLayout,
          format,
          theme: posterTheme,
          unit: store.activeProfile.unit,
          showProfilePhoto: false,
          showBodyWeight: false,
          bodyWeightLabel: '',
          photoUrl: customPhotoUrl,
          profile: store.activeProfile,
          streakDays: store.getStreakDays(),
          exportScale: 2,
        };
        if (isRecap) {
          await renderRecapShareCardToCanvas(hiRes, workouts, {
            ...exportOpts,
            period: recapPeriod,
            monthPrefix: effectiveMonthPrefix,
          });
        } else {
          await renderShareCardToCanvas(hiRes, activeWorkout, exportOpts);
        }
        exportDataUrl = hiRes.toDataURL('image/png');
      }
      if (!exportDataUrl) return;

      const base64Data = exportDataUrl.split(',')[1];
      const dateStr = activeWorkout?.dateKey || new Date().toISOString().slice(0, 10);
      const filename = isRecap
        ? `haki-${recapPeriod}-recap-${dateStr}.png`
        : `haki-workout-${dateStr}-${style}.png`;

      if (mode === 'download') {
        const res = await nativeBridge.saveImageToGallery({
          filename,
          base64: base64Data,
          mimeType: 'image/png',
          album: 'HAKI',
        });
        if (res.ok) {
          feedback.success();
          onToast?.(
            res.method === 'gallery'
              ? `Saved to Gallery (${res.path || 'Pictures/HAKI'})`
              : isRecap
                ? 'Recap saved'
                : 'Poster saved'
          );
        } else {
          onToast?.(res.error || 'Could not save image');
        }
      } else {
        const res = await nativeBridge.shareOrDownloadFile({
          filename,
          content: base64Data,
          mimeType: 'image/png',
          isBase64: true,
          title: isRecap
            ? `HAKI · ${recapPeriod === 'month' ? 'Monthly' : 'Weekly'} Recap`
            : `HAKI · ${activeWorkout?.name || 'Workout'}`,
        });
        if (res.ok) {
          onToast?.(res.method === 'download' ? 'Poster saved' : 'Share sheet opened');
        } else if (res.error !== 'Share cancelled') {
          onToast?.(res.error || 'Could not share image');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={isRecap ? 'Share recap' : 'Share summary'}
      bodyScrollable={true}
      footer={
        <div className="flex gap-2.5">
          <Button
            variant="secondary"
            size="lg"
            disabled={!canShare || !previewUrl || busy}
            icon={<Download size={16} strokeWidth={skin.iconStroke} />}
            onClick={() => handleExport('download')}
          >
            Save
          </Button>
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            disabled={!canShare || !previewUrl || busy}
            icon={<Share2 size={16} strokeWidth={skin.iconStroke} />}
            onClick={() => handleExport('share')}
          >
            {busy ? 'Rendering...' : 'Share'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        <canvas ref={canvasRef} className="hidden" />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,image/jpeg,image/png,image/webp,image/heic"
          onChange={handlePhotoPick}
          className="sr-only opacity-0 absolute w-0 h-0 pointer-events-none"
          aria-label="Choose gym photo backdrop"
        />

        {/* Preview Stage */}
        <div className="rounded-lg border border-line bg-surface-2 p-3 flex flex-col items-center justify-center">
          {!canShare ? (
            <div className="px-4 py-8 flex flex-col items-center justify-center text-center space-y-1">
              <p className="text-body font-medium text-text-1">
                {isRecap
                  ? `No workouts logged in this ${recapPeriod}`
                  : 'No completed sets to share'}
              </p>
              <p className="text-caption text-text-2">
                {isRecap
                  ? `Complete a workout in this ${recapPeriod} to generate a recap graphic.`
                  : 'Complete at least one working set to generate a summary graphic.'}
              </p>
            </div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt="Workout share card preview"
              style={{ maxHeight: '44dvh' }}
              className="w-auto max-w-full mx-auto block object-contain rounded-md shadow-card"
            />
          ) : (
            <div className="py-12 flex items-center justify-center text-meta text-text-2">
              Rendering graphic...
            </div>
          )}
        </div>

        {/* Minimalist Daily Controls */}
        <div className="shrink-0 space-y-2">
          {isRecap && (
            <SegmentedControl
              options={RECAP_PERIOD_OPTIONS}
              value={recapPeriod}
              onChange={setRecapPeriod}
              ariaLabel="Recap period"
            />
          )}

          <div className="grid grid-cols-2 gap-2">
            <SegmentedControl
              options={FORMAT_OPTIONS}
              value={format}
              onChange={setFormat}
              ariaLabel="Aspect ratio"
            />
            <SegmentedControl
              options={THEME_OPTIONS}
              value={posterTheme}
              onChange={setPosterTheme}
              ariaLabel="Poster appearance"
            />
          </div>

          {!isRecap && (
            customPhotoUrl ? (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Button
                    variant="secondary"
                    size="md"
                    className="flex-1 min-w-0"
                    icon={<ImagePlus size={15} strokeWidth={skin.iconStroke} />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Change selfie
                  </Button>
                  <button
                    type="button"
                    aria-label="Remove gym photo"
                    onClick={() => {
                      feedback.tap();
                      setPreviewUrl('');
                      setCustomPhotoUrl('');
                    }}
                    className="w-12 h-12 rounded-md bg-surface-2 border border-line text-text-2 flex items-center justify-center shrink-0 ui-press"
                  >
                    <X size={16} strokeWidth={skin.iconStroke} />
                  </button>
                </div>

                <SegmentedControl
                  options={PHOTO_LAYOUT_OPTIONS}
                  value={photoLayout}
                  onChange={setPhotoLayout}
                  ariaLabel="Photo layout"
                />
              </div>
            ) : (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                icon={<ImagePlus size={15} strokeWidth={skin.iconStroke} />}
                onClick={() => fileInputRef.current?.click()}
              >
                Add selfie
              </Button>
            )
          )}
        </div>
      </div>
    </Sheet>
  );
}
