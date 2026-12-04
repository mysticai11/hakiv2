import React, { useState, useEffect } from 'react';
import { Dumbbell, Play, Check, Delete, Flame, Plus, Calendar } from 'lucide-react';
import {
  SkinProvider,
  useSkin,
  Screen,
  SectionHeader,
  Surface,
  ListRow,
  Button,
  IconButton,
  Chip,
  SegmentedControl,
  Switch,
  Stepper,
  Slider,
  Sheet,
  Dialog,
  Toast,
  Stat,
  ProgressRing,
  ChartFrame,
  EmptyState,
  Skeleton,
  Avatar,
} from '../ui/index.js';
import { feedback } from '../lib/feedback.js';
import { store } from '../data/store.js';

const CHART_POINTS = [
  { x: 12, y: 82, label: 'W1' },
  { x: 64, y: 74, label: 'W2' },
  { x: 116, y: 66, label: 'W3' },
  { x: 168, y: 69, label: 'W4' },
  { x: 220, y: 50, label: 'W5' },
  { x: 272, y: 38, label: 'W6' },
  { x: 324, y: 24, label: 'W7' },
];

function GalleryContent({ onClose }) {
  const { skin } = useSkin();
  const [themeMode, setThemeMode] = useState(store.theme);
  const [btnLoading, setBtnLoading] = useState(false);
  const [chipSelected, setChipSelected] = useState('chest');
  const [segVal, setSegVal] = useState('30d');
  const [switchVal, setSwitchVal] = useState(true);
  const [stepperVal, setStepperVal] = useState(82.5);
  const [sliderVal, setSliderVal] = useState(90);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const [specWeight, setSpecWeight] = useState('82.5');
  const [specReps, setSpecReps] = useState('8');
  const [specActiveField, setSpecActiveField] = useState('weight');
  const [specDone, setSpecDone] = useState(false);

  const pushToast = (message, withUndo = false) => {
    const id = `gt_${Date.now()}_${Math.random()}`;
    setToasts((prev) => [
      ...prev.slice(-2),
      { id, message, undoFn: withUndo ? () => setSpecDone(false) : null },
    ]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  useEffect(() => {
    store.setTheme(themeMode);
  }, [themeMode]);

  const handleDigit = (d) => {
    feedback.tap();
    const cur = specActiveField === 'weight' ? specWeight : specReps;
    const set = specActiveField === 'weight' ? setSpecWeight : setSpecReps;
    if (d === 'back') {
      set(cur.length > 1 ? cur.slice(0, -1) : '0');
      return;
    }
    if (d === '.' && (specActiveField !== 'weight' || cur.includes('.'))) return;
    set(cur === '0' && d !== '.' ? d : `${cur}${d}`.slice(0, 6));
  };

  const lineD = CHART_POINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <Screen
      title="UI Primitive Gallery"
      eyebrow="Instrument · Dark & Warm Paper Light"
      onBack={onClose}
      rightSlot={
        <Button variant="secondary" onClick={() => pushToast('Instrument system active', true)}>
          Ping
        </Button>
      }
    >
      <div className="space-y-2.5">
        <SegmentedControl
          value={themeMode}
          onChange={setThemeMode}
          options={[
            { id: 'dark', label: 'Obsidian Dark' },
            { id: 'light', label: 'Warm Paper Light' },
          ]}
        />
        <Surface level={1} padding="sm" className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-heading font-bold text-[var(--text-primary)]" style={{ fontSize: 'var(--type-body)' }}>
              {skin.name}
            </span>
            <span className="font-numeral text-[var(--text-secondary)] font-semibold" style={{ fontSize: 'var(--type-caption)' }}>
              Stroke {skin.iconStroke}px · {skin.motion.baseMs}ms
            </span>
          </div>
          <p className="text-[var(--text-secondary)]" style={{ fontSize: 'var(--type-meta)' }}>
            {skin.subtitle}
          </p>
        </Surface>
      </div>

      {/* Specimen 1: Today Hero */}
      <section className="space-y-2.5">
        <SectionHeader title="Today Hero Specimen" meta="Calm metadata, clear focal title, single primary action" />
        <Surface level={1} padding="lg" className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="text-[var(--text-tertiary)] font-medium" style={{ fontSize: 'var(--type-caption)' }}>
                Next workout · Week 8 of 8
              </div>
              <h3 className="font-heading font-extrabold text-[var(--text-primary)] leading-[1.08]" style={{ fontSize: 'var(--type-h1)' }}>
                Full Body B
              </h3>
              <p className="text-[var(--text-secondary)] font-numeral" style={{ fontSize: 'var(--type-meta)' }}>
                6 lifts · 15 sets · 48 min
              </p>
            </div>
            <Avatar profile={{ name: 'Arjun Mehta' }} size={44} />
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Play size={16} strokeWidth={skin.iconStroke} fill="currentColor" />}
            onClick={() => pushToast('Started Full Body B specimen')}
          >
            Start workout
          </Button>
        </Surface>
      </section>

      {/* Specimen 2: Active Set Row + Keypad */}
      <section className="space-y-2.5">
        <SectionHeader title="Active Set & Keypad" meta="Hairline-split readout with 6px ember active focus dot" />
        <Surface level={1} className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-numeral text-[var(--text-tertiary)] font-semibold" style={{ fontSize: 'var(--type-caption)' }}>
                Chest · 6–10 reps
              </span>
              <h3 className="font-heading font-extrabold text-[var(--text-primary)] leading-tight" style={{ fontSize: 'var(--type-h2)' }}>
                Flat Barbell Bench Press
              </h3>
            </div>
            {specDone && (
              <span className="inline-flex items-center gap-1 text-[var(--green)] font-semibold" style={{ fontSize: 'var(--type-caption)' }}>
                <Check size={14} strokeWidth={2.4} /> Logged
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 divide-x divide-[var(--hairline)] border-y border-[var(--hairline)]">
            <button
              type="button"
              onClick={() => {
                feedback.select();
                setSpecActiveField('weight');
              }}
              className="py-3 pr-3 text-left min-h-16"
            >
              <span className="inline-flex items-center gap-1.5 text-[var(--text-tertiary)]" style={{ fontSize: 'var(--type-caption)' }}>
                {specActiveField === 'weight' && <span className="w-1.5 h-1.5 rounded-full bg-[var(--ember)]" />}
                Weight (kg)
              </span>
              <span className="font-numeral font-extrabold text-[var(--text-primary)] leading-none mt-1 block" style={{ fontSize: 'var(--type-h1)' }}>
                {specWeight}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                feedback.select();
                setSpecActiveField('reps');
              }}
              className="py-3 pl-4 text-left min-h-16"
            >
              <span className="inline-flex items-center gap-1.5 text-[var(--text-tertiary)]" style={{ fontSize: 'var(--type-caption)' }}>
                {specActiveField === 'reps' && <span className="w-1.5 h-1.5 rounded-full bg-[var(--ember)]" />}
                Reps
              </span>
              <span className="font-numeral font-extrabold text-[var(--text-primary)] leading-none mt-1 block" style={{ fontSize: 'var(--type-h1)' }}>
                {specReps}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'].map((k) => (
              <button
                key={k}
                type="button"
                aria-label={k === 'back' ? 'Backspace' : `Key ${k}`}
                onClick={() => handleDigit(k)}
                style={{ backgroundColor: 'var(--keycap-bg)', borderRadius: 'var(--radius-md)', fontSize: 'var(--type-h2)' }}
                className="min-h-[48px] font-numeral text-[var(--text-primary)] flex items-center justify-center ui-press"
              >
                {k === 'back' ? <Delete size={18} strokeWidth={skin.iconStroke} /> : k}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Check size={16} strokeWidth={skin.iconStroke} />}
            onClick={() => {
              feedback.setComplete();
              setSpecDone(true);
              pushToast(`Logged ${specWeight} kg × ${specReps}`, true);
            }}
          >
            Log set · 2:30 rest
          </Button>
        </Surface>
      </section>

      {/* Specimen 3: Stats Chart */}
      <section className="space-y-2.5">
        <SectionHeader title="Stats & Chart" />
        <ChartFrame
          title="Total weight lifted"
          summary="Last 7 weeks · Working sets only"
          action={<ProgressRing percent={88} size={48} strokeWidth={2.8} centerText="88%" />}
        >
          <Stat label="Current week" value="69,455" unit="kg" delta="+6.4% vs week 6" deltaTone="positive" size="hero" />
          <SegmentedControl
            value={segVal}
            onChange={setSegVal}
            options={[{ id: '7d', label: '7D' }, { id: '30d', label: '30D' }, { id: '90d', label: '90D' }]}
          />
          <svg viewBox="0 0 336 96" className="w-full h-24 overflow-visible" aria-label="Volume trend chart">
            <line x1="8" y1="88" x2="328" y2="88" stroke="var(--hairline)" strokeWidth="1" />
            <line x1="8" y1="50" x2="328" y2="50" stroke="var(--hairline)" strokeDasharray="3 4" strokeWidth="1" />
            <path d={lineD} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            {CHART_POINTS.map((p, idx) => (
              <circle
                key={p.label}
                cx={p.x}
                cy={p.y}
                r={idx === CHART_POINTS.length - 1 ? 4 : 2.2}
                fill={idx === CHART_POINTS.length - 1 ? 'var(--primary)' : 'var(--bg)'}
                stroke="var(--primary)"
                strokeWidth="1.6"
              />
            ))}
          </svg>
        </ChartFrame>
      </section>

      {/* Primitives Reference */}
      <section className="space-y-3">
        <SectionHeader title="All Primitives" />
        <Surface level={1} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive" onClick={() => setDialogOpen(true)}>Destructive</Button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="primary" loading={btnLoading} onClick={() => { setBtnLoading(true); setTimeout(() => setBtnLoading(false), 900); }}>
              Loading
            </Button>
            <IconButton icon={Dumbbell} label="Primary icon" variant="primary" />
            <IconButton icon={Flame} label="Surface icon" variant="surface" />
            <IconButton icon={Plus} label="Ghost icon" variant="ghost" />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {['All', 'Chest', 'Back', 'Quads'].map((c) => (
              <Chip key={c} selected={chipSelected === c.toLowerCase()} onClick={() => setChipSelected(c.toLowerCase())}>
                {c}
              </Chip>
            ))}
          </div>
        </Surface>

        <Surface level={1} divided>
          <ListRow
            title="Auto-start rest timer"
            subtitle="Starts countdown after completed set"
            trailing={<Switch checked={switchVal} onChange={setSwitchVal} label="Auto-start rest timer" />}
          />
          <ListRow
            title="Weight increment"
            trailing={<Stepper value={stepperVal} min={20} max={220} step={2.5} unit="kg" label="Weight" onChange={setStepperVal} />}
          />
          <div className="pt-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]" style={{ fontSize: 'var(--type-meta)' }}>Default rest</span>
              <span className="font-numeral font-bold text-[var(--text-primary)]" style={{ fontSize: 'var(--type-meta)' }}>{sliderVal}s</span>
            </div>
            <Slider value={sliderVal} min={30} max={240} step={15} ariaLabel="Default rest" onChange={setSliderVal} />
          </div>
        </Surface>

        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>Open Sheet</Button>
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>Open Dialog</Button>
        </div>

        <EmptyState icon={Calendar} title="Empty state" body="Calm next-step prompt." actionLabel="Log session" onAction={() => pushToast('Empty action')} />
        <Skeleton height={48} radius="md" />
      </section>

      <Sheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} title="Docked Sheet" snapPoints={[0.52, 0.9]}>
        <ListRow title="First item" value="80 kg" chevron onPress={() => pushToast('Selected')} />
      </Sheet>
      <Dialog
        isOpen={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onConfirm={() => setDialogOpen(false)}
        title="Confirm action"
        message="Consistent backStack confirmation."
        destructive
      />
      <Toast toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
    </Screen>
  );
}

export default function IdentityGallery({ onClose }) {
  return (
    <SkinProvider>
      <GalleryContent onClose={onClose} />
    </SkinProvider>
  );
}
