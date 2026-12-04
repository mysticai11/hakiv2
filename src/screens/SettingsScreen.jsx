import React, { useState, useRef } from 'react';
import { Download, Upload, Lock, Trash2, Dumbbell, Scale, Layers, Clock, Volume2, X } from 'lucide-react';
import { store, getLocalDateKey } from '../data/store.js';
import { formatRest, formatWeightNumber } from '../data/formatters.js';
import { WEEKDAY_LABELS } from '../data/templates.js';
import { restTimer } from '../data/restTimer.js';
import { useSwipeNavigation } from '../data/gestures.js';
import { nativeBridge } from '../data/native.js';
import { feedback } from '../lib/feedback.js';
import { areInsightsVisible, setInsightsVisible } from '../insights/visibility.js';
import Avatar from '../components/Avatar.jsx';
import HakiLogo from '../components/HakiLogo.jsx';
import ExercisePickerModal from '../components/ExercisePickerModal.jsx';
import {
  PushHeader,
  Surface,
  ListRow,
  SectionHeader,
  SegmentedControl,
  Switch,
  Button,
  Sheet,
  Dialog,
  useSkin,
} from '../ui/index.js';

const THEME_OPTIONS = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

const UNIT_OPTIONS = [
  { id: 'kg', label: 'kg' },
  { id: 'lb', label: 'lb' },
];

const REST_CHOICES = [60, 90, 120, 150, 180];

