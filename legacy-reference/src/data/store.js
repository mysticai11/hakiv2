/**
 * HAKI Single Source of Truth Store
 * - Unified state for Profiles, Per-Profile Active Workout Drafts, Workouts,
 *   Splits, Saved Routines, Custom Exercises, Custom Muscle Targets, Weights & Measurements.
 * - IndexedDB persistence (with localStorage mirror & Node memory fallback for tests).
 * - Full import/export compatibility with HAKI v1 & v2 (.json and encrypted .haki) + Routine Sharing.
 */

import { Preferences } from '@capacitor/preferences';
import { getDefaultSplit, SPLIT_PRESETS, WEEKDAY_LABELS, cloneSplit } from './templates.js';
import { getExerciseById, normalizeExerciseName } from './exercises.js';
import {
  createFullBody3DayProgram,
  normalizeProgram,
  resolveProgramDay,
  programToSplitShape,
  syncSplitEditIntoProgram,
  deriveProgramTargets,
  getProgramTrainingDaysCount,
} from './program.js';
import {
  computeE1RM,
  computeWorkoutVolumeKg,
  scaleSwapWeightKg,
  parseRepRange,
  buildWidgetSnapshot,
} from './analytics.js';
import { formatWeightNumber } from './formatters.js';
import {
  encryptVaultPayload,
  decryptVaultPayload,
  inspectBackupHeader,
  isEncryptedBackup,
} from './backupCrypto.js';
import { nativeBridge } from './native.js';

const IDB_NAME = 'haki_personal_v2';
const IDB_STORE = 'state';
const STATE_KEY = 'haki_v2_vault';
const DRAFT_KEY = 'haki_v2_active_draft';
const PREFS_KEY = 'haki_preferences';

