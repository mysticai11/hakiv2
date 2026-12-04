import React from 'react';
import { Minus, Plus, Loader2 } from 'lucide-react';
import { feedback, useReducedMotion } from '../lib/feedback.js';
import { useSkin } from './useSkin.js';

/**
 * Unified Button primitive across 4 variants + loading state.
 * Minimum 48px touch target, token-driven radius/duration/morph.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon = null,
  onClick,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const isDisabled = disabled || loading;
  const hClass = size === 'lg' ? 'min-h-14 px-6' : 'min-h-12 px-5';

  const variantStyle =
    variant === 'primary'
      ? {
          backgroundColor: 'var(--cta)',
          color: 'var(--cta-ink)',
          border: '1px solid transparent',
        }
      : variant === 'secondary'
        ? {
            backgroundColor: 'var(--surface-2)',
            color: 'var(--text-primary)',
            border: '1px solid var(--surface-border)',
            boxShadow: 'var(--surface-highlight)',
          }
        : variant === 'destructive'
          ? {
              backgroundColor: 'var(--red-soft)',
              color: 'var(--red)',
              border: '1px solid var(--red-border)',
            }
          : {
              backgroundColor: 'transparent',
              color: 'var(--text-secondary)',
              border: '1px solid transparent',
            };

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={(e) => {
        if (isDisabled) return;
        if (variant === 'destructive') feedback.destructive();
        else feedback.tap();
        onClick?.(e);
      }}
      style={{
        ...variantStyle,
        borderRadius: variant === 'primary' ? 'var(--radius-full)' : 'var(--radius-md)',
        fontSize: 'var(--type-meta)',
      }}
      className={`${hClass} ${fullWidth ? 'w-full' : ''} ui-press ui-btn-morph font-semibold inline-flex items-center justify-center gap-2 select-none disabled:opacity-45 disabled:cursor-not-allowed ${className}`}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="animate-spin shrink-0" /> : icon}
      <span>{children}</span>
    </button>
  );
}

/**
 * 48x48px accessible icon button using skin stroke weight.
 */
export function IconButton({
  icon: Icon,
  label,
  variant = 'surface',
  onClick,
  disabled = false,
  className = '',
}) {
  const { skin } = useSkin();
  const bgStyle =
    variant === 'primary'
      ? { backgroundColor: 'var(--primary)', color: 'var(--primary-ink)', border: '1px solid transparent' }
      : variant === 'ghost'
        ? { backgroundColor: 'transparent', color: 'var(--text-secondary)', border: '1px solid transparent' }
        : {
            backgroundColor: 'var(--surface-2)',
            color: 'var(--text-primary)',
            border: '1px solid var(--surface-border)',
            boxShadow: 'var(--surface-highlight)',
          };

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        feedback.tap();
        onClick?.();
      }}
      style={{ ...bgStyle, borderRadius: 'var(--radius-full)' }}
      className={`w-12 h-12 shrink-0 flex items-center justify-center ui-press disabled:opacity-45 ${className}`}
    >
      <Icon size={19} strokeWidth={skin.iconStroke} />
    </button>
  );
}

/**
 * Selectable chip using borderless tonal elevation or primary selection.
 */
export function Chip({
  selected = false,
  onClick,
  children,
  className = '',
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        feedback.select();
        onClick?.();
      }}
      style={{
        borderRadius: 'var(--radius-full)',
        fontSize: 'var(--type-meta)',
        backgroundColor: selected ? 'var(--primary)' : 'var(--surface-2)',
        color: selected ? 'var(--primary-ink)' : 'var(--text-secondary)',
        border: '1px solid transparent',
      }}
      className={`min-h-12 px-4 font-semibold inline-flex items-center gap-2 ui-press shrink-0 ${className}`}
    >
      <span>{children}</span>
    </button>
  );
}

/**
 * SegmentedControl with skin-driven physics sliding indicator + haptic tick.
 */
