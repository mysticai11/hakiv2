import React, { useEffect, useState } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { Sheet, Surface, Button } from '../../ui/index.js';
import { feedback } from '../../lib/feedback.js';

/**
 * Per-screen error boundary so one failing view isolates cleanly
 * without taking down the rest of the app shell.
 */
export class ScreenErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, prevResetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  static getDerivedStateFromProps(nextProps, prevState) {
    if (nextProps.resetKey !== prevState.prevResetKey) {
      return {
        hasError: false,
        error: null,
        prevResetKey: nextProps.resetKey,
      };
    }
    return null;
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="px-4 py-8">
          <ErrorState
            title={`${this.props.label || 'Screen'} hit a snag`}
            message="Your logged sets and history are safely saved on this device."
            detail={this.state.error?.message}
            onRetry={() => {
              feedback.tap();
              this.setState({ hasError: false, error: null });
            }}
            secondaryLabel={this.props.onFallback ? 'Go to Today' : undefined}
            onSecondary={this.props.onFallback}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Delayed loading fallback:
 * Waits `delayMs` (default 140ms) before showing skeleton so fast local chunks don't flash.
 */
export function ScreenSkeleton({ delayMs = 140, kind = 'cards' }) {
  const [visible, setVisible] = useState(delayMs === 0);

  useEffect(() => {
    if (delayMs === 0) return undefined;
    const t = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(t);
  }, [delayMs]);

  if (!visible) return <div className="min-h-60" aria-hidden="true" />;

  if (kind === 'workout') {
    return (
      <div className="px-4 pt-3 pb-28 space-y-3 haki-fade-in" aria-busy="true" aria-label="Loading workout">
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="h-12 w-12 rounded-full bg-surface-2" />
          <div className="h-5 w-36 rounded-lg bg-surface-2" />
          <div className="h-12 w-20 rounded-full bg-surface-2" />
        </div>
        <div className="h-24 rounded-card bg-surface-1 border border-line" />
        <div className="h-44 rounded-card bg-surface-1 border border-line" />
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-28 space-y-3 haki-fade-in" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-40 rounded-xl bg-surface-2" />
      <div className="h-32 rounded-card bg-surface-1 border border-line" />
      <div className="h-28 rounded-card bg-surface-1 border border-line" />
      <div className="h-24 rounded-card bg-surface-1 border border-line" />
    </div>
  );
}

export function EmptyState({
  icon: Icon = null,
  title,
  body,
  actionLabel = null,
  onAction = null,
}) {
  return (
    <Surface level={1} padding="lg" className="text-center space-y-3">
      {Icon && (
        <div className="w-11 h-11 rounded-md bg-surface-2 border border-line flex items-center justify-center mx-auto text-text-2">
          <Icon size={20} strokeWidth={1.5} />
        </div>
      )}
      <div className="space-y-1">
        <p className="font-heading text-body font-medium text-text-1">{title}</p>
        {body && (
          <p className="text-meta text-text-2 max-w-xs mx-auto leading-relaxed">
            {body}
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <div className="pt-1 flex justify-center">
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              feedback.tap();
              onAction();
            }}
          >
            {actionLabel}
          </Button>
        </div>
      )}
    </Surface>
  );
}

export function ErrorState({
  title = 'Could not load view',
  message = 'Try reloading this view.',
  detail = null,
  onRetry = null,
  secondaryLabel = null,
  onSecondary = null,
}) {
  return (
    <Surface level={1} padding="md" className="space-y-3.5 border border-red-border">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-md bg-red-soft text-red flex items-center justify-center shrink-0">
          <AlertCircle size={18} strokeWidth={1.5} />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-heading text-body font-medium text-text-1">{title}</p>
          <p className="text-meta text-text-2 leading-relaxed">{message}</p>
        </div>
      </div>
      {detail && (
        <pre className="text-caption font-mono-num p-2.5 rounded-md bg-surface-2 text-red overflow-x-auto">
          {detail}
        </pre>
      )}
      <div className="flex items-center gap-2.5 pt-1">
        {onRetry && (
          <Button
            variant="primary"
            size="md"
            className="flex-1"
            icon={<RotateCcw size={14} />}
            onClick={onRetry}
          >
            Retry
          </Button>
        )}
        {secondaryLabel && onSecondary && (
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              feedback.tap();
              onSecondary();
            }}
          >
            {secondaryLabel}
          </Button>
        )}
      </div>
    </Surface>
  );
}

/**
 * Shared confirmation Sheet for destructive & high-impact decisions.
 * Never uses window.confirm/alert and meets 48px touch targets + backStack LIFO.
 */
export function ConfirmSheet({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
}) {
  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() => {
              feedback.tap();
              onClose?.();
            }}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            size="lg"
            className="flex-1"
            onClick={() => {
              if (destructive) feedback.destructive();
              else feedback.tap();
              onConfirm?.();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-meta text-text-2 leading-relaxed">{message}</p>
    </Sheet>
  );
}
