import React from 'react';
import { store } from '../data/store.js';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-1)]">
          <div className="haki-card max-w-sm w-full p-5 space-y-4">
            <h2 className="font-heading text-lg font-bold">Something went wrong</h2>
            <p className="text-meta text-text-2 leading-relaxed">
              Your workout and body logs are safely saved locally. Reload to resume cleanly.
            </p>
            {this.state.error?.message && (
              <pre className="text-caption font-mono-num p-2.5 rounded-xl bg-well text-danger overflow-x-auto">
                {this.state.error.message}
              </pre>
            )}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 h-12 rounded-full haki-btn-primary text-sm"
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={() => {
                  store.discardActiveWorkout();
                  window.location.reload();
                }}
                className="px-4 h-12 rounded-xl haki-btn-secondary text-meta"
              >
                Clear Draft
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