export function SegmentedControl({
  options = [],
  value,
  onChange,
  ariaLabel,
  className = '',
}) {
  const reduceMotion = useReducedMotion();
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(0, options.findIndex((o) => (o.id ?? o.value) === value));

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      style={{
        backgroundColor: 'var(--surface-well)',
        boxShadow: 'var(--recess-well)',
        borderRadius: 'var(--radius-full)',
        border: '1px solid var(--surface-border)',
      }}
      className={`p-1 grid relative ${className}`}
      data-no-tab-swipe="true"
    >
      <div
        className="relative grid gap-1"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        <span
          aria-hidden="true"
          style={{
            width: `calc((100% - ${(count - 1) * 4}px) / ${count})`,
            transform: `translate3d(calc(${activeIdx * 100}% + ${activeIdx * 4}px), 0, 0)`,
            backgroundColor: 'var(--primary)',
            borderRadius: 'var(--radius-full)',
            transition: reduceMotion ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="absolute top-0 bottom-0 left-0 pointer-events-none will-change-transform"
        />
        {options.map((opt) => {
          const optId = opt.id ?? opt.value;
          const active = optId === value;
          return (
            <button
              key={optId}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (active) return;
                feedback.select();
                onChange?.(optId);
              }}
              style={{
                borderRadius: 'var(--radius-full)',
                fontSize: 'var(--type-caption)',
                color: active ? 'var(--primary-ink)' : 'var(--text-secondary)',
              }}
              className="relative min-h-12 px-2 font-semibold z-10 flex items-center justify-center transition-colors"
            >
              <span className="break-words leading-tight text-center py-1">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Accessible toggle switch (role="switch") with >= 48px touch zone and GPU transform thumb.
 */
export function Switch({
  checked = false,
  onChange,
  label,
  disabled = false,
}) {
  const reduceMotion = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        feedback.tap();
        onChange?.(!checked);
      }}
      className="w-14 h-12 shrink-0 inline-flex items-center justify-center disabled:opacity-45"
    >
      <span
        style={{
          backgroundColor: checked ? 'var(--primary)' : 'var(--surface-3)',
          border: `1px solid ${checked ? 'transparent' : 'var(--hairline-strong)'}`,
          transitionDuration: reduceMotion ? '0ms' : 'var(--dur-fast)',
          width: '3.25rem',
          height: '1.875rem',
          padding: '0.1875rem',
        }}
        className="rounded-full flex items-center transition-colors"
      >
        <span
          style={{
            backgroundColor: checked ? 'var(--primary-ink)' : 'var(--text-secondary)',
            transform: checked ? 'translate3d(22px, 0, 0)' : 'translate3d(0, 0, 0)',
            transition: reduceMotion
              ? 'none'
              : 'transform var(--dur-base) var(--ease-out)',
          }}
          className="w-6 h-6 rounded-full will-change-transform flex items-center justify-center"
        >
          {checked && <span className="w-1 h-1 rounded-full bg-ember" aria-hidden="true" />}
        </span>
      </span>
    </button>
  );
}

/**
 * Precision stepper with >= 48px increment/decrement buttons and detent haptics.
 */
export function Stepper({
  value,
  min = 0,
  max = 999,
  step = 1,
  unit = '',
  label = 'Adjust value',
  onChange,
}) {
  const { skin } = useSkin();
  const safeVal = Number(value) || 0;
  const decDisabled = safeVal - step < min;
  const incDisabled = safeVal + step > max;

  const commit = (next) => {
    const clamped = Math.max(min, Math.min(max, Math.round(next * 100) / 100));
    feedback.detent();
    onChange?.(clamped);
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--surface-well)',
        boxShadow: 'var(--recess-well)',
        borderRadius: 'var(--radius-full)',
        border: '1px solid var(--surface-border)',
      }}
      className="inline-flex items-center p-1 gap-1"
      aria-label={label}
    >
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={decDisabled}
        onClick={() => commit(safeVal - step)}
        style={{
          backgroundColor: 'var(--surface-2)',
          borderRadius: 'var(--radius-full)',
        }}
        className="w-12 h-12 flex items-center justify-center text-[var(--text-primary)] ui-press disabled:opacity-35"
      >
        <Minus size={16} strokeWidth={skin.iconStroke} />
      </button>
      <span
        className="min-w-16 px-2 text-center font-numeral font-bold text-[var(--text-primary)]"
        style={{ fontSize: 'var(--type-body)' }}
      >
        {safeVal}{unit ? ` ${unit}` : ''}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={incDisabled}
        onClick={() => commit(safeVal + step)}
        style={{
          backgroundColor: 'var(--surface-2)',
          borderRadius: 'var(--radius-full)',
        }}
        className="w-12 h-12 flex items-center justify-center text-[var(--text-primary)] ui-press disabled:opacity-35"
      >
        <Plus size={16} strokeWidth={skin.iconStroke} />
      </button>
    </div>
  );
}
