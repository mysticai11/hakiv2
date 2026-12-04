import React, { useState, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { feedback } from '../lib/feedback.js';
import { useSkin } from './useSkin.js';

/**
 * Locked Root Tab Header (Today, Train idle, History).
 * Guarantees 0px vertical/horizontal drift on <h1> and rightSlot across tabs,
 * and single-source-of-truth Android notch clearance via --safe-top.
 */
export function RootHeader({ kicker = '', title, rightSlot = null }) {
  return (
    <header
      data-testid="root-header"
      className="shrink-0 w-full bg-bg px-screen flex items-end justify-between gap-3 z-20"
      style={{
        minHeight: 'var(--header-root-h)',
        paddingTop: 'calc(var(--safe-top) + 12px)',
        paddingBottom: '10px',
      }}
    >
      <div className="min-w-0 flex-1 flex flex-col justify-center py-1">
        <div
          className="text-caption font-clock font-medium text-text-3 leading-none mb-1.5 flex items-center flex-wrap gap-1.5"
          style={{ minHeight: '14px' }}
        >
          {kicker ? (
            <span className="break-words">{kicker}</span>
          ) : (
            '\u00A0'
          )}
        </div>
        <h1 className="font-heading text-h1 font-semibold text-text-1 leading-tight break-words">
          {title}
        </h1>
      </div>
      {rightSlot && (
        <div className="shrink-0 flex items-center py-1">
          {rightSlot}
        </div>
      )}
    </header>
  );
}

/**
 * Locked Pushed Sub-Screen Header (Body, Split, Settings).
 * Sticky opaque bar clearing Android notches via --safe-top with identical
 * (x, y) Back button and <h1> baseline across all pushed routes.
 */
export function PushHeader({ title, subtitle = '', onBack = null, rightSlot = null }) {
  const { skin } = useSkin();
  return (
    <header
      data-testid="push-header"
      className="shrink-0 w-full bg-bg border-b border-line px-screen flex items-center justify-between gap-3 z-20"
      style={{
        minHeight: 'var(--header-sub-h)',
        paddingTop: 'calc(var(--safe-top) + 10px)',
        paddingBottom: '10px',
      }}
    >
      <div className="flex items-center gap-1 min-w-0 flex-1">
        {onBack && (
          <button
            type="button"
            onClick={() => {
              feedback.tap();
              onBack();
            }}
            aria-label="Back"
            className="w-12 h-12 -ml-3 flex items-center justify-center rounded-full text-text-1 ui-press shrink-0"
          >
            <ArrowLeft size={20} strokeWidth={skin.iconStroke} />
          </button>
        )}
        <div className="min-w-0 flex-1 flex flex-col justify-center py-1">
          <h1 className="font-heading text-h2 font-semibold text-text-1 break-words leading-snug tracking-tight">
            {title}
          </h1>
          {subtitle ? (
            <span className="text-caption text-text-3 break-words leading-tight mt-0.5">
              {subtitle}
            </span>
          ) : null}
        </div>
      </div>
      {rightSlot && (
        <div className="shrink-0 flex items-center gap-1 py-1">
          {rightSlot}
        </div>
      )}
    </header>
  );
}

/**
 * Unified Screen frame with safe-area padding, consistent gutters,
 * and collapsing large display title linked smoothly to scroll position.
 */
export function Screen({
  title,
  eyebrow = null,
  onBack = null,
  rightSlot = null,
  collapsibleTitle = true,
  footerSlot = null,
  children,
  className = '',
  scrollRef = null,
}) {
  const { skin } = useSkin();
  const [collapsed, setCollapsed] = useState(false);
  const localScrollRef = useRef(null);
  const resolvedRef = scrollRef || localScrollRef;

  const handleScroll = (e) => {
    if (!collapsibleTitle) return;
    const top = e.currentTarget.scrollTop;
    const next = top > 28;
    if (next !== collapsed) setCollapsed(next);
  };

  return (
    <div
      className={`h-full w-full flex flex-col bg-bg text-text-1 overflow-hidden ${className}`}
    >
      <header
        className="shrink-0 px-screen pb-3 flex items-center justify-between gap-3 z-20 transition-colors"
        style={{
          paddingTop: 'max(var(--safe-top), 14px)',
          borderBottom: collapsed ? '1px solid var(--hairline)' : '1px solid transparent',
          backgroundColor: collapsed ? 'var(--bg)' : 'transparent',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                feedback.tap();
                onBack();
              }}
              aria-label="Back"
              className="w-12 h-12 -ml-3 flex items-center justify-center rounded-full text-text-1 ui-press shrink-0"
            >
              <ArrowLeft size={20} strokeWidth={skin.iconStroke} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            {eyebrow && !collapsed && (
              <div
                className="text-text-3 break-words mb-0.5"
                style={{ fontSize: 'var(--type-caption)', lineHeight: 1.25 }}
              >
                {eyebrow}
              </div>
            )}
            <h1
              className="font-heading font-semibold text-text-1 break-words origin-left transition-transform"
              style={{
                fontSize: collapsed ? 'var(--type-h3)' : 'var(--type-h1)',
                lineHeight: 1.08,
                transitionDuration: 'var(--dur-base)',
                transitionTimingFunction: 'var(--ease-out)',
              }}
            >
              {title}
            </h1>
          </div>
        </div>
        {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
      </header>

      <div
        ref={resolvedRef}
        onScroll={handleScroll}
        className="scroll-area flex-1 min-h-0 px-screen pb-28 space-y-5"
      >
        {children}
      </div>

      {footerSlot && (
        <div
          className="shrink-0 px-screen pt-2 bg-bg border-t border-line"
          style={{ paddingBottom: 'max(var(--safe-bottom), 14px)' }}
        >
          {footerSlot}
        </div>
      )}
    </div>
  );
}

/**
 * Uniform section header aligning strictly to the screen gutter.
 */
export function SectionHeader({ title, meta = null, action = null, rightAction = null, className = '' }) {
  const right = action || rightAction;
  return (
    <div className={`flex items-baseline justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="font-sans text-caption font-medium text-text-3 leading-snug break-words">
          {title}
        </h2>
        {meta && (
          <p className="text-meta text-text-2 mt-0.5 break-words">
            {meta}
          </p>
        )}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}
