/**
 * Read-only Training Insights visibility preference (display-only, no schema change).
 * Defaults to enabled; toggling hides/shows optional Phase 4 insight cards across Today, History, and Body.
 */

const INSIGHTS_VISIBILITY_KEY = 'haki_insights_visible';
const listeners = new Set();

export function areInsightsVisible() {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(INSIGHTS_VISIBILITY_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setInsightsVisible(nextVal) {
  const normalized = nextVal !== false;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(INSIGHTS_VISIBILITY_KEY, normalized ? 'true' : 'false');
    }
  } catch {}
  listeners.forEach((fn) => {
    try {
      fn(normalized);
    } catch {}
  });
  return normalized;
}

export function subscribeInsightsVisibility(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
