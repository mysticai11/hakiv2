import React from 'react';
import { ChevronRight } from 'lucide-react';
import { feedback } from '../lib/feedback.js';
import { useSkin } from './useSkin.js';

/**
 * Unified tonal surface container across 3 elevation levels plus recessed well.
 * Automatically adapts border/catchlight/radius behavior to the active skin tokens.
 */
export function Surface({
  level = 1,
  divided = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}) {
  const levelClass =
    level === 'well'
      ? 'ui-well'
      : level === 3
        ? 'ui-surface-3'
        : level === 2
          ? 'ui-surface-2'
          : 'ui-surface-1';

  const padClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
        ? 'p-3.5'
        : padding === 'lg'
          ? 'p-6'
          : 'p-5';

  const divideClass = divided ? 'divide-y divide-[var(--hairline)]' : '';

  return (
    <div className={`${levelClass} ${padClass} ${divideClass} ${className}`} {...rest}>
      {children}
    </div>
  );
}

/**
 * Single uniform row component with left icon/index slot, primary/meta stack,
 * tabular right value, and automatic 48px+ touch target when interactive.
 */
export function ListRow({
  title,
  subtitle = null,
  value = null,
  leading = null,
  trailing = null,
  chevron = false,
  onPress = null,
  destructive = false,
  className = '',
}) {
  const { skin } = useSkin();
  const content = (
    <>
      {leading && <div className="shrink-0 flex items-center">{leading}</div>}
      <div className="min-w-0 flex-1">
        <div
          className={`font-semibold leading-snug break-words ${
            destructive ? 'text-[var(--red)]' : 'text-[var(--text-primary)]'
          }`}
          style={{ fontSize: 'var(--type-body)' }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            className="text-[var(--text-secondary)] break-words mt-0.5"
            style={{ fontSize: 'var(--type-meta)' }}
          >
            {subtitle}
          </div>
        )}
      </div>
      {(value !== null || trailing || chevron) && (
        <div className="shrink-0 flex items-center gap-2">
          {value !== null && (
            <span
              className="font-numeral font-semibold text-[var(--text-primary)]"
              style={{ fontSize: 'var(--type-meta)' }}
            >
              {value}
            </span>
          )}
          {trailing}
          {chevron && (
            <ChevronRight
              size={16}
              strokeWidth={skin.iconStroke}
              className="text-[var(--text-tertiary)]"
            />
          )}
        </div>
      )}
    </>
  );

  if (onPress) {
    return (
      <button
        type="button"
        onClick={() => {
          if (destructive) feedback.destructive();
          else feedback.tap();
          onPress();
        }}
        className={`w-full min-h-14 py-2.5 flex items-center justify-between gap-3 text-left ui-press ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={`w-full min-h-14 py-2.5 flex items-center justify-between gap-3 ${className}`}>
      {content}
    </div>
  );
}