export default function SettingsScreen({
  onBack,
  onOpenProfile,
  onOpenBody,
  onOpenSplit,
  onOpenGallery,
  onResetAllData,
  onToast,
}) {
  const { skin } = useSkin();
  const profile = store.activeProfile;
  const theme = store.theme;
  const importInputRef = useRef(null);

  const [encryptSheetOpen, setEncryptSheetOpen] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [decryptSheet, setDecryptSheet] = useState(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [importMode, setImportMode] = useState('replace');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [customExercisesOpen, setCustomExercisesOpen] = useState(false);
  const [insightsOn, setInsightsOn] = useState(() => areInsightsVisible());
  const [nowMs] = useState(() => Date.now());
  const [backupPromptDismissed, setBackupPromptDismissed] = useState(() => {
    try {
      const ts = Number(localStorage.getItem('haki_backup_prompt_dismissed_at') || 0);
      return ts > 0 && Date.now() - ts < 14 * 86400000;
    } catch {
      return false;
    }
  });

  const unit = profile.unit === 'lb' ? 'lb' : 'kg';
  const weightIncrementChoices = unit === 'lb' ? [2.5, 5, 10] : [1.25, 2.5, 5];
  const currentIncrement =
    Number(unit === 'lb' ? profile.weightIncrementLb : profile.weightIncrementKg) ||
    (unit === 'lb' ? 5 : 2.5);
  const autoStartRest = profile.autoStartRest !== false;
  const hapticsEnabled = profile.hapticsEnabled !== false;
  const soundEnabled = profile.soundEnabled === true;
  const buildCommit = typeof __HAKI_BUILD_COMMIT__ !== 'undefined' ? __HAKI_BUILD_COMMIT__ : 'dev';
  const rawBuildTime = typeof __HAKI_BUILD_TIME__ !== 'undefined' ? __HAKI_BUILD_TIME__ : 'local';
  const buildTimeFormatted = (() => {
    const dt = new Date(rawBuildTime);
    if (Number.isNaN(dt.getTime())) return rawBuildTime;
    return `${dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  })();
  const activeSkin = (typeof document !== 'undefined' && document.documentElement?.dataset?.skin) || 'instrument';
  const splitDaysPerWk = WEEKDAY_LABELS.filter(
    (wd) => profile.split?.days?.[wd.day] && !profile.split.days[wd.day].isRest
  ).length;
  const latestWeight = (profile.weights || [])[0] || null;
  const completedWorkoutsCount = (profile.workouts || []).length;
  const weightsCount = (profile.weights || []).length;
  const lastBackupMs = profile.lastBackupAt ? Date.parse(profile.lastBackupAt) : 0;
  const daysSinceBackup = lastBackupMs && Number.isFinite(lastBackupMs)
    ? Math.max(0, Math.floor((nowMs - lastBackupMs) / 86400000))
    : null;
  const backupStatusText = daysSinceBackup == null
    ? 'Never'
    : daysSinceBackup === 0
      ? 'Today'
      : daysSinceBackup === 1
        ? '1 day ago'
        : `${daysSinceBackup} days ago`;
  const showBackupPrompt = completedWorkoutsCount >= 3 && (daysSinceBackup == null || daysSinceBackup >= 14) && !backupPromptDismissed;

  const handleExportJson = async () => {
    const bundle = store.exportVaultBundle();
    const res = await nativeBridge.shareOrDownloadFile({
      filename: `haki-backup-${getLocalDateKey()}.json`,
      content: JSON.stringify(bundle, null, 2),
      mimeType: 'application/json',
      title: 'HAKI JSON Backup',
    });
    if (res.ok) onToast?.('JSON backup exported');
    else onToast?.(res.error || 'Export failed');
  };

  const handleExportEncrypted = async (e) => {
    e.preventDefault();
    try {
      const encrypted = await store.exportEncryptedVault(passphrase);
      setEncryptSheetOpen(false);
      setPassphrase('');
      const res = await nativeBridge.shareOrDownloadFile({
        filename: `haki-backup-${getLocalDateKey()}.haki`,
        content: JSON.stringify(encrypted, null, 2),
        mimeType: 'application/json',
        title: 'HAKI Encrypted Backup',
      });
      if (res.ok) onToast?.('Encrypted .haki backup exported');
      else onToast?.(res.error || 'Export failed');
    } catch (err) {
      onToast?.(err?.message || 'Passphrase must be at least 6 characters');
    }
  };

  const handleFileChosen = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const content = ev.target.result;
      try {
        const header = store.inspectBackup(content);
        if (!header.valid) {
          onToast?.(header.error || 'Unsupported backup file');
          return;
        }
        if (header.isEncrypted) {
          setDecryptPassphrase('');
          setDecryptSheet({ rawContent: content });
        } else {
          const stats = await store.importBackup(content, { mode: importMode });
          onToast?.(`Imported ${stats.workoutsCount} workouts, ${stats.weightsCount} weigh-ins`);
        }
      } catch (err) {
        onToast?.(err?.message || 'Import failed');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmDecryptImport = async (e) => {
    e.preventDefault();
    if (!decryptSheet) return;
    try {
      const stats = await store.importBackup(decryptSheet.rawContent, {
        passphrase: decryptPassphrase,
        mode: importMode,
      });
      setDecryptSheet(null);
      setDecryptPassphrase('');
      onToast?.(`Imported ${stats.workoutsCount} workouts, ${stats.weightsCount} weigh-ins`);
    } catch (err) {
      onToast?.(err?.message || 'Incorrect passphrase');
    }
  };

  const swipeHandlers = useSwipeNavigation({
    enabled: Boolean(onBack) && !encryptSheetOpen && !decryptSheet && !confirmResetOpen && !customExercisesOpen,
    onSwipeRight: onBack,
    onEdgeSwipeRight: onBack,
  });

  return (
    <div {...swipeHandlers} className="flex-1 min-h-0 flex flex-col bg-bg touch-pan-y">
      <PushHeader
        title="Settings"
        subtitle="Preferences & backup"
        onBack={onBack}
      />

      <div className="scroll-area flex-1 min-h-0 px-screen pt-4 pb-16 space-y-5">
        {/* 1. Profile Hero Card */}
        <Surface level={2} padding="none" className="px-4">
          <ListRow
            leading={<Avatar profile={profile} size={46} />}
            title={profile.name && profile.name !== 'Athlete' ? profile.name : 'Profile'}
            subtitle={profile.tagline || `${completedWorkoutsCount} workouts · ${profile.split?.name || 'Custom Split'}`}
            value={unit.toUpperCase()}
            chevron
            onPress={onOpenProfile}
          />
        </Surface>

        {/* 2. Training */}
        <div className="space-y-2">
          <SectionHeader title="Training" />
          <Surface level={1} divided padding="none" className="px-4">
            <ListRow
              leading={<Layers size={18} strokeWidth={skin.iconStroke} />}
              title="Manage Weekly Split"
              subtitle={`${profile.split?.name || 'Custom Split'} · ${splitDaysPerWk} days/wk`}
              chevron
              onPress={() => {
                onOpenSplit?.();
              }}
            />
            <ListRow
              leading={<Dumbbell size={18} strokeWidth={skin.iconStroke} />}
              title="Exercise Library & Custom Lifts"
              subtitle={`${(profile.customExercises || []).length} custom lifts`}
              chevron
              onPress={() => {
                setCustomExercisesOpen(true);
              }}
            />
            <ListRow
              leading={<Scale size={18} strokeWidth={skin.iconStroke} />}
              title="Body Weight & Measurements"
              subtitle={
                latestWeight
                  ? `Latest ${formatWeightNumber(latestWeight.weightKg, unit)} ${unit}`
                  : 'Weight & tape tracker'
              }
              chevron
              onPress={() => {
                onOpenBody?.();
              }}
            />
          </Surface>
        </div>

        {/* 3. Workout defaults */}
        <div className="space-y-2">
          <SectionHeader title="Workout defaults" />
          <Surface level={1} divided padding="none" className="px-4">
            <ListRow
              title="Weight unit"
              trailing={
                <div className="w-32">
                  <SegmentedControl
                    options={UNIT_OPTIONS}
                    value={unit}
                    onChange={(u) => {
                      store.updateProfile({ unit: u });
                    }}
                  />
                </div>
              }
            />

            <div className="py-3 space-y-2">
              <span className="text-meta font-semibold text-text-1 block">Default rest</span>
              <SegmentedControl
                options={REST_CHOICES.map((s) => ({ id: s, label: formatRest(s) }))}
                value={profile.defaultRestSeconds || 90}
                onChange={(s) => {
                  feedback.detent();
                  store.updateProfile({ defaultRestSeconds: Number(s) });
                }}
              />
            </div>

            <div className="py-3 space-y-2">
              <div>
                <span className="text-meta font-semibold text-text-1 block">Weight increment</span>
                <span className="text-caption text-text-2 block">Steppers &amp; progression jumps</span>
              </div>
              <SegmentedControl
                options={weightIncrementChoices.map((inc) => ({ id: inc, label: `${inc} ${unit}` }))}
                value={currentIncrement}
                onChange={(inc) => {
                  store.updateProfile(
                    unit === 'lb' ? { weightIncrementLb: Number(inc) } : { weightIncrementKg: Number(inc) }
                  );
                }}
              />
            </div>

            <ListRow
              title="Auto-start rest timer"
              subtitle="Start countdown after each logged set"
              trailing={
                <Switch
                  checked={autoStartRest}
                  label={`Auto-start rest timer ${autoStartRest ? 'On' : 'Off'}`}
                  onChange={(val) => {
                    store.updateProfile({ autoStartRest: val });
                  }}
                />
              }
            />
          </Surface>
        </div>

        {/* 4. Feedback & insights */}
        <div className="space-y-2">
          <SectionHeader title="Feedback & insights" />
          <Surface level={1} divided padding="none" className="px-4">
            <ListRow
              title="Haptic feedback"
              subtitle="Lock-in vibration on set log, PR & finish"
              trailing={
                <Switch
                  checked={hapticsEnabled}
                  label={`Haptic feedback ${hapticsEnabled ? 'On' : 'Off'}`}
                  onChange={(val) => {
                    store.updateProfile({ hapticsEnabled: val });
                  }}
                />
              }
            />
            <ListRow
              title="Tactile sound"
              subtitle="Physical clicks, set lock & rest chime"
              trailing={
                <Switch
                  checked={soundEnabled}
                  label={`Tactile sound ${soundEnabled ? 'On' : 'Off'}`}
                  onChange={(val) => {
                    store.updateProfile({ soundEnabled: val });
                    if (val) {
                      feedback.tap();
                      restTimer.playPreviewChime();
                    }
                  }}
                />
              }
            />
            <ListRow
              leading={<Volume2 size={18} strokeWidth={skin.iconStroke} />}
              title="Preview sound & haptics"
              subtitle="Play set lock-in acoustic & haptic signature"
              chevron
              onPress={() => {
                feedback.setComplete();
                onToast?.(soundEnabled ? 'Played set-complete signature' : 'Haptic pulsed · turn on Tactile sound for audio');
              }}
            />
            <ListRow
              title="Training insights"
              subtitle="Read-only progression & weekly balance"
              trailing={
                <Switch
                  checked={insightsOn}
                  label={`Training insights ${insightsOn ? 'On' : 'Off'}`}
                  onChange={(val) => {
                    feedback.tap();
                    setInsightsVisible(val);
                    setInsightsOn(val);
                  }}
                />
              }
            />
          </Surface>
        </div>

        {/* 5. Appearance */}
        <div className="space-y-2">
          <SectionHeader title="Appearance" />
          <Surface level={1} divided padding="none" className="px-4">
            <ListRow
              title="Theme"
              trailing={
                <div className="w-40">
                  <SegmentedControl
                    options={THEME_OPTIONS}
                    value={theme}
                    onChange={(next) => {
                      feedback.tap();
                      store.setTheme(next);
                    }}
                  />
                </div>
              }
            />
          </Surface>
        </div>

        {/* 6. Data & backup */}
        <div className="space-y-2">
          <SectionHeader title="Data & backup" />
          {showBackupPrompt && (
            <Surface level={1} padding="sm" className="flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 pl-1">
                <span className="text-meta font-semibold text-text-1 block">
                  {daysSinceBackup == null ? 'No backup exported yet' : 'Backup recommended'}
                </span>
                <span className="text-caption text-text-2 block">
                  Export a local JSON copy of your {completedWorkoutsCount} workouts
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button variant="secondary" size="sm" onClick={handleExportJson}>
                  Export
                </Button>
                <button
                  type="button"
                  aria-label="Dismiss backup reminder"
                  onClick={() => {
                    try {
                      localStorage.setItem('haki_backup_prompt_dismissed_at', String(Date.now()));
                    } catch {}
                    setBackupPromptDismissed(true);
                  }}
                  className="w-11 h-11 flex items-center justify-center rounded-full text-text-3 hover:text-text-1 ui-press"
                >
                  <X size={15} strokeWidth={skin.iconStroke} />
                </button>
              </div>
            </Surface>
          )}
          <Surface level={1} divided padding="none" className="px-4">
            <ListRow
              leading={<Clock size={18} strokeWidth={skin.iconStroke} />}
              title="Local vault"
              subtitle={`${completedWorkoutsCount} workouts · ${weightsCount} weigh-ins`}
              value={backupStatusText}
            />
            <div className="py-3 grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="md"
                icon={<Download size={15} strokeWidth={skin.iconStroke} />}
                onClick={handleExportJson}
              >
                JSON backup
              </Button>
              <Button
                variant="secondary"
                size="md"
                icon={<Lock size={15} strokeWidth={skin.iconStroke} />}
                onClick={() => setEncryptSheetOpen(true)}
              >
                Encrypted .haki
              </Button>
            </div>
            <ListRow
              leading={<Upload size={18} strokeWidth={skin.iconStroke} />}
              title="Restore from backup"
              subtitle={`.json or .haki · ${importMode === 'merge' ? 'merges with' : 'replaces'} data on this device`}
              chevron
              onPress={() => importInputRef.current?.click()}
            />
            <div className="py-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-meta font-semibold text-text-1">Restore mode</span>
                <div className="w-44">
                  <SegmentedControl
                    options={[
                      { id: 'replace', label: 'Replace' },
                      { id: 'merge', label: 'Merge' },
                    ]}
                    value={importMode}
                    onChange={setImportMode}
                  />
                </div>
              </div>
              <span className="text-caption text-text-2 block">
                {importMode === 'merge'
                  ? 'Adds new workouts and keeps existing ones'
                  : 'Overwrites everything on this device'}
              </span>
            </div>
          </Surface>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,.haki,application/json"
            onChange={handleFileChosen}
            className="sr-only opacity-0 absolute w-0 h-0 pointer-events-none"
            aria-hidden="true"
            tabIndex={-1}
          />
        </div>

        {/* 7. About */}
        <div data-testid="settings-build-stamp" className="space-y-2">
          <SectionHeader title="About" />
          <Surface level={1} divided padding="none" className="px-4">
            <div className="py-3.5 flex items-center gap-3">
              <HakiLogo size={28} className="shrink-0" />
              <div className="min-w-0">
                <div className="font-heading text-body font-semibold text-text-1 leading-tight">
                  HAKI
                </div>
                <div className="text-caption text-text-3">
                  Private offline strength logbook
                </div>
              </div>
            </div>
            <div className="py-3 flex items-start justify-between gap-3 text-meta">
              <span className="text-text-2 shrink-0">Build commit</span>
              <span className="font-clock font-semibold text-text-1 text-right break-all">{buildCommit}</span>
            </div>
            <div className="py-3 flex items-start justify-between gap-3 text-meta">
              <span className="text-text-2 shrink-0">Build time</span>
              <span className="font-clock text-text-1 text-right break-words">{buildTimeFormatted}</span>
            </div>
            <div className="py-3 flex items-start justify-between gap-3 text-meta">
              <span className="text-text-2 shrink-0">Active skin</span>
              <span className="font-clock font-semibold text-text-1 text-right break-all">{activeSkin}</span>
            </div>
            {onOpenGallery && (
              <div className="py-3">
                <Button variant="secondary" size="md" fullWidth onClick={onOpenGallery}>
                  Open UI Primitive Gallery (Dev)
                </Button>
              </div>
            )}
          </Surface>
        </div>

        {/* 8. Danger zone */}
        <div className="space-y-2">
          <SectionHeader title="Danger zone" />
          <Surface level={1} divided padding="none" className="px-4">
            <ListRow
              destructive
              leading={<Trash2 size={18} strokeWidth={skin.iconStroke} />}
              title="Reset local data"
              subtitle="Erase workouts, weigh-ins & custom lifts on this device"
              onPress={() => setConfirmResetOpen(true)}
            />
          </Surface>
        </div>
      </div>

      {/* Confirm Reset Dialog */}
      <Dialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Reset all local data?"
        message="This permanently removes all workouts, weigh-ins, custom exercises, and splits stored on this device."
        confirmLabel="Reset Everything"
        destructive
        onConfirm={async () => {
          setConfirmResetOpen(false);
          if (typeof onResetAllData === 'function') {
            await onResetAllData();
          } else {
            await store.resetAllData();
            onToast?.('All local data cleared');
          }
        }}
      />

      {/* Export Encrypted Passphrase Sheet */}
      <Sheet
        isOpen={encryptSheetOpen}
        onClose={() => setEncryptSheetOpen(false)}
        title="Encrypt Backup (.haki)"
      >
        <form onSubmit={handleExportEncrypted} className="space-y-4">
          <p className="text-meta text-text-2 leading-relaxed">
            Your backup is encrypted offline with AES-256-GCM. Remember this passphrase to restore later.
          </p>
          <input
            type="password"
            minLength={6}
            required
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Passphrase (min 6 characters)"
            className="w-full h-12 px-4 rounded-md ui-well border border-line text-meta text-text-1 placeholder:text-text-3"
          />
          <Button type="submit" variant="primary" size="lg" fullWidth>
            Encrypt &amp; Export
          </Button>
        </form>
      </Sheet>

      {/* Decrypt Imported .haki Sheet */}
      <Sheet
        isOpen={Boolean(decryptSheet)}
        onClose={() => setDecryptSheet(null)}
        title="Unlock Encrypted Backup"
      >
        <form onSubmit={handleConfirmDecryptImport} className="space-y-4">
          <p className="text-meta text-text-2">
            Enter the passphrase used when this .haki backup was created.
          </p>
          <input
            type="password"
            required
            autoFocus
            value={decryptPassphrase}
            onChange={(e) => setDecryptPassphrase(e.target.value)}
            placeholder="Passphrase..."
            className="w-full h-12 px-4 rounded-md ui-well border border-line text-meta text-text-1 placeholder:text-text-3"
          />
          <Button type="submit" variant="primary" size="lg" fullWidth>
            Decrypt &amp; Restore
          </Button>
        </form>
      </Sheet>

      <ExercisePickerModal
        isOpen={customExercisesOpen}
        onClose={() => setCustomExercisesOpen(false)}
        mode="browse"
        onSelect={() => {
          setCustomExercisesOpen(false);
        }}
      />
    </div>
  );
}
