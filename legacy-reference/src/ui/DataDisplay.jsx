import React from 'react';
import RollingNumber from '../components/RollingNumber.jsx';
import { Surface } from './Surface.jsx';
import { Button } from './Controls.jsx';
import { useSkin } from './useSkin.js';

/**
 * Tabular numeral readout paired with concise label & optional semantic delta.
 */
export function Stat({
  label,
  value,
  unit = '',
  delta = null,
  deltaTone = 'neutral', // 'positive' | 'negative' | 'neutral'
  size = 'md', // 'hero' | 'lg' | 'md'
  animated = true,
  className = '',
}) {
  const fontSize =
    size === 'hero'
      ? 'var(--type-hero)'
      : size === 'lg'
        ? 'var(--type-h1)'
        : 'var(--type-h2)';

  const deltaColor =
    deltaTone === 'positive'
      ? 'var(--green)'
      : deltaTone === 'negative'
        ? 'var(--red)'
        : 'var(--text-secondary)';

  return (
    <div className={`min-w-0 ${className}`}>
      <div
        className="text-[var(--text-secondary)] break-words"
        style={{ fontSize: 'var(--type-meta)' }}
      >
        {label}
      </div>
      <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
        <span
          className="font-numeral font-extrabold text-[var(--text-primary)] leading-none"
          style={{ fontSize }}
        >
          {animated ? <RollingNumber value={value} /> : String(value)}
        </span>
        {unit && (
          <span
            className="text-[var(--text-secondary)] font-semibold"
            style={{ fontSize: 'var(--type-meta)' }}
          >
            {unit}
          </span>
        )}
      </div>
      {delta && (
        <div
          className="font-numeral font-semibold mt-1"
          style={{ fontSize: 'var(--type-caption)', color: deltaColor }}
        >
          {delta}
        </div>
      )}
    </div>
  );
}

/**
 * Token-driven vector progress ring.
 */
export function ProgressRing({
  percent = 0,
  size = 56,
  strokeWidth = 3,
  color = null,
  trackColor = 'var(--surface-3)',
  centerText = '',
  subText = '',
}) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const resolvedColor = color || (clamped >= 100 ? 'var(--green)' : 'var(--primary)');
  const r = Math.max(6, (size - strokeWidth) / 2);
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={resolvedColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset var(--dur-base) var(--ease-out)' }}
        />
      </svg>
      {(centerText || subText) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          {centerText && (
            <span
              className="font-numeral font-bold text-[var(--text-primary)]"
              style={{ fontSize: Math.max(12, Math.round(size * 0.24)) }}
            >
              {centerText}
            </span>
          )}
          {subText && (
            <span
              className="text-[var(--text-tertiary)] mt-0.5"
              style={{ fontSize: Math.max(12, Math.round(size * 0.17)) }}
            >
              {subText}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Uniform chart stage wrapper with plain-English heading, optional range slot,
 * low-data / empty fallback state, and optional summary line.
 */
export function ChartFrame({
  title,
  summary = null,
  action = null,
  empty = false,
  emptyMessage = 'Log at least 2 entries to view trend',
  children,
  className = '',
}) {
  return (
    <Surface level={1} className={`space-y-3 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            className="font-heading font-bold text-[var(--text-primary)] leading-snug"
            style={{ fontSize: 'var(--type-h3)' }}
          >
            {title}
          </h3>
          {summary && (
            <p
              className="text-[var(--text-secondary)] mt-0.5"
              style={{ fontSize: 'var(--type-meta)' }}
            >
              {summary}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      {empty ? (
        <div
          className="ui-well py-8 px-4 text-center text-[var(--text-tertiary)]"
          style={{ fontSize: 'var(--type-meta)' }}
        >
          {emptyMessage}
        </div>
      ) : (
        children
      )}
    </Surface>
  );
}

/**
 * Calm empty state with single next action.
 */
export function EmptyState({
  icon: Icon = null,
  title,
  body,
  actionLabel = null,
  onAction = null,
}) {
  const { skin } = useSkin();
  return (
    <Surface level={1} padding="lg" className="text-center space-y-3">
      {Icon && (
        <div
          style={{
            backgroundColor: 'var(--surface-2)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--surface-border)',
          }}
          className="w-11 h-11 flex items-center justify-center mx-auto text-[var(--text-secondary)]"
        >
          <Icon size={20} strokeWidth={skin.iconStroke} />
        </div>
      )}
      <div className="space-y-1">
        <p
          className="font-heading font-bold text-[var(--text-primary)]"
          style={{ fontSize: 'var(--type-h3)' }}
        >
          {title}
        </p>
        {body && (
          <p
            className="text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed"
            style={{ fontSize: 'var(--type-meta)' }}
          >
            {body}
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <div className="pt-1">
          <Button variant="primary" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </Surface>
  );
}

/**
 * Calm reduced-motion aware loading skeleton.
 */
export function Skeleton({ height = 48, width = '100%', radius = 'md', className = '' }) {
  const r =
    radius === 'full'
      ? 'var(--radius-full)'
      : radius === 'lg'
        ? 'var(--radius-lg)'
        : radius === 'sm'
          ? 'var(--radius-sm)'
          : 'var(--radius-md)';
  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        height,
        width,
        borderRadius: r,
        backgroundColor: 'var(--surface-2)',
        border: '1px solid var(--hairline)',
      }}
    />
  );
}

/**
 * Profile avatar adapting automatically to skin radius, elevation & typography.
 */
export function Avatar({ profile, size = 40, className = '' }) {
  const rawName = (profile?.name || '').trim();
  const displayName = rawName && rawName !== 'Athlete' ? rawName : '';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || 'H';

  const photoUrl = profile?.avatarDataUrl;
  const hasPhoto = typeof photoUrl === 'string' && photoUrl.startsWith('data:image');

  return (
    <div
      aria-label={displayName ? `${displayName} avatar` : 'Profile avatar'}
      style={{
        width: size,
        height: size,
        borderRadius: 'var(--radius-md)',
        backgroundColor: 'var(--surface-2)',
        border: '1px solid var(--surface-border)',
        boxShadow: 'var(--surface-highlight)',
      }}
      className={`overflow-hidden shrink-0 flex items-center justify-center select-none ${className}`}
    >
      {hasPhoto ? (
        <img src={photoUrl} alt={displayName || 'Profile'} className="w-full h-full object-cover" />
      ) : (
        <span
          className="font-heading font-medium text-[var(--text-primary)] leading-none"
          style={{ fontSize: Math.max(13, Math.round(size * 0.38)) }}
        >
          {initials}
        </span>
      )}
    </div>
  );
}
