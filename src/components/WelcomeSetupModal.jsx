import React, { useState, useRef } from 'react';
import { Check, Upload, Camera } from 'lucide-react';
import { store } from '../data/store.js';
import { SPLIT_PRESETS, WEEKDAY_LABELS } from '../data/templates.js';
import { feedback } from '../lib/feedback.js';
import Avatar from './Avatar.jsx';
import AvatarCropSheet from './AvatarCropSheet.jsx';
import HakiLogo from './HakiLogo.jsx';
import { Surface, SegmentedControl, Button } from '../ui/index.js';

const REST_CHOICES = [
  { id: '60', label: '1:00' },
  { id: '90', label: '1:30' },
  { id: '120', label: '2:00' },
];

function summarizePresetDays(days = {}) {
  return WEEKDAY_LABELS
    .filter(({ day }) => days[day] && !days[day].isRest)
    .map(({ short }) => short)
    .join(' · ');
}

export default function WelcomeSetupModal({ isOpen, onDone, onGoToRestore }) {
  const rawSplitId = store.activeProfile.split?.id;
  const defaultSplitId = SPLIT_PRESETS.some((p) => p.id === rawSplitId)
    ? rawSplitId
    : 'full_body_3';

  const [name, setName] = useState('');
  const [goalNote, setGoalNote] = useState('');
  const [unit, setUnit] = useState(store.activeProfile.unit || 'kg');
  const [restSeconds, setRestSeconds] = useState(String(store.activeProfile.defaultRestSeconds || 90));
  const [splitId, setSplitId] = useState(defaultSplitId);
  const [splitTouched, setSplitTouched] = useState(false);
  const [theme, setTheme] = useState(store.theme);
  const [avatarDataUrl, setAvatarDataUrl] = useState(store.activeProfile.avatarDataUrl || null);
  const [cropSrc, setCropSrc] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handlePhotoChosen = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      setPhotoError('Please choose an image file');
      return;
    }
    setPhotoError('');
    const reader = new FileReader();
    reader.onerror = () => setPhotoError('Could not read that image');
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string' && result.startsWith('data:image')) {
        setCropSrc(result);
      } else {
        setPhotoError('Unsupported image format');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleStart = (e) => {
    e.preventDefault();
    feedback.success();
    store.setTheme(theme);
    store.updateProfile({
      name: name.trim().slice(0, 28),
      tagline: goalNote.trim().slice(0, 48),
      unit,
      defaultRestSeconds: Number(restSeconds) || 90,
      avatarDataUrl: avatarDataUrl || null,
      hasCompletedSetup: true,
    });
    if (splitTouched || !store.activeProfile.activeProgramId || splitId !== 'full_body_3') {
      store.applySplitPreset(splitId);
    }
    onDone?.();
  };

  const handleSkip = () => {
    feedback.tap();
    store.updateProfile({ hasCompletedSetup: true });
    onDone?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to HAKI"
      className="absolute inset-0 z-50 bg-bg flex flex-col overflow-hidden"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,image/jpeg,image/png,image/webp,image/heic"
        onChange={handlePhotoChosen}
        className="sr-only opacity-0 absolute w-0 h-0 pointer-events-none"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Pinned Top Instrument Bar */}
      <header
        className="shrink-0 bg-bg border-b border-line px-screen flex items-center justify-between gap-2"
        style={{
          paddingTop: 'calc(var(--safe-top) + 12px)',
          paddingBottom: '12px',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <HakiLogo size={22} className="shrink-0" />
          <h1 className="font-clock text-caption font-semibold tracking-widest text-text-1 leading-none">
            HAKI
          </h1>
          <span className="font-clock text-caption text-text-3 leading-none">
            · Local vault
          </span>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="min-h-11 px-2 -mr-2 text-caption font-medium text-text-3 hover:text-text-1 ui-press shrink-0"
        >
          Skip for now
        </button>
      </header>

      {/* Scrollable Setup Canvas */}
      <div className="scroll-area flex-1 min-h-0 px-screen pt-4 pb-6">
        <form id="welcome-setup-form" onSubmit={handleStart} className="space-y-4">
          {/* Identity Hero Card */}
          <Surface
            level={2}
            padding="md"
            className="haki-stagger-in space-y-4"
            style={{ '--stagger-i': 0 }}
          >
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => {
                  feedback.tap();
                  if (avatarDataUrl) {
                    setCropSrc(avatarDataUrl);
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                aria-label={avatarDataUrl ? 'Adjust profile photo' : 'Choose profile photo'}
                className="relative shrink-0 rounded-md ui-press"
              >
                <Avatar
                  profile={{
                    name: name.trim() || store.activeProfile.name,
                    avatarDataUrl,
                  }}
                  size={56}
                />
                <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-surface-1 border border-line-strong flex items-center justify-center text-text-1">
                  <Camera size={11} strokeWidth={1.6} />
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-h1 font-medium text-text-1 leading-tight tracking-tight">
                  Welcome to HAKI
                </h2>
                <p className="text-meta text-text-2 mt-0.5 leading-snug">
                  Offline strength logbook calibrated to your split.
                </p>
                {avatarDataUrl && (
                  <div className="flex items-center gap-3 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        feedback.tap();
                        setCropSrc(avatarDataUrl);
                      }}
                      className="text-caption font-medium text-text-1 hover:text-ember ui-press"
                    >
                      Adjust photo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        feedback.destructive();
                        setAvatarDataUrl(null);
                      }}
                      className="text-caption font-medium text-red ui-press"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>

            {photoError && (
              <p className="text-caption text-red">{photoError}</p>
            )}

            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <span className="px-2 py-1.5 rounded-md bg-surface-1 border border-line font-clock text-caption text-text-2 text-center">
                100% Offline
              </span>
              <span className="px-2 py-1.5 rounded-md bg-surface-1 border border-line font-clock text-caption text-text-2 text-center">
                Zero Account
              </span>
              <span className="px-2 py-1.5 rounded-md bg-surface-1 border border-line font-clock text-caption text-text-2 text-center">
                On-Device
              </span>
            </div>

            <div className="border-t border-line pt-3.5 space-y-3">
              <div>
                <label
                  htmlFor="welcome-name-input"
                  className="block text-caption font-medium text-text-2 mb-1.5"
                >
                  Your name
                </label>
                <input
                  id="welcome-name-input"
                  aria-label="Your name"
                  type="text"
                  maxLength={28}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full h-12 px-3.5 rounded-md ui-well border border-line text-body font-medium text-text-1 placeholder:text-text-3"
                />
              </div>

              <div>
                <label
                  htmlFor="welcome-goal-input"
                  className="block text-caption font-medium text-text-2 mb-1.5"
                >
                  Goal note (optional)
                </label>
                <input
                  id="welcome-goal-input"
                  aria-label="Goal note"
                  type="text"
                  maxLength={48}
                  value={goalNote}
                  onChange={(e) => setGoalNote(e.target.value)}
                  placeholder="e.g. Bench 100 kg, train 4x a week"
                  className="w-full h-12 px-3.5 rounded-md ui-well border border-line text-meta text-text-1 placeholder:text-text-3"
                />
              </div>
            </div>
          </Surface>

          {/* Calibration Controls */}
          <div
            className="space-y-3 haki-stagger-in"
            style={{ '--stagger-i': 1 }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-caption font-medium text-text-2 mb-1.5">
                  Weight unit
                </span>
                <SegmentedControl
                  options={[
                    { id: 'kg', label: 'kg' },
                    { id: 'lb', label: 'lb' },
                  ]}
                  value={unit}
                  onChange={setUnit}
                />
              </div>

              <div>
                <span className="block text-caption font-medium text-text-2 mb-1.5">
                  Appearance
                </span>
                <SegmentedControl
                  options={[
                    { id: 'dark', label: 'Dark' },
                    { id: 'light', label: 'Light' },
                  ]}
                  value={theme}
                  onChange={(next) => {
                    setTheme(next);
                    store.setTheme(next);
                  }}
                />
              </div>
            </div>

            <div>
              <span className="block text-caption font-medium text-text-2 mb-1.5">
                Default rest timer
              </span>
              <SegmentedControl
                options={REST_CHOICES}
                value={restSeconds}
                onChange={setRestSeconds}
              />
            </div>
          </div>

          {/* Weekly Routine Picker */}
          <div className="space-y-2 haki-stagger-in" style={{ '--stagger-i': 2 }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption font-medium text-text-2">
                Weekly routine
              </span>
              <span className="font-clock text-caption text-text-3">
                {SPLIT_PRESETS.length} presets
              </span>
            </div>
            <Surface level={1} divided padding="none" className="overflow-hidden">
              {SPLIT_PRESETS.map((p) => {
                const selected = splitId === p.id;
                const daysCount = Object.values(p.days || {}).filter(
                  (d) => d && !d.isRest
                ).length;
                const dayList = summarizePresetDays(p.days);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      feedback.select();
                      setSplitId(p.id);
                      setSplitTouched(true);
                    }}
                    className={`w-full min-h-14 px-3.5 py-3 text-left flex items-center justify-between gap-3 transition-colors ui-press ${selected ? 'bg-surface-2 text-text-1' : 'text-text-2'
                      }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-meta font-medium text-text-1">
                          {p.name}
                        </span>
                        <span className="font-clock text-caption text-text-3">
                          {daysCount}d/wk
                        </span>
                      </div>
                      <div className="text-caption text-text-3 mt-0.5 leading-snug">
                        {p.description}
                      </div>
                      {dayList && (
                        <div className="font-clock text-caption text-text-3 mt-1">
                          {dayList}
                        </div>
                      )}
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center transition-colors ${selected
                        ? 'bg-ember text-primary-ink'
                        : 'border border-line-strong'
                        }`}
                      aria-hidden="true"
                    >
                      {selected && <Check size={12} strokeWidth={2.4} />}
                    </span>
                  </button>
                );
              })}
            </Surface>
          </div>
        </form>
      </div>

      {/* Pinned Bottom Action Bar */}
      <footer
        className="shrink-0 bg-bg border-t border-line px-screen pt-3 space-y-1.5"
        style={{ paddingBottom: 'max(var(--safe-bottom), 14px)' }}
      >
        <Button type="submit" form="welcome-setup-form" variant="primary" size="lg" fullWidth>
          Start training
        </Button>

        {onGoToRestore && (
          <button
            type="button"
            onClick={() => {
              feedback.tap();
              store.updateProfile({ hasCompletedSetup: true });
              onGoToRestore();
            }}
            className="min-h-12 w-full rounded-md text-meta font-medium text-text-2 hover:text-text-1 inline-flex items-center justify-center gap-2 ui-press"
          >
            <Upload size={15} strokeWidth={1.5} />
            <span>Restore from an existing backup</span>
          </button>
        )}
      </footer>

      <AvatarCropSheet
        isOpen={Boolean(cropSrc)}
        imageSrc={cropSrc}
        onClose={() => setCropSrc(null)}
        onPickAnother={() => fileInputRef.current?.click()}
        onSave={(dataUrl) => {
          setAvatarDataUrl(dataUrl);
          setCropSrc(null);
        }}
        onError={(msg) => setPhotoError(msg)}
      />
    </div>
  );
}
