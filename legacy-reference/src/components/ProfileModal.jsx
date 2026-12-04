import React, { useState, useRef } from 'react';
import { Camera, Check, Plus, Trash2, Settings, ChevronRight } from 'lucide-react';
import Avatar from './Avatar.jsx';
import AvatarCropSheet from './AvatarCropSheet.jsx';
import { store } from '../data/store.js';
import { hasCompletedSets } from '../data/analytics.js';
import { formatRest, getHardSetsCount } from '../data/formatters.js';
import { feedback } from '../lib/feedback.js';
import { Sheet, Surface, SectionHeader, Button, useSkin } from '../ui/index.js';

export default function ProfileModal({ isOpen, onClose, onOpenSettings, onToast }) {
  const { skin } = useSkin();
  const profile = store.activeProfile;
  const savedName = profile.name === 'Athlete' ? '' : (profile.name || '');
  const savedTagline = profile.tagline || '';

  const [name, setName] = useState(savedName);
  const [tagline, setTagline] = useState(savedTagline);
  const [newProfileName, setNewProfileName] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [cropSrc, setCropSrc] = useState(null);
  const fileInputRef = useRef(null);

  const syncKey = isOpen ? `${profile.id}:${profile.name}:${profile.tagline}` : null;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);

  if (syncKey !== null && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    setName(savedName);
    setTagline(savedTagline);
  } else if (syncKey === null && prevSyncKey !== null) {
    setPrevSyncKey(null);
  }

  const syncFromActive = () => {
    const pName = store.activeProfile.name;
    setName(pName === 'Athlete' ? '' : (pName || ''));
    setTagline(store.activeProfile.tagline || '');
  };

  const handleSaveDetails = () => {
    const cleanName = name.trim().slice(0, 28);
    const cleanTagline = tagline.trim().slice(0, 48);
    store.updateProfile({ name: cleanName, tagline: cleanTagline });
    setName(cleanName);
    setTagline(cleanTagline);
    feedback.success();
    onToast?.('Profile updated');
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      onToast?.('Please choose an image file');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => onToast?.('Could not read image from gallery');
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string' && result.startsWith('data:image')) {
        setCropSrc(result);
      } else {
        onToast?.('Unsupported image format');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateProfile = (e) => {
    e.preventDefault();
    const clean = newProfileName.trim();
    if (!clean) return;
    store.addProfile({ name: clean, unit: profile.unit });
    setNewProfileName('');
    setShowAddForm(false);
    syncFromActive();
    feedback.success();
    onToast?.(`Switched to profile: ${clean}`);
  };

  const themeLabel = store.theme === 'light' ? 'Light' : 'Dark';
  const unitLabel = (profile.unit || 'kg').toUpperCase();
  const restLabel = formatRest(profile.defaultRestSeconds || 90);
  const completedWorkouts = (profile.workouts || []).filter(hasCompletedSets);
  const totalWorkingSets = completedWorkouts.reduce((sum, w) => sum + getHardSetsCount(w), 0);
  const streakDays = store.getStreakDays();
  const isDirty = name.trim() !== savedName.trim() || tagline.trim() !== savedTagline.trim();

  return (
    <Sheet isOpen={isOpen} onClose={onClose} title="Profile & settings">
      <div className="space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,image/jpeg,image/png,image/webp,image/heic"
          onChange={handlePhotoUpload}
          className="sr-only opacity-0 absolute w-0 h-0 pointer-events-none"
          aria-hidden="true"
          tabIndex={-1}
        />

        {/* Identity Hero Card */}
        <Surface level={2} padding="md" className="space-y-4">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                feedback.tap();
                fileInputRef.current?.click();
              }}
              aria-label={profile.avatarDataUrl ? 'Change profile photo' : 'Choose profile photo'}
              className="relative shrink-0 rounded-md ui-press"
            >
              <Avatar profile={profile} size={60} />
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-surface-1 border border-line-strong flex items-center justify-center text-text-1">
                <Camera size={12} strokeWidth={skin.iconStroke} />
              </span>
            </button>

            <div className="min-w-0 flex-1">
              <div className="font-heading text-h2 font-medium text-text-1 leading-snug break-words">
                {savedName || 'No name set'}
              </div>
              <div className="text-meta text-text-2 break-words mt-0.5">
                {savedTagline || 'Local profile · Offline vault'}
              </div>
              {profile.avatarDataUrl ? (
                <div className="flex items-center flex-wrap gap-3 mt-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      feedback.tap();
                      setCropSrc(profile.avatarDataUrl);
                    }}
                    className="text-caption font-medium text-text-1 hover:text-ember ui-press"
                  >
                    Adjust
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      feedback.tap();
                      fileInputRef.current?.click();
                    }}
                    className="text-caption font-medium text-text-2 hover:text-text-1 ui-press"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      feedback.destructive();
                      store.updateProfile({ avatarDataUrl: null });
                      onToast?.('Photo removed');
                    }}
                    className="text-caption font-medium text-red ui-press"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    feedback.tap();
                    fileInputRef.current?.click();
                  }}
                  className="text-caption font-medium text-text-2 hover:text-text-1 mt-1.5 ui-press"
                >
                  Add photo
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
            <div className="px-1">
              <span className="text-caption text-text-3 block">Workouts</span>
              <span className="font-clock text-body font-medium text-text-1">{completedWorkouts.length}</span>
            </div>
            <div className="px-1">
              <span className="text-caption text-text-3 block">Working sets</span>
              <span className="font-clock text-body font-medium text-text-1">{totalWorkingSets}</span>
            </div>
            <div className="px-1">
              <span className="text-caption text-text-3 block">Streak</span>
              <span className="font-clock text-body font-medium text-text-1">{streakDays}d</span>
            </div>
          </div>
        </Surface>

        {/* Primary App Settings Entry */}
        {onOpenSettings && (
          <Surface level={1} padding="none" className="overflow-hidden">
            <button
              type="button"
              onClick={() => {
                feedback.tap();
                onClose?.();
                onOpenSettings();
              }}
              aria-label="Open Settings"
              className="w-full min-h-14 p-3.5 flex items-center justify-between gap-3 text-left ui-press"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-md bg-surface-2 border border-line flex items-center justify-center text-text-1 shrink-0">
                  <Settings size={18} strokeWidth={skin.iconStroke} />
                </span>
                <span className="min-w-0">
                  <span className="text-body font-medium text-text-1 block">
                    App settings
                  </span>
                  <span className="text-caption font-tabular text-text-2 block">
                    {unitLabel} · {restLabel} rest · {themeLabel} · Split &amp; backup
                  </span>
                </span>
              </span>
              <ChevronRight size={17} strokeWidth={skin.iconStroke} className="text-text-3 shrink-0" />
            </button>
          </Surface>
        )}

        {/* Identity Form */}
        <div className="space-y-2">
          <SectionHeader title="Identity" />
          <Surface level={1} padding="md" className="space-y-3">
            <div>
              <label className="block text-caption font-medium text-text-2 mb-1">Display name</label>
              <input
                type="text"
                maxLength={28}
                value={name}
                placeholder="Your name"
                onChange={(e) => setName(e.target.value)}
                className="w-full h-12 px-3.5 rounded-md ui-well border border-line text-meta font-medium text-text-1 placeholder:text-text-3"
              />
            </div>
            <div>
              <label className="block text-caption font-medium text-text-2 mb-1">Goal note</label>
              <input
                type="text"
                maxLength={48}
                value={tagline}
                placeholder="e.g. Lean bulk, 4x/week"
                onChange={(e) => setTagline(e.target.value)}
                className="w-full h-12 px-3.5 rounded-md ui-well border border-line text-meta text-text-1 placeholder:text-text-3"
              />
            </div>
            <Button
              variant={isDirty ? 'primary' : 'secondary'}
              size="md"
              fullWidth
              onClick={handleSaveDetails}
            >
              Save profile
            </Button>
          </Surface>
        </div>

        {/* Local Profiles Switcher */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <SectionHeader title={`Local profiles (${store.profiles.length})`} />
            <Button
              variant="ghost"
              size="sm"
              icon={<Plus size={15} strokeWidth={skin.iconStroke} />}
              onClick={() => setShowAddForm((v) => !v)}
            >
              New profile
            </Button>
          </div>

          {showAddForm && (
            <form onSubmit={handleCreateProfile} className="flex gap-2">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Profile name..."
                className="flex-1 h-12 px-3.5 rounded-md ui-well border border-line text-meta text-text-1"
              />
              <Button type="submit" variant="primary" size="md">
                Create
              </Button>
            </form>
          )}

          <Surface level={1} divided padding="none" className="overflow-hidden">
            {store.profiles.map((p) => {
              const isActive = p.id === store.activeProfileId;
              const hasDraft = store.hasDraftForProfile(p.id);
              return (
                <div key={p.id} className="px-4 py-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      feedback.select();
                      store.switchProfile(p.id);
                      setName(p.name === 'Athlete' ? '' : (p.name || ''));
                      setTagline(p.tagline || '');
                      onToast?.(`Switched to ${p.name && p.name !== 'Athlete' ? p.name : 'profile'}`);
                    }}
                    className="flex-1 min-w-0 min-h-12 flex items-center gap-3 text-left"
                  >
                    <Avatar profile={p} size={34} />
                    <div className="min-w-0">
                      <div className="text-meta font-medium text-text-1 flex items-center flex-wrap gap-2">
                        <span className="break-words">{p.name && p.name !== 'Athlete' ? p.name : 'Unnamed profile'}</span>
                        {isActive && (
                          <span className="w-4 h-4 rounded-full bg-ember text-primary-ink inline-flex items-center justify-center shrink-0">
                            <Check size={10} strokeWidth={2.4} />
                          </span>
                        )}
                        {hasDraft && (
                          <span className="px-2 py-0.5 rounded-full bg-surface-2 border border-line text-text-1 text-caption font-medium">
                            Live session
                          </span>
                        )}
                      </div>
                      <div className="text-caption font-clock text-text-3">
                        {p.workouts?.length || 0} workouts · {p.unit?.toUpperCase() || 'KG'}
                      </div>
                    </div>
                  </button>
                  {store.profiles.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        feedback.destructive();
                        store.deleteProfile(p.id);
                        syncFromActive();
                        onToast?.(`Removed ${p.name}`);
                      }}
                      aria-label={`Delete ${p.name}`}
                      className="w-12 h-12 rounded-md flex items-center justify-center text-text-3 hover:text-red ui-press"
                    >
                      <Trash2 size={15} strokeWidth={skin.iconStroke} />
                    </button>
                  )}
                </div>
              );
            })}
          </Surface>
        </div>
      </div>

      <AvatarCropSheet
        isOpen={Boolean(cropSrc)}
        imageSrc={cropSrc}
        onClose={() => setCropSrc(null)}
        onPickAnother={() => fileInputRef.current?.click()}
        onSave={(dataUrl) => {
          store.updateProfile({ avatarDataUrl: dataUrl });
          setCropSrc(null);
          onToast?.('Profile photo updated');
        }}
        onError={(msg) => onToast?.(msg)}
      />
    </Sheet>
  );
}