export function getLocalDateKey(input = new Date()) {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createDefaultWeightGoal() {
  return {
    ratePctPerWeek: null, // optional user choice: 0.25 | 0.375 | 0.5
    mode: 'gain',
    dismissedDateKey: null,
    flatStreakCount: 0,
    lastEvaluatedDateKey: null,
  };
}

export function createProfile({ id, name = '', tagline = '', unit = 'kg', defaultRestSeconds = 90 } = {}) {
  const initialProgram = createFullBody3DayProgram([]);
  return {
    id: id || uid('prof'),
    name,
    tagline,
    unit: unit === 'lb' ? 'lb' : 'kg',
    defaultRestSeconds: Number(defaultRestSeconds) || 90,
    autoStartRest: true,
    hapticsEnabled: true,
    soundEnabled: false,
    weightIncrementKg: 2.5,
    weightIncrementLb: 5,
    preferKeypad: nativeBridge.isTouchDevice(),
    avatarDataUrl: null,
    showAvatarOnShareCards: false,
    hasCompletedSetup: false,
    hasDismissedEffortTip: false,
    lastBackupAt: null,
    createdAt: new Date().toISOString(),
    schemaVersion: 3,
    activeProgramId: initialProgram.id,
    program: initialProgram,
    split: programToSplitShape(initialProgram, []),
    routines: [],
    muscleTargets: {},
    weightGoal: createDefaultWeightGoal(),
    customExercises: [],
    workouts: [],
    weights: [],
    measurements: [],
  };
}

function normalizeWorkoutRecord(w, customExercises = []) {
  const dateKey = getLocalDateKey(w.dateKey || w.startTime || w.endTime || new Date());
  const durationMinutes = Number(w.durationMinutes)
    || (Number(w.durationSeconds) > 0 ? Math.max(1, Math.round(w.durationSeconds / 60)) : 45);
  const normalizedExercises = (Array.isArray(w.exercises) ? w.exercises : []).map(ex => {
    const catEx = getExerciseById(ex.exerciseId || ex.id, customExercises);
    const exId = ex.exerciseId || catEx?.id || ex.id;
    const rawName = ex.name || catEx?.name || 'Exercise';
    return {
      id: ex.id || catEx?.id || uid('ex'),
      exerciseId: exId,
      name: normalizeExerciseName(exId, rawName),
      primaryMuscle: ex.primaryMuscle || ex.muscle || catEx?.primaryMuscle || 'other',
      secondaryMuscle: ex.secondaryMuscle || catEx?.secondaryMuscle || undefined,
      equipment: ex.equipment || catEx?.equipment || 'barbell',
      bilateralDumbbell: Boolean(ex.bilateralDumbbell || catEx?.bilateralDumbbell),
      bodyweight: Boolean(ex.bodyweight || catEx?.bodyweight),
      supersetGroup: ex.supersetGroup || null,
      restSeconds: Number(ex.restSeconds || ex.rest || catEx?.rest) || 90,
      sets: (Array.isArray(ex.sets) ? ex.sets : []).map((s, idx) => ({
        id: s.id || uid('set'),
        setNumber: s.setNumber || idx + 1,
        setType: ['warmup', 'dropset', 'failure'].includes(s.setType) ? s.setType : (s.isWarmup ? 'warmup' : 'working'),
        weightKg: s.weightKg === null || s.weightKg === '' ? null : Math.max(0, Number(s.weightKg) || 0),
        reps: Math.max(0, Math.round(Number(s.reps) || 0)),
        rir: s.rir === '' || s.rir == null ? 2 : Math.max(0, Math.min(5, Number(s.rir) || 0)),
        note: s.note || '',
        isCompleted: s.isCompleted !== false,
        isPR: Boolean(s.isPR),
        isFirstRecord: Boolean(s.isFirstRecord),
      }))
    };
  });
  return {
    id: w.id || uid('wk'),
    name: w.name || w.title || 'Workout',
    dateKey,
    startTime: w.startTime || `${dateKey}T12:00:00`,
    endTime: w.endTime || `${dateKey}T12:45:00`,
    durationMinutes,
    durationSeconds: Number(w.durationSeconds) || durationMinutes * 60,
    notes: w.notes || '',
    programId: w.programId || null,
    programDayId: w.programDayId || null,
    programWeek: w.programWeek != null && Number.isFinite(Number(w.programWeek)) ? Number(w.programWeek) : null,
    isFreestyle: Boolean(w.isFreestyle),
    isCompleted: true,
    hasPR: Boolean(w.hasPR || normalizedExercises.some(ex => (ex.sets || []).some(s => s.isPR))),
    totalVolumeKg: computeWorkoutVolumeKg({ exercises: normalizedExercises }),
    exercises: normalizedExercises,
  };
}

class HakiStore {
  constructor() {
    this.theme = this._readInitialTheme();
    this.profiles = [createProfile({ id: 'default', name: '' })];
    this.activeProfileId = 'default';
    this._draftsByProfile = {};
    this.listeners = new Set();
    this.initialized = false;
    this._db = null;
    this._saveTimer = null;
    this._widgetSyncTimer = null;
    this._pbCache = null;
    this._nodeMemory = new Map();
  }

  get activeSession() {
    return this._draftsByProfile[this.activeProfileId] || null;
  }

  set activeSession(val) {
    if (val) {
      this._draftsByProfile[this.activeProfileId] = val;
    } else {
      delete this._draftsByProfile[this.activeProfileId];
    }
  }

  _readInitialTheme() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.theme === 'light' || parsed?.theme === 'dark') return parsed.theme;
        }
        const legacy = localStorage.getItem('haki_theme');
        if (legacy === 'light' || legacy === 'dark') return legacy;
      }
    } catch {}
    return 'dark';
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    this.listeners.forEach(fn => {
      try { fn(this); } catch {}
    });
    if (this.initialized) {
      this._scheduleWidgetSync();
    }
  }

  _scheduleWidgetSync(restTimerState = null) {
    if (!nativeBridge.isNative) return;
    if (this._widgetSyncTimer) clearTimeout(this._widgetSyncTimer);
    this._widgetSyncTimer = setTimeout(() => {
      this._widgetSyncTimer = null;
      const payload = buildWidgetSnapshot(this.activeProfile, {
        activeSession: this.activeSession,
        restTimerState,
      });
      nativeBridge.syncWidgetData(payload);
    }, 1200);
  }

  get activeProfile() {
    return this.profiles.find(p => p.id === this.activeProfileId) || this.profiles[0];
  }

  async _openIdb() {
    if (typeof indexedDB === 'undefined') return null;
    if (this._db) return this._db;
    try {
      this._db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this._db;
    } catch {
      return null;
    }
  }

  async _readRaw(key) {
    const db = await this._openIdb();
    if (db) {
      try {
        const record = await new Promise((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, 'readonly');
          const req = tx.objectStore(IDB_STORE).get(key);
          req.onsuccess = () => resolve(req.result?.value ?? null);
          req.onerror = () => reject(req.error);
        });
        if (record !== null) return record;
      } catch {}
    }
    try {
      const pref = await Preferences.get({ key });
      if (pref?.value) return JSON.parse(pref.value);
    } catch {}
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(key);
        if (raw) return JSON.parse(raw);
      }
    } catch {}
    return this._nodeMemory.get(key) ?? null;
  }

  async _writeRaw(key, value) {
    this._nodeMemory.set(key, value);
    let idbOk = false;
    const db = await this._openIdb();
    if (db) {
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put({ key, value });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
        idbOk = true;
      } catch {}
    }
    if (!idbOk) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, JSON.stringify(value));
        }
      } catch {}
    }
    if (nativeBridge.isNative) {
      try {
        const serialized = JSON.stringify(value);
        if (serialized.length < 400000) {
          await Preferences.set({ key, value: serialized });
        }
      } catch {}
    }
  }

  async _removeRaw(key) {
    this._nodeMemory.delete(key);
    const db = await this._openIdb();
    if (db) {
      try {
        await new Promise((resolve) => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      } catch {}
    }
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch {}
    try {
      await Preferences.remove({ key });
    } catch {}
  }

  _migrateProfileData(p, rootVersion = 2) {
    const custom = Array.isArray(p.customExercises) ? p.customExercises : [];
    const routines = Array.isArray(p.routines) ? [...p.routines] : [];
    const effectiveVersion = Number(p.schemaVersion) || Number(rootVersion) || 2;
    const isPreV3 = effectiveVersion < 3 && !p.program;

    let program;
    let activeProgramId;
    let split;

    if (isPreV3) {
      const oldSplit = p.split && p.split.days ? cloneSplit(p.split) : null;
      if (oldSplit) {
        const oldName = oldSplit.name || '5-Day Hypertrophy';
        const oldSourceId = oldSplit.id || 'science_5day';
        const alreadySaved = routines.some(
          r => r?.kind === 'split' && (r.sourceSplitId === oldSourceId || r.name === oldName)
        );
        if (!alreadySaved) {
          routines.unshift({
            id: uid('rtn'),
            kind: 'split',
            sourceSplitId: oldSourceId,
            name: oldName,
            split: oldSplit,
            exercises: [],
            createdAt: new Date().toISOString(),
          });
        }
      }
      program = createFullBody3DayProgram(custom);
      activeProgramId = program.id;
      split = programToSplitShape(program, custom);
    } else {
      program = normalizeProgram(p.program, custom);
      activeProgramId = p.activeProgramId === program.id ? program.id : (p.activeProgramId || null);
      if (activeProgramId === program.id) {
        split = programToSplitShape(program, custom);
      } else {
        split = p.split && p.split.days ? p.split : getDefaultSplit();
      }
    }

    const normalizedRoutines = routines.map(r => {
      if (!r) return r;
      if (r.kind === 'split' && r.split) {
        return r;
      }
      return {
        ...r,
        exercises: Array.isArray(r.exercises)
          ? r.exercises.map(ex => ({
              ...ex,
              name: normalizeExerciseName(ex.exerciseId || ex.id, ex.name),
            }))
          : [],
      };
    });

    const defaults = createProfile(p);
    return {
      ...defaults,
      ...p,
      schemaVersion: 3,
      activeProgramId,
      program,
      split,
      routines: normalizedRoutines,
      muscleTargets: p.muscleTargets && typeof p.muscleTargets === 'object' ? p.muscleTargets : {},
      weightGoal: { ...createDefaultWeightGoal(), ...(p.weightGoal && typeof p.weightGoal === 'object' ? p.weightGoal : {}) },
      hasDismissedEffortTip: Boolean(p.hasDismissedEffortTip),
      customExercises: custom,
      workouts: Array.isArray(p.workouts) ? p.workouts.map(w => normalizeWorkoutRecord(w, custom)) : [],
      weights: Array.isArray(p.weights) ? p.weights : [],
      measurements: Array.isArray(p.measurements) ? p.measurements : [],
      preferKeypad: typeof p.preferKeypad === 'boolean' ? p.preferKeypad : nativeBridge.isTouchDevice(),
      hapticsEnabled: p.hapticsEnabled !== false,
      soundEnabled: p.soundEnabled === true,
      hasCompletedSetup: p.hasCompletedSetup ?? Boolean((p.workouts && p.workouts.length > 0) || (p.weights && p.weights.length > 0)),
    };
  }

  async init() {
    if (this.initialized) return;
    const saved = await this._readRaw(STATE_KEY);
    let migratedFromOlderSchema = false;
    if (saved && Array.isArray(saved.profiles) && saved.profiles.length > 0) {
      const rootVersion = Number(saved.version) || 2;
      migratedFromOlderSchema = rootVersion < 3 || saved.profiles.some(p => !(Number(p.schemaVersion) >= 3) && !p.program);
      this.profiles = saved.profiles.map(p => this._migrateProfileData(p, rootVersion));
      this.activeProfileId = saved.activeProfileId || this.profiles[0].id;
      if (saved.theme === 'light' || saved.theme === 'dark') {
        this.theme = saved.theme;
      }
    } else {
      await this._migrateLegacyIfPresent();
    }

    if (migratedFromOlderSchema) {
      await this.persist();
    }

    const draft = await this._readRaw(DRAFT_KEY);
    if (draft) {
      if (draft.byProfile && typeof draft.byProfile === 'object') {
        this._draftsByProfile = draft.byProfile;
      } else if (draft.id && !draft.isCompleted) {
        this._draftsByProfile[this.activeProfileId] = draft;
      }
    }

    this._syncThemePrefs(this.theme);
    const active = this.activeProfile;
    nativeBridge.setFeedbackPrefs({
      hapticsEnabled: active?.hapticsEnabled !== false,
      soundEnabled: active?.soundEnabled === true,
    });
    this.initialized = true;
    this._notify();
  }

  async _migrateLegacyIfPresent() {
    try {
      if (typeof localStorage === 'undefined') return;
      const legacyProfRaw = localStorage.getItem('haki_user_profile');
      if (!legacyProfRaw) return;
      const legacyProf = JSON.parse(legacyProfRaw);
      const prof = createProfile({
        id: 'default',
        name: legacyProf.name || '',
        tagline: legacyProf.tagline || '',
        unit: legacyProf.unitPreference || 'kg',
      });
      prof.avatarDataUrl = legacyProf.avatarDataUrl || null;
      prof.showAvatarOnShareCards = legacyProf.showAvatarOnShareCards !== false;
      this.profiles = [prof];
      this.activeProfileId = prof.id;
      await this.persist();
    } catch {}
  }

  _syncThemePrefs(theme) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PREFS_KEY, JSON.stringify({ theme }));
        localStorage.setItem('haki_theme', theme);
      }
    } catch {}
    try {
      Preferences.set({ key: PREFS_KEY, value: JSON.stringify({ theme }) }).catch(() => {});
    } catch {}
    nativeBridge.syncTheme(theme);
  }

  async persist() {
    await this._writeRaw(STATE_KEY, {
      version: 3,
      theme: this.theme,
      activeProfileId: this.activeProfileId,
      profiles: this.profiles,
      updatedAt: new Date().toISOString(),
    });
  }

  _schedulePersist() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this.persist().catch(() => {});
    }, 120);
  }

  _schedulePersistDraft() {
    if (this._draftSaveTimer) clearTimeout(this._draftSaveTimer);
    this._draftSaveTimer = setTimeout(() => {
      this._draftSaveTimer = null;
      this.persistDraft().catch(() => {});
    }, 500);
  }

  flushPendingWrites() {
    if (this._draftSaveTimer) {
      clearTimeout(this._draftSaveTimer);
      this._draftSaveTimer = null;
      this.persistDraft().catch(() => {});
    }
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
      this.persist().catch(() => {});
    }
  }

  async persistDraft() {
    if (this._draftSaveTimer) {
      clearTimeout(this._draftSaveTimer);
      this._draftSaveTimer = null;
    }
    if (Object.keys(this._draftsByProfile).length > 0) {
      await this._writeRaw(DRAFT_KEY, { byProfile: this._draftsByProfile });
    } else {
      await this._removeRaw(DRAFT_KEY);
    }
  }

  // ── Theme & Settings ──────────────────────────────────────────────────────

  setTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    this.theme = next;
    this._syncThemePrefs(next);
    this._schedulePersist();
    this._notify();
  }

  // ── Profiles (Isolated Active Workouts per Profile) ───────────────────────

  _syncActiveFeedbackPrefs() {
    const p = this.activeProfile;
    nativeBridge.setFeedbackPrefs({
      hapticsEnabled: p?.hapticsEnabled !== false,
      soundEnabled: p?.soundEnabled === true,
    });
  }

  updateProfile(patch) {
    const p = this.activeProfile;
    Object.assign(p, patch);
    this._syncActiveFeedbackPrefs();
    this._schedulePersist();
    this._notify();
  }

  switchProfile(profileId) {
    if (!this.profiles.some(p => p.id === profileId)) return;
    this.activeProfileId = profileId;
    this._syncActiveFeedbackPrefs();
    this._schedulePersist();
    this._notify();
  }

  addProfile({ name, tagline = '', unit = 'kg' }) {
    const prof = createProfile({
      name: (name || '').trim(),
      tagline: (tagline || '').trim(),
      unit,
    });
    this.profiles.push(prof);
    this.activeProfileId = prof.id;
    this._syncActiveFeedbackPrefs();
    this.persist();
    this._notify();
    return prof;
  }

  deleteProfile(profileId) {
    if (this.profiles.length <= 1) return false;
    delete this._draftsByProfile[profileId];
    this.profiles = this.profiles.filter(p => p.id !== profileId);
    if (this.activeProfileId === profileId) {
      this.activeProfileId = this.profiles[0].id;
    }
    this._syncActiveFeedbackPrefs();
    this.persistDraft();
    this.persist();
    this._notify();
    return true;
  }

  hasDraftForProfile(profileId) {
    return Boolean(this._draftsByProfile[profileId]);
  }

  // ── Custom Exercises & Muscle Targets ─────────────────────────────────────

  addCustomExercise({ name, primaryMuscle = 'chest', secondaryMuscle = '', equipment = 'machine', sets = 3, reps = '8-12', rest = 90, cue = '', bilateralDumbbell = false }) {
    const cleanName = (name || '').trim();
    if (!cleanName) return null;
    const item = {
      id: uid('cex'),
      isCustom: true,
      name: cleanName,
      primaryMuscle,
      secondaryMuscle: secondaryMuscle || undefined,
      equipment,
      bodyweight: equipment === 'bodyweight',
      bilateralDumbbell: equipment === 'dumbbell' ? Boolean(bilateralDumbbell) : false,
      sets: Math.max(1, Math.min(10, Number(sets) || 3)),
      reps: (reps || '8-12').trim(),
      rest: Math.max(15, Math.min(300, Number(rest) || 90)),
      cue: (cue || '').trim(),
    };
    this.activeProfile.customExercises = [item, ...(this.activeProfile.customExercises || [])];
    this._pbCache = null;
    this.persist();
    this._notify();
    return item;
  }

  updateCustomExercise(id, patch) {
    const list = this.activeProfile.customExercises || [];
    const idx = list.findIndex(c => c.id === id);
    if (idx < 0) return null;
    const nextEq = patch.equipment || list[idx].equipment;
    list[idx] = {
      ...list[idx],
      ...patch,
      id,
      bodyweight: nextEq === 'bodyweight',
    };
    this.activeProfile.customExercises = [...list];
    this.persist();
    this._notify();
    return list[idx];
  }

  deleteCustomExercise(id) {
    const list = this.activeProfile.customExercises || [];
    const next = list.filter(c => c.id !== id);
    if (next.length === list.length) return false;
    this.activeProfile.customExercises = next;
    this.persist();
    this._notify();
    return true;
  }

  updateMuscleTargets(targets) {
    this.activeProfile.muscleTargets = { ...(this.activeProfile.muscleTargets || {}), ...targets };
    this.persist();
    this._notify();
  }

  // ── Weekly Split, Active Program & Named Routines ─────────────────────────

  getProgram() {
    const prof = this.activeProfile;
    if (!prof?.program) return null;
    return prof.program;
  }

  getActiveProgram() {
    const prof = this.activeProfile;
    if (!prof?.activeProgramId || !prof?.program) return null;
    if (prof.activeProgramId !== prof.program.id) return null;
    return prof.program;
  }

  getWeeklyGoalTarget() {
    const activeProg = this.getActiveProgram();
    if (activeProg) {
      return getProgramTrainingDaysCount(activeProg);
    }
    const count = WEEKDAY_LABELS
      .map(wd => this.activeProfile.split?.days?.[wd.day] || this.activeProfile.split?.days?.[String(wd.day)])
      .filter(d => d && !d.isRest)
      .length;
    return count || 4;
  }

  getResolvedMuscleTargets() {
    const activeProg = this.getActiveProgram();
    const overrides = this.activeProfile.muscleTargets || {};
    if (activeProg?.targets) {
      const merged = { ...activeProg.targets };
      for (const [k, v] of Object.entries(overrides)) {
        if (Number.isFinite(Number(v))) {
          merged[k] = Number(v);
        }
      }
      return merged;
    }
    return overrides;
  }

  getSplitDay(dateKey = getLocalDateKey()) {
    const activeProg = this.getActiveProgram();
    if (activeProg) {
      return resolveProgramDay(activeProg, dateKey, this.activeProfile.customExercises || []);
    }
    const d = new Date(`${dateKey}T12:00:00`);
    const dow = Number.isNaN(d.getTime()) ? new Date().getDay() : d.getDay();
    const split = this.activeProfile.split || getDefaultSplit();
    const dayCfg = split.days?.[dow] || split.days?.[String(dow)];
    return dayCfg || { name: 'Rest Day', isRest: true, exercises: [] };
  }

  getNextScheduledWorkout(todayKey = getLocalDateKey()) {
    const activeProg = this.getActiveProgram();
    const split = activeProg
      ? programToSplitShape(activeProg, this.activeProfile.customExercises || [])
      : (this.activeProfile.split || getDefaultSplit());
    const trainingDays = WEEKDAY_LABELS
      .map(wd => ({ ...wd, cfg: split.days?.[wd.day] || split.days?.[String(wd.day)] }))
      .filter(d => d.cfg && !d.cfg.isRest);
    if (trainingDays.length === 0) return null;

    const workouts = [...(this.activeProfile.workouts || [])].sort(
      (a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.startTime || '').localeCompare(a.startTime || '')
    );
    if (workouts.length === 0) return trainingDays[0];

    for (const w of workouts.slice(0, 7)) {
      const idx = trainingDays.findIndex(d =>
        (w.programDayId && d.cfg.dayId && d.cfg.dayId === w.programDayId) ||
        d.cfg.name.toLowerCase() === (w.name || '').toLowerCase()
      );
      if (idx >= 0) {
        return trainingDays[(idx + 1) % trainingDays.length];
      }
    }

    const todayCfg = this.getSplitDay(todayKey);
    if (!todayCfg.isRest) {
      return trainingDays.find(d => d.cfg.name === todayCfg.name) || trainingDays[0];
    }
    return trainingDays[0];
  }

  applySplitPreset(presetId) {
    const preset = SPLIT_PRESETS.find(s => s.id === presetId);
    if (!preset) return;
    this.activeProfile.activeProgramId = null;
    this.activeProfile.split = cloneSplit(preset);
    this.persist();
    this._notify();
  }

  switchToProgram() {
    const custom = this.activeProfile.customExercises || [];
    const prog = this.activeProfile.program
      ? normalizeProgram(this.activeProfile.program, custom)
      : createFullBody3DayProgram(custom);
    this.activeProfile.program = prog;
    this.activeProfile.activeProgramId = prog.id;
    this.activeProfile.split = programToSplitShape(prog, custom);
    this.persist();
    this._notify();
    return prog;
  }

  switchToSavedSplit(routineId) {
    const list = this.activeProfile.routines || [];
    const found = list.find(r => r.id === routineId && r.kind === 'split' && r.split?.days);
    if (!found) return null;
    this.activeProfile.activeProgramId = null;
    this.activeProfile.split = cloneSplit(found.split);
    this.persist();
    this._notify();
    return this.activeProfile.split;
  }

  updateProgramBlock(patch = {}) {
    const custom = this.activeProfile.customExercises || [];
    const baseProg = this.activeProfile.program
      ? normalizeProgram(this.activeProfile.program, custom)
      : createFullBody3DayProgram(custom);
    const prevBlock = baseProg.block;
    const nextBlock = {
      startDate: typeof patch.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(patch.startDate)
        ? patch.startDate
        : prevBlock.startDate,
      lengthWeeks: patch.lengthWeeks !== undefined
        ? Math.max(1, Math.min(52, Math.round(Number(patch.lengthWeeks) || prevBlock.lengthWeeks)))
        : prevBlock.lengthWeeks,
      deload: patch.deload && typeof patch.deload === 'object'
        ? {
            enabled: Boolean(patch.deload.enabled),
            week: Math.max(1, Math.round(Number(patch.deload.week) || prevBlock.deload.week)),
            setMultiplier: Math.max(0.25, Math.min(1, Number(patch.deload.setMultiplier) || prevBlock.deload.setMultiplier)),
          }
        : prevBlock.deload,
    };
    const nextProg = normalizeProgram({ ...baseProg, block: nextBlock }, custom);
    this.activeProfile.program = nextProg;
    if (this.activeProfile.activeProgramId === nextProg.id) {
      this.activeProfile.split = programToSplitShape(nextProg, custom);
    }
    this.persist();
    this._notify();
    return nextProg;
  }

  updateWeightGoal(patch = {}) {
    const prev = { ...createDefaultWeightGoal(), ...(this.activeProfile.weightGoal || {}) };
    this.activeProfile.weightGoal = {
      ...prev,
      ...patch,
    };
    this.persist();
    this._notify();
    return this.activeProfile.weightGoal;
  }

  dismissWeightNudge(dateKey = getLocalDateKey()) {
    return this.updateWeightGoal({ dismissedDateKey: dateKey });
  }

  dismissEffortTip() {
    this.activeProfile.hasDismissedEffortTip = true;
    this.persist();
    this._notify();
  }

  updateSplitDay(dayOfWeek, dayConfig) {
    const custom = this.activeProfile.customExercises || [];
    const activeProg = this.getActiveProgram();
    if (activeProg) {
      const nextProg = syncSplitEditIntoProgram(activeProg, dayOfWeek, dayConfig, custom);
      nextProg.targets = deriveProgramTargets(nextProg, custom);
      this.activeProfile.program = nextProg;
      this.activeProfile.split = programToSplitShape(nextProg, custom);
    } else {
      if (!this.activeProfile.split) {
        this.activeProfile.split = getDefaultSplit();
      }
      this.activeProfile.split.id = 'custom';
      this.activeProfile.split.name = 'Custom Split';
      this.activeProfile.split.days[dayOfWeek] = {
        name: dayConfig.name || 'Training Day',
        isRest: Boolean(dayConfig.isRest),
        exercises: Array.isArray(dayConfig.exercises) ? dayConfig.exercises : [],
      };
    }
    this.persist();
    this._notify();
  }

  saveAsRoutine(source, nameOverride = '') {
    if (!source) return null;
    const cleanName = (nameOverride || source.name || 'Custom Routine').trim().slice(0, 36) || 'Custom Routine';
    const exercises = (source.exercises || []).map(ex => ({
      id: ex.exerciseId || ex.id,
      name: ex.name,
      muscle: ex.primaryMuscle || ex.muscle || 'other',
      sets: Math.max(1, (Array.isArray(ex.sets) ? ex.sets.filter(s => s.setType !== 'warmup').length : Number(ex.sets)) || 3),
      reps: ex.repsTarget || ex.reps || '8-12',
      rest: ex.restSeconds || ex.rest || 90,
      cue: ex.cue || '',
      supersetGroup: ex.supersetGroup || null,
    }));
    const routine = {
      id: uid('rtn'),
      name: cleanName,
      exercises,
      createdAt: new Date().toISOString(),
    };
    this.activeProfile.routines = [routine, ...(this.activeProfile.routines || [])];
    this.persist();
    this._notify();
    return routine;
  }

  updateRoutine(id, patch) {
    const list = this.activeProfile.routines || [];
    const idx = list.findIndex(r => r.id === id);
    if (idx === -1) return null;
    const prev = list[idx];
    const custom = this.activeProfile.customExercises || [];
    const nextRoutine = {
      ...prev,
      ...patch,
      id: prev.id,
      name: patch?.name !== undefined ? (String(patch.name).trim() || prev.name) : prev.name,
      exercises: Array.isArray(patch?.exercises)
        ? patch.exercises.map(ex => {
            const exId = ex.exerciseId || ex.id;
            const cat = getExerciseById(exId, custom);
            const repsStr = ex.reps || ex.repRange || cat?.reps || '8-12';
            const restSec = Math.max(15, Number(ex.restSeconds ?? ex.rest ?? cat?.rest) || 90);
            return {
              id: exId,
              exerciseId: exId,
              name: ex.name || cat?.name || 'Exercise',
              muscle: ex.primaryMuscle || ex.muscle || cat?.primaryMuscle || 'other',
              primaryMuscle: ex.primaryMuscle || ex.muscle || cat?.primaryMuscle || 'other',
              secondaryMuscle: ex.secondaryMuscle || cat?.secondaryMuscle || undefined,
              equipment: ex.equipment || cat?.equipment || undefined,
              bilateralDumbbell: Boolean(ex.bilateralDumbbell ?? cat?.bilateralDumbbell),
              bodyweight: Boolean(ex.bodyweight ?? cat?.bodyweight),
              sets: Math.max(1, Number(ex.sets) || 3),
              reps: repsStr,
              repRange: repsStr,
              rest: restSec,
              restSeconds: restSec,
              cue: ex.cue ?? cat?.cue ?? '',
              supersetGroup: ex.supersetGroup || null,
            };
          })
        : prev.exercises,
    };
    const nextList = list.slice();
    nextList[idx] = nextRoutine;
    this.activeProfile.routines = nextList;
    this.persist();
    this._notify();
    return nextRoutine;
  }

  deleteRoutine(id) {
    const before = this.activeProfile.routines || [];
    const next = before.filter(r => r.id !== id);
    if (next.length === before.length) return false;
    this.activeProfile.routines = next;
    this.persist();
    this._notify();
    return true;
  }

  exportRoutineShare(routineOrSplit, kind = 'routine') {
    if (kind === 'split') {
      return JSON.stringify({
        hakiShare: 'split_v1',
        name: routineOrSplit.name || 'Custom Split',
        split: routineOrSplit,
      }, null, 2);
    }
    return JSON.stringify({
      hakiShare: 'routine_v1',
      name: routineOrSplit.name || 'Shared Routine',
      exercises: routineOrSplit.exercises || [],
    }, null, 2);
  }

  importRoutineShare(rawText) {
    const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
    if (parsed?.hakiShare === 'split_v1' && parsed.split?.days) {
      this.activeProfile.split = cloneSplit(parsed.split);
      this.persist();
      this._notify();
      return { kind: 'split', name: this.activeProfile.split.name };
    }
    if (parsed?.hakiShare === 'routine_v1' && Array.isArray(parsed.exercises)) {
      const created = this.saveAsRoutine({ name: parsed.name, exercises: parsed.exercises });
      return { kind: 'routine', name: created?.name };
    }
    throw new Error('Unrecognized HAKI routine or split code');
  }

  // ── Workout Session Logger ────────────────────────────────────────────────

  _getLastExercisePerformance(exerciseId) {
    const workouts = [...(this.activeProfile.workouts || [])]
      .sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.startTime || '').localeCompare(a.startTime || ''));
    for (const w of workouts) {
      const found = (w.exercises || []).find(e => e.exerciseId === exerciseId || e.id === exerciseId);
      if (found && Array.isArray(found.sets)) {
        const working = found.sets.filter(s => s.isCompleted && s.setType !== 'warmup');
        if (working.length > 0) return working;
      }
    }
    return null;
  }

  _buildSessionExercise(exSpec) {
    const custom = this.activeProfile.customExercises;
    const unit = this.activeProfile.unit === 'lb' ? 'lb' : 'kg';
    const cat = getExerciseById(exSpec.exerciseId || exSpec.id, custom);
    const exId = cat?.id || exSpec.exerciseId || exSpec.id || uid('ex');
    const prevSets = this._getLastExercisePerformance(exId);
    const numSets = Math.max(1, Number(exSpec.sets || cat?.sets) || 3);
    const repTargetStr = exSpec.reps || exSpec.repRange || cat?.reps || '8-12';
    const { repMin } = parseRepRange(repTargetStr);
    const isBW = Boolean(exSpec.bodyweight || cat?.bodyweight || (exSpec.equipment || cat?.equipment) === 'bodyweight');
    const sets = [];
    for (let i = 0; i < numSets; i++) {
      const prev = prevSets?.[i] || prevSets?.[prevSets.length - 1];
      sets.push({
        id: uid('set'),
        setNumber: i + 1,
        setType: 'working',
        weightKg: prev ? prev.weightKg : 0,
        reps: prev ? prev.reps : repMin,
        rir: prev?.rir ?? 2,
        isCompleted: false,
      });
    }
    let bestPrevSet = prevSets?.[0] || null;
    if (prevSets && prevSets.length > 1) {
      bestPrevSet = prevSets.reduce((best, cur) => {
        const curScore = Number(cur.weightKg) > 0 ? computeE1RM(cur.weightKg, cur.reps) : Number(cur.reps) || 0;
        const bestScore = Number(best.weightKg) > 0 ? computeE1RM(best.weightKg, best.reps) : Number(best.reps) || 0;
        return curScore > bestScore ? cur : best;
      }, prevSets[0]);
    }
    const previousBest = bestPrevSet
      ? (Number(bestPrevSet.weightKg) > 0
        ? (isBW ? `BW +${formatWeightNumber(bestPrevSet.weightKg, unit)} ${unit} × ${bestPrevSet.reps}` : `${formatWeightNumber(bestPrevSet.weightKg, unit)} ${unit} × ${bestPrevSet.reps}`)
        : `BW × ${bestPrevSet.reps}`)
      : null;
    return {
      id: uid('se'),
      exerciseId: exId,
      name: normalizeExerciseName(exId, exSpec.name || cat?.name || 'Exercise'),
      primaryMuscle: exSpec.muscle || exSpec.primaryMuscle || cat?.primaryMuscle || 'other',
      secondaryMuscle: exSpec.secondaryMuscle || cat?.secondaryMuscle || undefined,
      equipment: exSpec.equipment || cat?.equipment || 'barbell',
      bilateralDumbbell: Boolean(exSpec.bilateralDumbbell || cat?.bilateralDumbbell),
      bodyweight: Boolean(exSpec.bodyweight || cat?.bodyweight),
      supersetGroup: exSpec.supersetGroup || null,
      repsTarget: repTargetStr,
      repMin: exSpec.repMin ?? repMin,
      repMax: exSpec.repMax ?? parseRepRange(repTargetStr).repMax,
      restSeconds: Number(exSpec.restSeconds || exSpec.rest || cat?.rest) || 90,
      increment: exSpec.increment != null && Number.isFinite(Number(exSpec.increment)) ? Number(exSpec.increment) : null,
      alternates: Array.isArray(exSpec.alternates) ? [...exSpec.alternates] : [],
      cue: exSpec.cue || cat?.cue || '',
      previousSets: prevSets ? prevSets.map(ps => ({ weightKg: ps.weightKg, reps: ps.reps, rir: ps.rir })) : [],
      previousBest,
      sets,
    };
  }

  startScheduledWorkout(dateKey = getLocalDateKey()) {
    const day = this.getSplitDay(dateKey);
    return this.startRoutine(day, dateKey, Boolean(day.isRest));
  }

  startRoutine(routineOrDay, dateKey = getLocalDateKey(), isFreestyle = false) {
    const exercises = (routineOrDay?.exercises || []).map(ex => this._buildSessionExercise(ex));
    const nowIso = new Date().toISOString();
    const activeProg = !isFreestyle ? this.getActiveProgram() : null;
    const isProgramDay = Boolean(
      activeProg &&
      (routineOrDay?.programId === activeProg.id || routineOrDay?.dayId)
    );
    this.activeSession = {
      id: uid('wk'),
      name: isFreestyle ? 'Freestyle Session' : (routineOrDay?.title || routineOrDay?.name || 'Workout'),
      dateKey,
      startTime: nowIso,
      startedAtMs: Date.now(),
      isPaused: false,
      pausedAtMs: null,
      totalPausedMs: 0,
      activeExerciseIndex: 0,
      isFreestyle: Boolean(isFreestyle),
      programId: isProgramDay ? activeProg.id : null,
      programDayId: isProgramDay ? (routineOrDay.dayId || null) : null,
      programWeek: isProgramDay && routineOrDay.weekNumber != null ? Number(routineOrDay.weekNumber) : null,
      notes: '',
      exercises,
    };
    nativeBridge.keepAwake();
    this.persistDraft();
    this._notify();
    return this.activeSession;
  }

  startFreestyleWorkout(dateKey = getLocalDateKey(), name = 'Freestyle Session') {
    const nowIso = new Date().toISOString();
    this.activeSession = {
      id: uid('wk'),
      name,
      dateKey,
      startTime: nowIso,
      startedAtMs: Date.now(),
      isPaused: false,
      pausedAtMs: null,
      totalPausedMs: 0,
      activeExerciseIndex: 0,
      isFreestyle: true,
      notes: '',
      exercises: [],
    };
    nativeBridge.keepAwake();
    this.persistDraft();
    this._notify();
    return this.activeSession;
  }

  startFromPastWorkout(pastWorkout, dateKey = getLocalDateKey()) {
    const exercises = (pastWorkout.exercises || []).map(ex => this._buildSessionExercise({
      exerciseId: ex.exerciseId || ex.id,
      name: ex.name,
      primaryMuscle: ex.primaryMuscle,
      secondaryMuscle: ex.secondaryMuscle,
      equipment: ex.equipment,
      bilateralDumbbell: ex.bilateralDumbbell,
      bodyweight: ex.bodyweight,
      sets: Math.max(1, (ex.sets || []).filter(s => s.setType !== 'warmup').length || 3),
      reps: ex.repsTarget || ex.reps,
      restSeconds: ex.restSeconds || 90,
      cue: ex.cue,
      supersetGroup: ex.supersetGroup || null,
    }));
    this.activeSession = {
      id: uid('wk'),
      name: pastWorkout.name || 'Workout',
      dateKey,
      startTime: new Date().toISOString(),
      startedAtMs: Date.now(),
      isPaused: false,
      pausedAtMs: null,
      totalPausedMs: 0,
      activeExerciseIndex: 0,
      isFreestyle: false,
      notes: '',
      exercises,
    };
    nativeBridge.keepAwake();
    this.persistDraft();
    this._notify();
    return this.activeSession;
  }

  swapSessionExercise(exIndex, picked) {
    if (!this.activeSession || !picked) return;
    this.updateActiveSession(s => {
      const oldEx = s.exercises[exIndex];
      if (!oldEx) return;
      const prevExId = oldEx.exerciseId;
      const oldCatalog = getExerciseById(prevExId, this.activeProfile.customExercises) || oldEx;
      const nextAlternates = Array.from(
        new Set([...(oldEx.alternates || []), prevExId].filter(id => id && id !== picked.id))
      );
      const keepProgramPrescription = Array.isArray(oldEx.alternates) && oldEx.alternates.includes(picked.id);
      oldEx.exerciseId = picked.id;
      oldEx.name = picked.name;
      oldEx.primaryMuscle = picked.primaryMuscle;
      oldEx.secondaryMuscle = picked.secondaryMuscle;
      oldEx.equipment = picked.equipment || 'barbell';
      oldEx.bilateralDumbbell = Boolean(picked.bilateralDumbbell);
      oldEx.bodyweight = Boolean(picked.bodyweight);
      oldEx.alternates = nextAlternates;
      if (!keepProgramPrescription) {
        oldEx.repsTarget = picked.reps || '8-12';
        oldEx.restSeconds = picked.rest || 90;
      }
      oldEx.cue = picked.cue || oldEx.cue || '';

      // Refresh previousSets + previousBest for the NEW exercise instead of keeping stale prev data!
      const newPrev = this._getLastExercisePerformance(picked.id);
      const unit = this.activeProfile.unit === 'lb' ? 'lb' : 'kg';
      oldEx.previousSets = newPrev ? newPrev.map(ps => ({ weightKg: ps.weightKg, reps: ps.reps, rir: ps.rir })) : [];
      if (newPrev && newPrev.length > 0) {
        const bestPrev = newPrev.reduce((best, cur) => {
          const curScore = Number(cur.weightKg) > 0 ? computeE1RM(cur.weightKg, cur.reps) : Number(cur.reps) || 0;
          const bestScore = Number(best.weightKg) > 0 ? computeE1RM(best.weightKg, best.reps) : Number(best.reps) || 0;
          return curScore > bestScore ? cur : best;
        }, newPrev[0]);
        oldEx.previousBest = Number(bestPrev.weightKg) > 0
          ? (oldEx.bodyweight
            ? `BW +${formatWeightNumber(bestPrev.weightKg, unit)} ${unit} × ${bestPrev.reps}`
            : `${formatWeightNumber(bestPrev.weightKg, unit)} ${unit} × ${bestPrev.reps}`)
          : `BW × ${bestPrev.reps}`;
      } else {
        oldEx.previousBest = null;
      }

      oldEx.sets.forEach((st, idx) => {
        if (!st.isCompleted) {
          if (newPrev && newPrev[idx]) {
            st.weightKg = newPrev[idx].weightKg;
            st.reps = newPrev[idx].reps;
          } else if (st.weightKg > 0) {
            st.weightKg = scaleSwapWeightKg(st.weightKg, oldCatalog, picked, unit);
          }
        }
      });
    });
  }

  getActiveElapsedSeconds() {
    const s = this.activeSession;
    if (!s || !s.startedAtMs) return 0;
    const pausedMs = Number(s.totalPausedMs) || 0;
    const endPoint = s.isPaused && s.pausedAtMs ? s.pausedAtMs : Date.now();
    return Math.max(0, Math.floor((endPoint - s.startedAtMs - pausedMs) / 1000));
  }

  toggleActiveWorkoutPause() {
    if (!this.activeSession) return;
    if (this.activeSession.isPaused) {
      const pauseDuration = this.activeSession.pausedAtMs
        ? Math.max(0, Date.now() - this.activeSession.pausedAtMs)
        : 0;
      this.activeSession.totalPausedMs = (Number(this.activeSession.totalPausedMs) || 0) + pauseDuration;
      this.activeSession.isPaused = false;
      this.activeSession.pausedAtMs = null;
    } else {
      this.activeSession.isPaused = true;
      this.activeSession.pausedAtMs = Date.now();
    }
    this.persistDraft();
    this._notify();
  }

  updateActiveSession(mutator) {
    if (!this.activeSession) return;
    const next = typeof structuredClone === 'function'
      ? structuredClone(this.activeSession)
      : JSON.parse(JSON.stringify(this.activeSession));
    mutator(next);
    this.activeSession = next;
    this._schedulePersistDraft();
    this._notify();
  }

  /**
   * Structural-sharing update targeting one exercise card without cloning sibling exercises.
   */
  updateActiveExercise(exIdx, mutator) {
    const cur = this.activeSession;
    const curEx = cur?.exercises?.[exIdx];
    if (!cur || !curEx) return;
    const nextExercises = cur.exercises.slice();
    const nextEx = {
      ...curEx,
      sets: Array.isArray(curEx.sets) ? curEx.sets.slice() : [],
    };
    nextExercises[exIdx] = nextEx;
    const nextSession = { ...cur, exercises: nextExercises };
    mutator(nextEx, nextSession);
    this.activeSession = nextSession;
    this._schedulePersistDraft();
    this._notify();
  }

  /**
   * Structural-sharing update targeting a single set row without cloning sibling exercises or sets.
   */
  updateActiveSet(exIdx, setIdx, mutator) {
    const cur = this.activeSession;
    const curEx = cur?.exercises?.[exIdx];
    const curSet = curEx?.sets?.[setIdx];
    if (!cur || !curEx || !curSet) return;
    const nextSets = curEx.sets.slice();
    const nextSet = { ...curSet };
    nextSets[setIdx] = nextSet;
    const nextEx = { ...curEx, sets: nextSets };
    const nextExercises = cur.exercises.slice();
    nextExercises[exIdx] = nextEx;
    const nextSession = { ...cur, exercises: nextExercises };
    mutator(nextSet, nextEx, nextSession);
    this.activeSession = nextSession;
    this._schedulePersistDraft();
    this._notify();
  }

  getPersonalBestMap(excludeWorkoutId = null) {
    const custom = this.activeProfile.customExercises || [];
    const workouts = this.activeProfile.workouts || [];
    if (
      excludeWorkoutId == null &&
      this._pbCache &&
      this._pbCache.profileId === this.activeProfileId &&
      this._pbCache.workoutsRef === workouts &&
      this._pbCache.workoutsLen === workouts.length &&
      this._pbCache.customRef === custom
    ) {
      return this._pbCache.map;
    }

    const best = new Map();
    for (const w of workouts) {
      if (excludeWorkoutId && w.id === excludeWorkoutId) continue;
      for (const ex of w.exercises || []) {
        const key = ex.exerciseId || ex.name;
        const cat = getExerciseById(key, custom);
        const primaryMuscle = ex.primaryMuscle || cat?.primaryMuscle || 'other';
        const isBW = Boolean(
          ex.bodyweight ||
          cat?.bodyweight ||
          ex.equipment === 'bodyweight' ||
          cat?.equipment === 'bodyweight'
        );
        for (const s of ex.sets || []) {
          if (!s.isCompleted || s.setType === 'warmup') continue;
          const wt = Number(s.weightKg) || 0;
          const reps = Number(s.reps) || 0;
          if (reps <= 0) continue;
          const e1rm = wt > 0 ? computeE1RM(wt, reps) : 0;
          const prev = best.get(key) || {
            e1rm: 0,
            maxBwReps: 0,
            weightKg: 0,
            reps: 0,
            bwDateKey: null,
            dateKey: w.dateKey,
            primaryMuscle,
            name: ex.name,
          };
          if (e1rm > prev.e1rm) {
            best.set(key, {
              ...prev,
              e1rm,
              weightKg: wt,
              reps,
              dateKey: w.dateKey,
              primaryMuscle,
              name: ex.name,
            });
          } else if (isBW && wt === 0 && reps > prev.maxBwReps) {
            best.set(key, {
              ...prev,
              maxBwReps: reps,
              bwDateKey: w.dateKey,
              dateKey: prev.e1rm > 0 ? prev.dateKey : w.dateKey,
              reps: prev.e1rm > 0 ? prev.reps : reps,
              primaryMuscle,
              name: ex.name,
            });
          }
        }
      }
    }
    if (excludeWorkoutId == null) {
      this._pbCache = {
        profileId: this.activeProfileId,
        workoutsRef: workouts,
        workoutsLen: workouts.length,
        customRef: custom,
        map: best,
      };
    }
    return best;
  }

  checkSetLivePR(exerciseIdOrName, weightKg, reps, isBodyweight = false) {
    const prevMap = this.getPersonalBestMap();
    const prev = prevMap.get(exerciseIdOrName);
    const w = Number(weightKg) || 0;
    const r = Number(reps) || 0;
    if (r <= 0) return { isPR: false, isBaseline: false };
    if (w > 0) {
      const e = computeE1RM(w, r);
      if (!prev || prev.e1rm === 0) return { isPR: false, isBaseline: true };
      return { isPR: e > prev.e1rm, isBaseline: false };
    }
    if (isBodyweight) {
      if (!prev || prev.maxBwReps === 0) return { isPR: false, isBaseline: true };
      return { isPR: r > prev.maxBwReps, isBaseline: false };
    }
    return { isPR: false, isBaseline: false };
  }

  _recalculateAllPRs() {
    this._pbCache = null;
    const custom = this.activeProfile.customExercises || [];
    const asc = [...(this.activeProfile.workouts || [])]
      .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || '') || (a.startTime || '').localeCompare(b.startTime || ''));

    const runningE1RM = new Map();
    const runningBwReps = new Map();

    for (const w of asc) {
      let workoutHasPR = false;
      for (const ex of w.exercises || []) {
        const key = ex.exerciseId || ex.name;
        const cat = getExerciseById(key, custom);
        const isBW = Boolean(ex.bodyweight || cat?.bodyweight);
        let bestE = runningE1RM.get(key) || 0;
        let bestBw = runningBwReps.get(key) || 0;
        let baselineMarked = bestE > 0 || bestBw > 0;

        for (const s of ex.sets || []) {
          if (!s.isCompleted || s.setType === 'warmup') {
            s.isPR = false;
            s.isFirstRecord = false;
            continue;
          }
          const wt = Number(s.weightKg) || 0;
          const rp = Number(s.reps) || 0;
          let isPR = false;
          let isFirstRecord = false;

          if (wt > 0 && rp > 0) {
            const e1rm = computeE1RM(wt, rp);
            if (bestE === 0) {
              bestE = e1rm;
              if (!baselineMarked) {
                isFirstRecord = true;
                baselineMarked = true;
              }
            } else if (e1rm > bestE) {
              bestE = e1rm;
              isPR = true;
              workoutHasPR = true;
            }
          } else if (isBW && rp > 0) {
            if (bestBw === 0) {
              bestBw = rp;
              if (!baselineMarked) {
                isFirstRecord = true;
                baselineMarked = true;
              }
            } else if (rp > bestBw) {
              bestBw = rp;
              isPR = true;
              workoutHasPR = true;
            }
          }
          s.isPR = isPR;
          s.isFirstRecord = isFirstRecord;
        }
        if (bestE > 0) runningE1RM.set(key, bestE);
        if (bestBw > 0) runningBwReps.set(key, bestBw);
      }
      w.hasPR = workoutHasPR;
    }

    this.activeProfile.workouts = asc.sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.startTime || '').localeCompare(a.startTime || ''));
  }

  finishActiveWorkout({ dateKey, durationMinutes, notes } = {}) {
    const session = this.activeSession;
    if (!session) return null;

    const finalDateKey = getLocalDateKey(dateKey || session.dateKey || new Date());
    const activeElapsedSec = session.startedAtMs ? this.getActiveElapsedSeconds() : 0;
    const elapsedMin = session.startedAtMs
      ? Math.max(1, Math.round(activeElapsedSec / 60))
      : 45;
    const mins = Math.max(1, Math.min(600, Math.round(Number(durationMinutes) || elapsedMin)));
    const exactSeconds = Number(durationMinutes) > 0
      ? mins * 60
      : (activeElapsedSec > 0 ? activeElapsedSec : mins * 60);

    const hasAnyCompleted = (session.exercises || []).some(ex => (ex.sets || []).some(s => s.isCompleted));
    const exercisesRaw = (session.exercises || [])
      .map(ex => {
        if (!hasAnyCompleted) return ex;
        const completedSets = (ex.sets || []).filter(s => s.isCompleted);
        if (completedSets.length === 0) return null;
        return {
          ...ex,
          sets: completedSets.map((s, idx) => ({ ...s, setNumber: idx + 1 })),
        };
      })
      .filter(Boolean);

    const completedRecord = normalizeWorkoutRecord({
      id: session.id || uid('wk'),
      name: session.name || 'Workout',
      dateKey: finalDateKey,
      startTime: session.startTime,
      endTime: new Date().toISOString(),
      durationMinutes: mins,
      durationSeconds: exactSeconds,
      notes: notes !== undefined ? String(notes).trim() : (session.notes || ''),
      programId: session.programId || null,
      programDayId: session.programDayId || null,
      programWeek: session.programWeek ?? null,
      isFreestyle: Boolean(session.isFreestyle),
      exercises: exercisesRaw,
    }, this.activeProfile.customExercises);

    this.activeProfile.workouts = [
      completedRecord,
      ...(this.activeProfile.workouts || []).filter(w => w.id !== completedRecord.id),
    ];
    this._recalculateAllPRs();
    const finalSaved = this.activeProfile.workouts.find(w => w.id === completedRecord.id) || completedRecord;

    this.activeSession = null;
    nativeBridge.allowSleep();
    this.persistDraft();
    this.persist();
    this._notify();
    return finalSaved;
  }

  discardActiveWorkout() {
    this.activeSession = null;
    nativeBridge.allowSleep();
    this.persistDraft();
    this._notify();
  }

  updateWorkout(workoutId, patch) {
    const list = this.activeProfile.workouts || [];
    const idx = list.findIndex(w => w.id === workoutId);
    if (idx < 0) return null;
    const updated = normalizeWorkoutRecord({ ...list[idx], ...patch }, this.activeProfile.customExercises);
    list[idx] = updated;
    this.activeProfile.workouts = [...list];
    this._recalculateAllPRs();
    const res = this.activeProfile.workouts.find(w => w.id === workoutId) || updated;
    this.persist();
    this._notify();
    return res;
  }

  deleteWorkout(workoutId) {
    const existing = (this.activeProfile.workouts || []).find(w => w.id === workoutId);
    if (!existing) return null;
    this.activeProfile.workouts = (this.activeProfile.workouts || []).filter(w => w.id !== workoutId);
    this._recalculateAllPRs();
    this.persist();
    this._notify();
    return existing;
  }

  restoreWorkout(workoutRecord) {
    if (!workoutRecord) return;
    this.activeProfile.workouts = [
      normalizeWorkoutRecord(workoutRecord, this.activeProfile.customExercises),
      ...(this.activeProfile.workouts || []).filter(w => w.id !== workoutRecord.id),
    ];
    this._recalculateAllPRs();
    this.persist();
    this._notify();
  }

  // ── Body Weight & Measurements ────────────────────────────────────────────

  logWeight({ dateKey = getLocalDateKey(), weightKg, note = '' }) {
    const val = Number(weightKg);
    if (!Number.isFinite(val) || val <= 0 || val > 500) return null;
    const dk = getLocalDateKey(dateKey);
    const entry = {
      id: uid('wt'),
      dateKey: dk,
      weightKg: Math.round(val * 100) / 100,
      note: (note || '').trim(),
      createdAt: new Date().toISOString(),
    };
    this.activeProfile.weights = [
      entry,
      ...(this.activeProfile.weights || []),
    ].sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
    this.persist();
    this._notify();
    return entry;
  }

  deleteWeight(id) {
    const existing = (this.activeProfile.weights || []).find(w => w.id === id);
    if (!existing) return null;
    this.activeProfile.weights = (this.activeProfile.weights || []).filter(w => w.id !== id);
    this.persist();
    this._notify();
    return existing;
  }

  logMeasurement({ dateKey = getLocalDateKey(), waistCm, chestCm, armsCm, thighsCm, hipsCm, neckCm, bodyFatPct, note = '' }) {
    const dk = getLocalDateKey(dateKey);
    const cleanNum = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
    };
    const entry = {
      id: uid('meas'),
      dateKey: dk,
      waistCm: cleanNum(waistCm),
      chestCm: cleanNum(chestCm),
      armsCm: cleanNum(armsCm),
      thighsCm: cleanNum(thighsCm),
      hipsCm: cleanNum(hipsCm),
      neckCm: cleanNum(neckCm),
      bodyFatPct: cleanNum(bodyFatPct),
      note: (note || '').trim(),
      createdAt: new Date().toISOString(),
    };
    this.activeProfile.measurements = [
      entry,
      ...(this.activeProfile.measurements || []),
    ].sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
    this.persist();
    this._notify();
    return entry;
  }

  deleteMeasurement(id) {
    const existing = (this.activeProfile.measurements || []).find(m => m.id === id);
    if (!existing) return null;
    this.activeProfile.measurements = (this.activeProfile.measurements || []).filter(m => m.id !== id);
    this.persist();
    this._notify();
    return existing;
  }

  // ── Queries & Stats ───────────────────────────────────────────────────────

  getStreakDays() {
    const dates = new Set((this.activeProfile.workouts || []).map(w => w.dateKey));
    if (dates.size === 0) return 0;
    let streak = 0;
    const cursor = new Date();
    if (!dates.has(getLocalDateKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (dates.has(getLocalDateKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  getWorkoutStatsForRange(days = 7) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffKey = getLocalDateKey(cutoff);
    const recent = (this.activeProfile.workouts || []).filter(w => w.dateKey >= cutoffKey);
    let sets = 0;
    let volumeKg = 0;
    let minutes = 0;
    for (const w of recent) {
      minutes += Number(w.durationMinutes) || 0;
      volumeKg += computeWorkoutVolumeKg(w);
      for (const ex of w.exercises || []) {
        for (const s of ex.sets || []) {
          if (s.isCompleted && s.setType !== 'warmup') {
            sets++;
          }
        }
      }
    }
    return { sessions: recent.length, sets, volumeKg: Math.round(volumeKg), minutes };
  }

  // ── Backup Export & Import (.json + encrypted .haki) ──────────────────────

  exportVaultBundle() {
    const prof = this.activeProfile;
    prof.lastBackupAt = new Date().toISOString();
    this._schedulePersist();
    this._notify();
    return {
      app: 'haki',
      version: '3.0.0',
      schemaVersion: 3,
      exportedAt: prof.lastBackupAt,
      theme: this.theme,
      activeProfileId: this.activeProfileId,
      profiles: this.profiles,
      profile: {
        name: prof.name,
        tagline: prof.tagline,
        unitPreference: prof.unit,
        avatarDataUrl: prof.avatarDataUrl,
        showAvatarOnShareCards: prof.showAvatarOnShareCards,
      },
      program: prof.program || null,
      activeProgramId: prof.activeProgramId || null,
      block: prof.program?.block || null,
      weightGoal: prof.weightGoal || null,
      hasDismissedEffortTip: Boolean(prof.hasDismissedEffortTip),
      customExercises: prof.customExercises || [],
      routines: prof.routines || [],
      muscleTargets: prof.muscleTargets || {},
      workouts: prof.workouts,
      weights: prof.weights,
      measurements: prof.measurements,
    };
  }

  async exportEncryptedVault(passphrase) {
    const bundle = this.exportVaultBundle();
    return encryptVaultPayload(bundle, passphrase);
  }

  inspectBackup(contentOrObj) {
    return inspectBackupHeader(contentOrObj);
  }

  async importBackup(contentOrObj, { passphrase = '', mode = 'replace' } = {}) {
    let payload = contentOrObj;
    if (typeof contentOrObj === 'string') {
      payload = JSON.parse(contentOrObj);
    }
    if (isEncryptedBackup(payload)) {
      payload = await decryptVaultPayload(payload, passphrase);
    }
    const header = inspectBackupHeader(payload);
    if (!header.valid) {
      throw new Error(header.error || 'Invalid backup file');
    }

    const gatherWorkouts = [...(Array.isArray(payload.workouts) ? payload.workouts : [])];
    const gatherWeights = [...(Array.isArray(payload.weights) ? payload.weights : [])];
    const gatherMeasurements = [...(Array.isArray(payload.measurements) ? payload.measurements : [])];

    if (Array.isArray(payload.partitions)) {
      for (const part of payload.partitions) {
        if (Array.isArray(part.workouts)) gatherWorkouts.push(...part.workouts);
        if (Array.isArray(part.weights)) gatherWeights.push(...part.weights);
        if (Array.isArray(part.measurements)) gatherMeasurements.push(...part.measurements);
      }
    }

    const incomingSchemaVersion = Number(payload.schemaVersion) || 2;
    const incomingCustom = Array.isArray(payload.customExercises) ? payload.customExercises : [];
    const cleanWorkouts = gatherWorkouts
      .filter(w => w && (w.isCompleted !== false || w.status === 'completed' || (Array.isArray(w.exercises) && w.exercises.some(e => (e.sets || []).some(s => s.isCompleted)))))
      .map(w => normalizeWorkoutRecord(w, incomingCustom));

    const dedupeById = (arr) => {
      const map = new Map();
      for (const item of arr) {
        if (item?.id) map.set(item.id, item);
      }
      return Array.from(map.values());
    };

    const dedupeRoutines = (arr) => {
      const map = new Map();
      const splitKeys = new Set();
      for (const r of arr) {
        if (!r?.id) continue;
        if (r.kind === 'split') {
          const sk = `${r.sourceSplitId || ''}::${r.name || ''}`;
          if (splitKeys.has(sk)) continue;
          splitKeys.add(sk);
        }
        map.set(r.id, r);
      }
      return Array.from(map.values());
    };

    const mergeWorkoutsPreferNewer = (existing, incoming) => {
      const map = new Map();
      for (const w of existing) {
        if (w?.id) map.set(w.id, w);
      }
      for (const w of incoming) {
        if (!w?.id) continue;
        const prev = map.get(w.id);
        if (!prev) {
          map.set(w.id, w);
        } else {
          const prevTs = String(prev.endTime || prev.dateKey || '');
          const nextTs = String(w.endTime || w.dateKey || '');
          if (nextTs >= prevTs) {
            map.set(w.id, w);
          }
        }
      }
      return Array.from(map.values());
    };

    if (Array.isArray(payload.profiles) && payload.profiles.length > 0 && mode === 'replace') {
      this.profiles = payload.profiles.map(p => {
        const c = dedupeById(p.customExercises || []);
        const cleaned = {
          ...p,
          hasCompletedSetup: true,
          routines: dedupeRoutines(p.routines || []),
          muscleTargets: p.muscleTargets || {},
          customExercises: c,
          workouts: dedupeById((p.workouts || []).map(w => normalizeWorkoutRecord(w, c))).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')),
          weights: dedupeById(p.weights || []).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')),
          measurements: dedupeById(p.measurements || []).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')),
        };
        return this._migrateProfileData(cleaned, incomingSchemaVersion);
      });
      this.activeProfileId = payload.activeProfileId || this.profiles[0].id;
    } else {
      const target = this.activeProfile;
      target.hasCompletedSetup = true;
      const incomingRoutines = Array.isArray(payload.routines) ? payload.routines : [];
      if (mode === 'replace') {
        if (payload.profile) {
          target.name = payload.profile.name || target.name;
          target.tagline = payload.profile.tagline || target.tagline;
          target.unit = payload.profile.unitPreference === 'lb' || payload.profile.unit === 'lb' ? 'lb' : 'kg';
          if (payload.profile.avatarDataUrl) target.avatarDataUrl = payload.profile.avatarDataUrl;
        }
        const replaced = this._migrateProfileData({
          ...target,
          schemaVersion: incomingSchemaVersion,
          program: payload.program || null,
          activeProgramId: payload.activeProgramId ?? null,
          weightGoal: payload.weightGoal || createDefaultWeightGoal(),
          hasDismissedEffortTip: Boolean(payload.hasDismissedEffortTip),
          customExercises: dedupeById(incomingCustom),
          routines: dedupeRoutines(incomingRoutines),
          muscleTargets: payload.muscleTargets || {},
          workouts: dedupeById(cleanWorkouts).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')),
          weights: dedupeById(gatherWeights).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')),
          measurements: dedupeById(gatherMeasurements).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')),
        }, incomingSchemaVersion);
        Object.assign(target, replaced);
      } else {
        target.customExercises = dedupeById([...(target.customExercises || []), ...incomingCustom]);
        target.routines = dedupeRoutines([...(target.routines || []), ...incomingRoutines]);
        target.workouts = mergeWorkoutsPreferNewer(target.workouts || [], cleanWorkouts).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || ''));
        target.weights = dedupeById([...(target.weights || []), ...gatherWeights]).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || ''));
        target.measurements = dedupeById([...(target.measurements || []), ...gatherMeasurements]).sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || ''));
        if (payload.program && !target.program) {
          target.program = normalizeProgram(payload.program, target.customExercises);
        }
        if (payload.weightGoal && !target.weightGoal?.ratePctPerWeek) {
          target.weightGoal = { ...createDefaultWeightGoal(), ...(target.weightGoal || {}), ...payload.weightGoal };
        }
      }
    }

    if (payload.theme === 'light' || payload.theme === 'dark') {
      this.setTheme(payload.theme);
    }

    const origProfileId = this.activeProfileId;
    for (const prof of this.profiles) {
      this.activeProfileId = prof.id;
      this._recalculateAllPRs();
    }
    this.activeProfileId = origProfileId;

    this._syncActiveFeedbackPrefs();
    await this.persist();
    this._notify();
    return {
      workoutsCount: this.activeProfile.workouts.length,
      weightsCount: this.activeProfile.weights.length,
      measurementsCount: this.activeProfile.measurements.length,
    };
  }

  async resetAllData() {
    this._pbCache = null;
    this.profiles = [createProfile({ id: 'default', name: '' })];
    this.activeProfileId = 'default';
    this._draftsByProfile = {};
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem('haki_backup_prompt_dismissed_at');
        localStorage.removeItem('haki_insights_visible');
      } catch {
        // Ignore storage restrictions
      }
    }
    this._syncActiveFeedbackPrefs();
    await this.persistDraft();
    await this.persist();
    this._scheduleWidgetSync({ isActive: false, remainingSeconds: 0 });
    this._notify();
  }
}

export const store = new HakiStore();
