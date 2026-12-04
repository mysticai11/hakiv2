import React, { memo, useState, useMemo } from 'react';
import { Search, Plus, ArrowLeftRight, Trash2, Pencil, X, ChevronDown } from 'lucide-react';
import MuscleBadge from './MuscleBadge.jsx';
import { MUSCLE_FILTERS, searchExercises, getSwapAlternatives, getExerciseById } from '../data/exercises.js';
import { store } from '../data/store.js';
import { Sheet, Button } from '../ui/index.js';

const EQUIPMENT_OPTIONS = [
  { id: '', label: 'All' },
  { id: 'barbell', label: 'Barbell' },
  { id: 'dumbbell', label: 'Dumbbell' },
  { id: 'cable', label: 'Cable' },
  { id: 'machine', label: 'Machine' },
  { id: 'bodyweight', label: 'Bodyweight' },
];

const EMPTY_LIST = [];

const ExercisePickerModal = memo(function ExercisePickerModal({
  isOpen,
  onClose,
  onSelect,
  mode = 'add',
  swapExerciseId = null,
  preferredAlternateIds = EMPTY_LIST,
}) {
  const customExercises = store.activeProfile.customExercises || EMPTY_LIST;

  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [showSecondary, setShowSecondary] = useState(false);

  const [showBuilder, setShowBuilder] = useState(false);
  const [editingCustomId, setEditingCustomId] = useState(null);
  const [customName, setCustomName] = useState('');
  const [customPrimary, setCustomPrimary] = useState('chest');
  const [customSecondary, setCustomSecondary] = useState('');
  const [customEquip, setCustomEquip] = useState('machine');
  const [customBilateralDb, setCustomBilateralDb] = useState(true);
  const [customSets, setCustomSets] = useState(3);
  const [customReps, setCustomReps] = useState('8-12');
  const [customRest, setCustomRest] = useState(90);
  const [customCue, setCustomCue] = useState('');

  const programAlternates = useMemo(() => {
    if (!isOpen || mode !== 'swap' || !Array.isArray(preferredAlternateIds) || preferredAlternateIds.length === 0) return EMPTY_LIST;
    const seen = new Set([swapExerciseId]);
    const out = [];
    for (const altId of preferredAlternateIds) {
      const resolved = getExerciseById(altId, customExercises);
      if (resolved && !seen.has(resolved.id)) {
        seen.add(resolved.id);
        out.push(resolved);
      }
    }
    return out;
  }, [isOpen, mode, preferredAlternateIds, swapExerciseId, customExercises]);

  const alternatives = useMemo(() => {
    if (!isOpen || mode !== 'swap' || !swapExerciseId) return EMPTY_LIST;
    const preferredSet = new Set(programAlternates.map((a) => a.id));
    return getSwapAlternatives(swapExerciseId, customExercises).filter((a) => !preferredSet.has(a.id));
  }, [isOpen, mode, swapExerciseId, customExercises, programAlternates]);

  const primaryResults = useMemo(() => {
    if (!isOpen) return EMPTY_LIST;
    return searchExercises({
      query,
      muscle,
      equipment,
      customExercises,
      primaryOnly: Boolean(muscle),
    }).filter((ex) => ex.id !== swapExerciseId);
  }, [isOpen, query, muscle, equipment, customExercises, swapExerciseId]);

  const secondaryResults = useMemo(() => {
    if (!isOpen || !muscle) return EMPTY_LIST;
    return searchExercises({
      query,
      muscle,
      equipment,
      customExercises,
      primaryOnly: false,
    }).filter((ex) => ex.id !== swapExerciseId && ex.primaryMuscle !== muscle && ex.secondaryMuscle === muscle);
  }, [isOpen, query, muscle, equipment, customExercises, swapExerciseId]);

  const groupedAllResults = useMemo(() => {
    if (!isOpen || muscle || query.trim()) return EMPTY_LIST;
    const groups = [];
    const byMuscle = new Map();
    for (const ex of primaryResults) {
      const m = ex.primaryMuscle || 'other';
      if (!byMuscle.has(m)) byMuscle.set(m, []);
      byMuscle.get(m).push(ex);
    }
    for (const f of MUSCLE_FILTERS) {
      if (!f.id) continue;
      const items = byMuscle.get(f.id);
      if (items?.length) {
        groups.push({ id: f.id, label: f.label, items });
        byMuscle.delete(f.id);
      }
    }
    for (const [m, items] of byMuscle.entries()) {
      if (items?.length) groups.push({ id: m, label: m, items });
    }
    return groups;
  }, [isOpen, muscle, query, primaryResults]);

  const resetAndClose = () => {
    setQuery('');
    setMuscle('');
    setEquipment('');
    setExpandedId(null);
    setShowSecondary(false);
    setShowBuilder(false);
    setEditingCustomId(null);
    onClose?.();
  };

  const handlePick = (ex) => {
    onSelect?.(ex);
    resetAndClose();
  };

  const openNewBuilder = () => {
    setEditingCustomId(null);
    setCustomName(query.trim());
    setCustomPrimary(muscle || 'chest');
    setCustomSecondary('');
    setCustomEquip(equipment || 'machine');
    setCustomBilateralDb(true);
    setCustomSets(3);
    setCustomReps('8-12');
    setCustomRest(90);
    setCustomCue('');
    setShowBuilder(true);
  };

  const openEditBuilder = (ex, e) => {
    e.stopPropagation();
    setEditingCustomId(ex.id);
    setCustomName(ex.name || '');
    setCustomPrimary(ex.primaryMuscle || 'chest');
    setCustomSecondary(ex.secondaryMuscle || '');
    setCustomEquip(ex.equipment || 'machine');
    setCustomBilateralDb(ex.bilateralDumbbell !== false);
    setCustomSets(ex.sets || 3);
    setCustomReps(ex.reps || '8-12');
    setCustomRest(ex.rest || 90);
    setCustomCue(ex.cue || '');
    setShowBuilder(true);
  };

  const handleSaveCustom = (e) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const payload = {
      name: customName.trim(),
      primaryMuscle: customPrimary,
      secondaryMuscle: customSecondary === customPrimary ? '' : customSecondary,
      equipment: customEquip,
      bilateralDumbbell: customEquip === 'dumbbell' ? customBilateralDb : false,
      sets: customSets,
      reps: customReps.trim() || '8-12',
      rest: customRest,
      cue: customCue.trim(),
    };
    if (editingCustomId) {
      const updated = store.updateCustomExercise(editingCustomId, payload);
      setShowBuilder(false);
      setEditingCustomId(null);
      if (updated) handlePick(updated);
    } else {
      const created = store.addCustomExercise(payload);
      setShowBuilder(false);
      if (created) handlePick(created);
    }
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={resetAndClose}
      title={
        showBuilder
          ? (editingCustomId ? 'Edit custom exercise' : 'New custom exercise')
          : mode === 'swap'
            ? 'Swap exercise'
            : mode === 'browse'
              ? 'Exercise library'
              : 'Add exercise'
      }
    >
      {isOpen ? (showBuilder ? (
        <form onSubmit={handleSaveCustom} className="space-y-4">
          <div>
            <label className="block text-caption font-semibold text-text-2 mb-1">Exercise Name</label>
            <input
              type="text"
              required
              autoFocus
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Pendulum Squat"
              className="w-full h-12 px-3.5 rounded-md ui-well border border-line text-meta font-semibold text-text-1"
            />
          </div>

          <div>
            <span className="block text-caption font-semibold text-text-2 mb-1.5">Primary Muscle</span>
            <div className="flex flex-wrap gap-2">
              {MUSCLE_FILTERS.filter((m) => m.id).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setCustomPrimary(m.id);
                    if (customSecondary === m.id) setCustomSecondary('');
                  }}
                  className={`min-h-12 px-3.5 rounded-md text-caption font-semibold border transition-colors ${
                    customPrimary === m.id
                      ? 'bg-primary border-primary text-primary-ink'
                      : 'bg-surface-2 border-line text-text-2'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-caption font-semibold text-text-2 mb-1.5">Secondary Muscle</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCustomSecondary('')}
                className={`min-h-12 px-3.5 rounded-md text-caption font-semibold border transition-colors ${
                  !customSecondary
                    ? 'bg-primary border-primary text-primary-ink'
                    : 'bg-surface-2 border-line text-text-2'
                }`}
              >
                None
              </button>
              {MUSCLE_FILTERS.filter((m) => m.id && m.id !== customPrimary).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCustomSecondary(m.id)}
                  className={`min-h-12 px-3.5 rounded-md text-caption font-semibold border transition-colors ${
                    customSecondary === m.id
                      ? 'bg-primary border-primary text-primary-ink'
                      : 'bg-surface-2 border-line text-text-2'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-caption font-semibold text-text-2 mb-1.5">Equipment</span>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT_OPTIONS.filter((eq) => eq.id).map((eq) => (
                <button
                  key={eq.id}
                  type="button"
                  onClick={() => setCustomEquip(eq.id)}
                  className={`min-h-12 px-3.5 rounded-md text-caption font-semibold border transition-colors ${
                    customEquip === eq.id
                      ? 'bg-primary border-primary text-primary-ink'
                      : 'bg-surface-2 border-line text-text-2'
                  }`}
                >
                  {eq.label}
                </button>
              ))}
            </div>
            {customEquip === 'dumbbell' && (
              <label className="mt-2.5 min-h-12 flex items-center justify-between px-3.5 py-2.5 rounded-md bg-surface-2 text-caption cursor-pointer">
                <span className="text-text-2">Uses 2 dumbbells (×2 tonnage)</span>
                <input
                  type="checkbox"
                  checked={customBilateralDb}
                  onChange={(e) => setCustomBilateralDb(e.target.checked)}
                  className="w-5 h-5 accent-primary"
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-caption font-semibold text-text-2 mb-1">Default Sets</label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCustomSets((s) => Math.max(1, s - 1))}
                  className="w-12 h-12 rounded-md bg-surface-2 border border-line font-clock text-body font-semibold text-text-1"
                >
                  -
                </button>
                <span className="flex-1 text-center font-clock text-body font-bold text-text-1">
                  {customSets}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomSets((s) => Math.min(10, s + 1))}
                  className="w-12 h-12 rounded-md bg-surface-2 border border-line font-clock text-body font-semibold text-text-1"
                >
                  +
                </button>
              </div>
            </div>
            <div>
              <label className="block text-caption font-semibold text-text-2 mb-1">Rep Range</label>
              <input
                type="text"
                value={customReps}
                onChange={(e) => setCustomReps(e.target.value)}
                placeholder="8-12"
                className="w-full h-12 px-3 rounded-md ui-well border border-line font-clock text-meta font-bold text-text-1 text-center"
              />
            </div>
          </div>

          <div>
            <label className="block text-caption font-semibold text-text-2 mb-1.5">Default Rest</label>
            <div className="grid grid-cols-4 gap-1.5">
              {[60, 90, 120, 150].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setCustomRest(sec)}
                  className={`h-12 rounded-md font-clock text-caption font-semibold border transition-colors ${
                    customRest === sec
                      ? 'bg-primary border-primary text-primary-ink'
                      : 'bg-surface-2 border-line text-text-2'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-caption font-semibold text-text-2 mb-1">Form Cue / Note</label>
            <input
              type="text"
              value={customCue}
              onChange={(e) => setCustomCue(e.target.value)}
              placeholder="e.g. Seat height 4, pause at bottom"
              className="w-full h-12 px-3.5 rounded-md ui-well border border-line text-meta text-text-1"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <Button variant="secondary" size="lg" onClick={() => setShowBuilder(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="lg" className="flex-1">
              {editingCustomId ? 'Save & Select' : 'Create & Add'}
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3.5">
          {/* Search-First Top Bar with Demoted + Custom Action */}
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search size={16} strokeWidth={1.5} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-3 pointer-events-none" />
              <input
                type="text"
                enterKeyHint="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${primaryResults.length} exercises...`}
                className="w-full h-12 pl-10 pr-10 rounded-md bg-surface-2 border border-line text-meta text-text-1 placeholder:text-text-3"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="w-10 h-12 absolute right-0 top-0 flex items-center justify-center text-text-3 hover:text-text-1 ui-press"
                >
                  <X size={15} strokeWidth={1.5} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={openNewBuilder}
              className="h-12 px-3.5 rounded-md bg-surface-2 border border-line text-meta font-medium text-text-2 hover:text-text-1 inline-flex items-center gap-1.5 shrink-0 ui-press"
            >
              <Plus size={15} strokeWidth={1.5} />
              <span>Custom</span>
            </button>
          </div>

          {/* Primary Muscle Filter + Secondary Equipment Hairline Bar */}
          <div className="space-y-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar haki-mask-right pr-6">
              {MUSCLE_FILTERS.map((f) => {
                const active = muscle === f.id;
                return (
                  <button
                    key={f.id || 'all'}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setMuscle(f.id);
                      setShowSecondary(false);
                      setExpandedId(null);
                    }}
                    className={`min-h-9 px-3 rounded-full text-caption font-medium transition-colors inline-flex items-center gap-1.5 shrink-0 ui-press ${
                      active
                        ? 'bg-primary text-primary-ink'
                        : 'text-text-3 hover:text-text-1'
                    }`}
                  >
                    <span>{f.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="border-y border-line py-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar haki-mask-right pr-6">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const active = equipment === eq.id;
                return (
                  <button
                    key={eq.id || 'all_eq'}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEquipment(eq.id)}
                    className={`min-h-8 px-2.5 rounded-sm text-caption transition-colors shrink-0 ui-press ${
                      active
                        ? 'bg-surface-2 text-text-1 font-medium'
                        : 'text-text-3 hover:text-text-2'
                    }`}
                  >
                    {eq.label}
                  </button>
                );
              })}
              {(muscle || equipment || query) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setMuscle('');
                    setEquipment('');
                    setShowSecondary(false);
                  }}
                  className="min-h-8 px-2.5 ml-auto text-caption font-medium text-ember shrink-0 ui-press"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {mode === 'swap' && !query && !muscle && !equipment && programAlternates.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-caption font-medium text-text-3">Program alternates</p>
              <div className="divide-y divide-line border-t border-line">
                {programAlternates.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handlePick(ex)}
                    className="w-full min-h-14 py-3 text-left flex items-center justify-between gap-3 ui-press"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-body font-medium text-text-1 break-words">{ex.name}</div>
                      <div className="flex items-center gap-2 text-caption text-text-3 capitalize">
                        <MuscleBadge muscle={ex.primaryMuscle} compact />
                        <span>·</span>
                        <span>{ex.equipment}</span>
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-surface-2 border border-line flex items-center justify-center text-text-2 shrink-0">
                      <ArrowLeftRight size={15} strokeWidth={1.5} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'swap' && !query && !muscle && !equipment && alternatives.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-caption font-medium text-text-3">Similar movements</p>
              <div className="divide-y divide-line border-t border-line">
                {alternatives.slice(0, 8).map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handlePick(ex)}
                    className="w-full min-h-14 py-3 text-left flex items-center justify-between gap-3 ui-press"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-body font-medium text-text-1 break-words">{ex.name}</div>
                      <div className="flex items-center gap-2 text-caption text-text-3 capitalize">
                        <MuscleBadge muscle={ex.primaryMuscle} compact />
                        <span>·</span>
                        <span>{ex.equipment}</span>
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-surface-2 border border-line flex items-center justify-center text-text-2 shrink-0">
                      <ArrowLeftRight size={15} strokeWidth={1.5} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(() => {
            const activeMuscleLabel = MUSCLE_FILTERS.find((m) => m.id === muscle)?.label || muscle;
            const totalCount = primaryResults.length;
            const isGroupedView = !muscle && !query.trim();

            const renderExerciseRow = (ex, hideMuscleBadge = false) => {
              const isBrowse = mode === 'browse';
              const isExpanded = isBrowse && expandedId === ex.id;
              return (
                <div key={ex.id} className="haki-cv-row-sm transition-colors">
                  <div
                    onClick={() => {
                      if (isBrowse) {
                        setExpandedId((prev) => (prev === ex.id ? null : ex.id));
                      } else {
                        handlePick(ex);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-expanded={isBrowse ? isExpanded : undefined}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (isBrowse) {
                          setExpandedId((prev) => (prev === ex.id ? null : ex.id));
                        } else {
                          handlePick(ex);
                        }
                      }
                    }}
                    className="w-full min-h-14 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="text-body font-medium text-text-1 break-words">{ex.name}</span>
                        {ex.isCustom && (
                          <span className="px-2 py-0.5 rounded-full bg-surface-2 border border-line text-text-2 text-caption font-medium shrink-0">
                            Custom
                          </span>
                        )}
                      </div>
                      <div className="flex items-center flex-wrap gap-2 text-caption text-text-3 capitalize">
                        {!hideMuscleBadge && <MuscleBadge muscle={ex.primaryMuscle} compact />}
                        <span className="font-clock">
                          {!hideMuscleBadge ? '· ' : ''}{ex.equipment} · {ex.sets || 3}×{ex.reps || '8-12'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {ex.isCustom && (
                        <>
                          <button
                            type="button"
                            aria-label="Edit custom exercise"
                            onClick={(e) => openEditBuilder(ex, e)}
                            className="w-10 h-10 rounded-md flex items-center justify-center text-text-2 ui-press"
                          >
                            <Pencil size={15} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete custom exercise"
                            onClick={(e) => {
                              e.stopPropagation();
                              store.deleteCustomExercise(ex.id);
                            }}
                            className="w-10 h-10 rounded-md flex items-center justify-center text-text-3 hover:text-red ui-press"
                          >
                            <Trash2 size={15} strokeWidth={1.5} />
                          </button>
                        </>
                      )}
                      <span className="w-8 h-8 rounded-full bg-surface-2 border border-line flex items-center justify-center text-text-2">
                        {isBrowse ? (
                          <ChevronDown
                            size={15}
                            strokeWidth={1.5}
                            className={`transition-transform duration-tap ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        ) : mode === 'swap' ? (
                          <ArrowLeftRight size={15} strokeWidth={1.5} />
                        ) : (
                          <Plus size={15} strokeWidth={1.5} />
                        )}
                      </span>
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="pb-3.5 pt-2 border-t border-line space-y-1.5 text-caption text-text-2">
                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 capitalize font-clock">
                        <span>Primary: <strong className="text-text-1">{ex.primaryMuscle}</strong></span>
                        {ex.secondaryMuscle && (
                          <span>Secondary: <strong className="text-text-1">{ex.secondaryMuscle}</strong></span>
                        )}
                        <span>Rest: <strong className="text-text-1">{ex.rest || 90}s</strong></span>
                      </div>
                      {ex.cue && (
                        <p className="text-caption text-text-2 leading-relaxed">{ex.cue}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div className="space-y-4">
                {primaryResults.length === 0 ? (
                  <div className="py-8 text-center space-y-3 border-t border-line">
                    <p className="text-meta text-text-2">No matching exercises found.</p>
                    <Button variant="secondary" size="md" icon={<Plus size={14} strokeWidth={1.5} />} onClick={openNewBuilder}>
                      Create &ldquo;{query.trim() || 'Custom Exercise'}&rdquo;
                    </Button>
                  </div>
                ) : isGroupedView ? (
                  <div className="space-y-5">
                    {groupedAllResults.map((grp) => (
                      <div key={grp.id} className="space-y-1.5">
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-caption font-medium text-text-3">
                            {grp.label} · {grp.items.length}
                          </span>
                        </div>
                        <div className="divide-y divide-line border-t border-line">
                          {grp.items.map((ex) => renderExerciseRow(ex, true))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-caption font-medium text-text-3 pt-1">
                      {muscle ? `${activeMuscleLabel} · ${totalCount}` : `Results · ${totalCount}`}
                    </p>
                    <div className="divide-y divide-line border-t border-line">
                      {primaryResults.map((ex) => renderExerciseRow(ex, false))}
                    </div>
                  </div>
                )}

                {muscle && secondaryResults.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSecondary((v) => !v)}
                      className="w-full min-h-11 px-3 rounded-md border border-line bg-surface-2 flex items-center justify-between gap-2 text-caption font-medium text-text-2 ui-press"
                    >
                      <span>Also trains {activeMuscleLabel} ({secondaryResults.length})</span>
                      <ChevronDown
                        size={15}
                        strokeWidth={1.5}
                        className={`transition-transform duration-tap ${showSecondary ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {showSecondary && (
                      <div className="divide-y divide-line border-t border-line">
                        {secondaryResults.map((ex) => renderExerciseRow(ex, false))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )) : null}
    </Sheet>
  );
});

export default ExercisePickerModal;
