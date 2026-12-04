import React, {
  Profiler,
  memo,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  lazy,
  Suspense,
} from 'react';
import { Home, CirclePlay, BarChart2 } from 'lucide-react';
import { store, getLocalDateKey } from './data/store.js';
import { restTimer } from './data/restTimer.js';
import { nativeBridge } from './data/native.js';
import { backStack } from './data/backStack.js';
import { getBlockWeekInfo } from './data/program.js';
import { hasCompletedSets } from './data/analytics.js';
import { useSwipeNavigation } from './data/gestures.js';
import { formatElapsedClock, formatDateShort } from './data/formatters.js';
import { feedback, useReducedMotion } from './lib/feedback.js';
import Avatar from './components/Avatar.jsx';
import LaunchSplash from './components/LaunchSplash.jsx';
import StackedToast from './components/StackedToast.jsx';
import { ScreenErrorBoundary, ScreenSkeleton, ConfirmSheet } from './components/ui/States.jsx';
import { SkinProvider, RootHeader } from './ui/index.js';
import TodayScreen from './screens/TodayScreen.jsx';

const loadWorkoutScreen = () => import('./screens/WorkoutScreen.jsx');
const loadHistoryScreen = () => import('./screens/HistoryScreen.jsx');
const loadBodyScreen = () => import('./screens/BodyScreen.jsx');
const loadSplitScreen = () => import('./screens/SplitScreen.jsx');
const loadSettingsScreen = () => import('./screens/SettingsScreen.jsx');

const loadProfileModal = () => import('./components/ProfileModal.jsx');
const loadShareCardModal = () => import('./components/ShareCardModal.jsx');
const loadWelcomeSetupModal = () => import('./components/WelcomeSetupModal.jsx');
const loadWorkoutSummaryModal = () => import('./components/WorkoutSummaryModal.jsx');
const loadLiftProgressionSheet = () => import('./components/LiftProgressionSheet.jsx');

const WorkoutScreen = lazy(loadWorkoutScreen);
const HistoryScreen = lazy(loadHistoryScreen);
const BodyScreen = lazy(loadBodyScreen);
const SplitScreen = lazy(loadSplitScreen);
const SettingsScreen = lazy(loadSettingsScreen);

const ProfileModal = lazy(loadProfileModal);
const ShareCardModal = lazy(loadShareCardModal);
const WelcomeSetupModal = lazy(loadWelcomeSetupModal);
const WorkoutSummaryModal = lazy(loadWorkoutSummaryModal);
const LiftProgressionSheet = lazy(loadLiftProgressionSheet);

const PerfFrameMonitor =
  import.meta.env.MODE === 'perf' ? lazy(() => import('./dev/FrameMonitor.jsx')) : null;
const DevIdentityGallery =
  import.meta.env.DEV || import.meta.env.MODE === 'perf'
    ? lazy(() => import('./dev/IdentityGallery.jsx'))
    : null;

function readInitialGalleryState() {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'perf') || typeof window === 'undefined') {
    return false;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('gallery') === '1' || window.location.hash === '#gallery';
  } catch {
    return false;
  }
}

const ROOT_TAB_ORDER = ['today', 'workout', 'history'];
const PUSH_SCREENS = ['body', 'split', 'settings'];

/**
 * Isolated 1-second session elapsed ticker so the App shell and screens
 * never re-render while a workout timer is running.
 */
const LiveSessionClock = memo(function LiveSessionClock({ sessionId, isPaused, className = '' }) {
  const [label, setLabel] = useState(() => formatElapsedClock(store.getActiveElapsedSeconds()));

  useEffect(() => {
    const sync = () => setLabel(formatElapsedClock(store.getActiveElapsedSeconds()));
    sync();
    if (!sessionId || isPaused) return undefined;
    const id = setInterval(sync, 1000);
    return () => clearInterval(id);
  }, [sessionId, isPaused]);

  return <span className={className}>{label}</span>;
});

const FreezeWhenHidden = memo(
  function FreezeWhenHidden({ children }) {
    return children;
  },
  (_prev, next) => !next.active
);

const IS_PERF_MODE = import.meta.env.MODE === 'perf';
function onPerfProfilerRender(id) {
  if (!IS_PERF_MODE || typeof window === 'undefined') return;
  const stats = (window.__HAKI_PERF__ = window.__HAKI_PERF__ || { appRenders: 0, workoutRenders: 0 });
  if (id === 'AppShell') stats.appRenders += 1;
  if (id === 'WorkoutScreen') stats.workoutRenders += 1;
}

export default function App() {
  if (IS_PERF_MODE && typeof window !== 'undefined') {
    const s = (window.__HAKI_PERF__ = window.__HAKI_PERF__ || { appRenders: 0, workoutRenders: 0, appBodyRenders: 0, workoutBodyRenders: 0 });
    s.appBodyRenders = (s.appBodyRenders || 0) + 1;
  }
  const [, setTick] = useState(0);
  const [ready, setReady] = useState(false);
  const [splashPhase, setSplashPhase] = useState('playing'); // 'playing' | 'exiting' | 'done'
  const [welcomeKey, setWelcomeKey] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(readInitialGalleryState);
  const [screen, setScreen] = useState('today'); // 'today' | 'workout' | 'history' | 'body' | 'split' | 'settings'
  const [visitedTabs, setVisitedTabs] = useState({ today: true, workout: false, history: false });
  const [historyParams, setHistoryParams] = useState({ date: null, workoutId: null, initialTab: null });
  const [bodyInitialTab, setBodyInitialTab] = useState(null);
  const [splitInitialTab, setSplitInitialTab] = useState(null);
  const [openWeightSignal, setOpenWeightSignal] = useState(0);
  const [openFinishSignal, setOpenFinishSignal] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [shareSession, setShareSession] = useState(null);
  const [summaryWorkout, setSummaryWorkout] = useState(null);
  const [inspectedLift, setInspectedLift] = useState(null);
  const [showWelcome, setShowWelcome] = useState(false);
  const [leaveWorkoutConfirmOpen, setLeaveWorkoutConfirmOpen] = useState(false);
  const [mountedModals, setMountedModals] = useState({
    profile: false,
    share: false,
    summary: false,
    welcome: false,
    lift: false,
  });
  const [restCompleteBanner, setRestCompleteBanner] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [lastRootTab, setLastRootTab] = useState('today');
  const [renderedPush, setRenderedPush] = useState(null);
  const [pushAnim, setPushAnim] = useState('open');
  const [coverRendered, setCoverRendered] = useState(false);
  const [coverAnim, setCoverAnim] = useState('open');

  const prevTimerActiveRef = useRef(restTimer.getState().isActive);
  const restBannerTimerRef = useRef(null);
  const pushExitTimerRef = useRef(null);
  const coverExitTimerRef = useRef(null);
  const preWorkoutTabRef = useRef('today');
  const toastTimersRef = useRef(new Map());
  const toastSeqRef = useRef(0);
  const screenHistoryRef = useRef(['today']);
  const screenRef = useRef('today');
  const showWelcomeRef = useRef(false);
  const tabScrollRefs = useRef({ today: null, history: null });
  const pushScrollRef = useRef(null);
  const scrollPositionsRef = useRef({ today: 0, history: 0 });
  const skipNextHistoryScrollRestoreRef = useRef(false);
  const reduceMotion = useReducedMotion();

  const ensureModalMounted = (key) => {
    setMountedModals(prev => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  useEffect(() => {
    if (profileOpen) ensureModalMounted('profile');
  }, [profileOpen]);
  useEffect(() => {
    if (shareSession) ensureModalMounted('share');
  }, [shareSession]);
  useEffect(() => {
    if (summaryWorkout) ensureModalMounted('summary');
  }, [summaryWorkout]);
  useEffect(() => {
    showWelcomeRef.current = showWelcome;
    if (showWelcome) ensureModalMounted('welcome');
  }, [showWelcome]);
  useEffect(() => {
    if (inspectedLift) ensureModalMounted('lift');
  }, [inspectedLift]);

  const captureCurrentScroll = (cur) => {
    if (cur === 'today' || cur === 'history') {
      const el = tabScrollRefs.current[cur];
      if (el) scrollPositionsRef.current[cur] = el.scrollTop;
    }
  };

  const navigateTo = (nextScreen, opts = {}) => {
    const {
      replace = false,
      resetHistory = false,
      initialTab = undefined,
      historyDate = undefined,
      historyWorkoutId = undefined,
    } = opts;
    const curScreen = screenRef.current;

    if (
      nextScreen === 'history' &&
      (initialTab !== undefined || historyDate !== undefined || historyWorkoutId !== undefined)
    ) {
      setHistoryParams({
        date: historyDate ?? null,
        workoutId: historyWorkoutId ?? null,
        initialTab: initialTab ?? null,
      });
      if (historyDate !== undefined || historyWorkoutId !== undefined) {
        skipNextHistoryScrollRestoreRef.current = true;
      }
    } else if (nextScreen === 'body' && initialTab !== undefined) {
      setBodyInitialTab(initialTab ?? null);
    } else if (nextScreen === 'split' && initialTab !== undefined) {
      setSplitInitialTab(initialTab ?? null);
    }

    if (nextScreen === 'workout' && curScreen !== 'workout') {
      preWorkoutTabRef.current = curScreen === 'history' ? 'history' : 'today';
    }

    if (ROOT_TAB_ORDER.includes(nextScreen)) {
      setVisitedTabs(prev => (prev[nextScreen] ? prev : { ...prev, [nextScreen]: true }));
      if (!(nextScreen === 'workout' && Boolean(store.activeSession))) {
        setLastRootTab(nextScreen);
      }
    }

    setToasts(prev => prev.filter(t => Boolean(t.undoFn)));

    if (resetHistory) {
      screenHistoryRef.current = nextScreen === 'today' ? ['today'] : ['today', nextScreen];
    } else if (nextScreen !== curScreen) {
      const stack = screenHistoryRef.current;
      if (replace) {
        stack[Math.max(0, stack.length - 1)] = nextScreen;
      } else if (stack[stack.length - 1] !== nextScreen) {
        stack.push(nextScreen);
        if (stack.length > 24) stack.splice(0, stack.length - 24);
      }
    }

    if (nextScreen !== curScreen) {
      captureCurrentScroll(curScreen);
      screenRef.current = nextScreen;
      setScreen(nextScreen);
    }
  };

  const navigateBack = () => {
    const stack = screenHistoryRef.current;
    const curScreen = screenRef.current;
    setToasts(prev => prev.filter(t => Boolean(t.undoFn)));

    if (stack.length > 1) {
      stack.pop();
      const target = stack[stack.length - 1] || 'today';
      captureCurrentScroll(curScreen);
      if (ROOT_TAB_ORDER.includes(target)) {
        setVisitedTabs(prev => (prev[target] ? prev : { ...prev, [target]: true }));
        if (!(target === 'workout' && Boolean(store.activeSession))) {
          setLastRootTab(target);
        }
      }
      screenRef.current = target;
      setScreen(target);
      return true;
    }
    if (curScreen !== 'today') {
      captureCurrentScroll(curScreen);
      screenHistoryRef.current = ['today'];
      setLastRootTab('today');
      screenRef.current = 'today';
      setScreen('today');
      return true;
    }
    return false;
  };

  const dismissToast = (id, wasUndo = false) => {
    const tm = toastTimersRef.current.get(id);
    if (tm) {
      clearTimeout(tm);
      toastTimersRef.current.delete(id);
    }
    setToasts(prev => prev.filter(t => t.id !== id));
    if (wasUndo) {
      showToast('Restored');
    }
  };

  const showToast = (message, undoFn = null) => {
    const id = `t_${++toastSeqRef.current}`;
    const item = { id, message, undoFn };
    setToasts(prev => [...prev.slice(-2), item]);
    const tm = setTimeout(() => {
      toastTimersRef.current.delete(id);
      setToasts(prev => prev.filter(t => t.id !== id));
    }, undoFn ? 4200 : 2600);
    toastTimersRef.current.set(id, tm);
  };

  useEffect(() => {
    const unsub = store.subscribe(() => setTick(t => t + 1));
    const flushWrites = () => store.flushPendingWrites();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushWrites();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushWrites);
    (async () => {
      await store.init();
      await nativeBridge.init(store.theme);
      store._scheduleWidgetSync(restTimer.getState());
      const prof = store.activeProfile;
      if (
        !prof.hasCompletedSetup &&
        (prof.workouts?.length || 0) === 0 &&
        (prof.weights?.length || 0) === 0
      ) {
        loadWelcomeSetupModal().catch(() => { });
        setMountedModals(prev => (prev.welcome ? prev : { ...prev, welcome: true }));
        setShowWelcome(true);
      }
      if (store.activeSession) {
        setVisitedTabs(prev => ({ ...prev, workout: true }));
      }
      setReady(true);
    })();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushWrites);
      unsub();
    };
  }, []);

  // Choreographed finite one-shot launch reveal
  useEffect(() => {
    if (!ready) return undefined;
    const holdMs = reduceMotion ? 0 : 540;
    const exitMs = reduceMotion ? 130 : 200;
    const tExit = setTimeout(() => setSplashPhase('exiting'), holdMs);
    const tDone = setTimeout(() => setSplashPhase('done'), holdMs + exitMs);
    return () => {
      clearTimeout(tExit);
      clearTimeout(tDone);
    };
  }, [ready, reduceMotion]);

  // Warm primary tabs quickly after first paint and secondary routes/modals on idle
  useEffect(() => {
    if (!ready) return undefined;
    const primaryTimer = setTimeout(() => {
      loadWorkoutScreen().catch(() => { });
      loadHistoryScreen().catch(() => { });
    }, 80);
    const warmSecondary = () => {
      loadBodyScreen().catch(() => { });
      loadSplitScreen().catch(() => { });
      loadSettingsScreen().catch(() => { });
      loadProfileModal().catch(() => { });
      loadShareCardModal().catch(() => { });
      loadWorkoutSummaryModal().catch(() => { });
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warmSecondary, { timeout: 1500 });
      return () => {
        clearTimeout(primaryTimer);
        window.cancelIdleCallback(id);
      };
    }
    const id = setTimeout(warmSecondary, 800);
    return () => {
      clearTimeout(primaryTimer);
      clearTimeout(id);
    };
  }, [ready]);

  // Isolated rest-timer completion banner & background widget sync (no 500ms root re-renders)
  useEffect(() => {
    let lastWidgetTimerSec = -1;
    return restTimer.subscribe((next) => {
      if (prevTimerActiveRef.current && !next.isActive && next.remainingSeconds === 0) {
        setRestCompleteBanner(true);
        if (restBannerTimerRef.current) clearTimeout(restBannerTimerRef.current);
        restBannerTimerRef.current = setTimeout(() => setRestCompleteBanner(false), 4000);
      }
      const nextSec = next.isActive ? next.remainingSeconds : 0;
      if (
        prevTimerActiveRef.current !== next.isActive ||
        nextSec === 0 ||
        Math.abs(nextSec - lastWidgetTimerSec) >= 5
      ) {
        lastWidgetTimerSec = nextSec;
        store._scheduleWidgetSync(next);
      }
      prevTimerActiveRef.current = next.isActive;
    });
  }, []);

  const activeSessionId = store.activeSession?.id || null;
  const activeSessionPaused = Boolean(store.activeSession?.isPaused);

  useEffect(() => {
    if (activeSessionId) {
      setVisitedTabs(prev => (prev.workout ? prev : { ...prev, workout: true }));
    }
  }, [activeSessionId]);

  useEffect(() => {
    if (!activeSessionId || screen !== 'workout') {
      nativeBridge.allowSleep();
      return;
    }
    nativeBridge.keepAwake();
    return () => {
      nativeBridge.allowSleep();
    };
  }, [screen, activeSessionId]);

  // Restore scroll positions smoothly when toggling tabs or push screens
  useLayoutEffect(() => {
    screenRef.current = screen;
    if (screen === 'today' || screen === 'history') {
      const el = tabScrollRefs.current[screen];
      if (!el) return;
      if (screen === 'history' && skipNextHistoryScrollRestoreRef.current) {
        skipNextHistoryScrollRestoreRef.current = false;
        scrollPositionsRef.current.history = 0;
        el.scrollTop = 0;
      } else {
        el.scrollTop = scrollPositionsRef.current[screen] || 0;
      }
    } else if (PUSH_SCREENS.includes(screen) && pushScrollRef.current) {
      pushScrollRef.current.scrollTop = 0;
    }
  }, [screen]);

  // Unified Android hardware Back handler:
  // topmost sheet -> modal -> live workout cover minimize -> pop stack -> minimize at root
  useEffect(() => {
    return nativeBridge.setBackHandler(() => {
      if (backStack.popTop()) return;
      if (showWelcomeRef.current) {
        nativeBridge.minimizeApp();
        return;
      }
      if (screenRef.current === 'workout' && Boolean(store.activeSession)) {
        feedback.tap();
        const retTab = preWorkoutTabRef.current === 'history' ? 'history' : 'today';
        navigateTo(retTab, { resetHistory: true });
        return;
      }
      if (navigateBack()) return;
      nativeBridge.minimizeApp();
    });
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    return nativeBridge.setDeepLinkHandler((url) => {
      const target = String(url || '').toLowerCase();
      if (target.includes('start-workout')) {
        if (!store.activeSession) {
          store.startScheduledWorkout(getLocalDateKey());
        }
        navigateTo('workout', { dir: 'sheet' });
      } else if (target.includes('workout')) {
        navigateTo('workout', { dir: 'sheet' });
      } else if (target.includes('weight') || target.includes('body')) {
        setOpenWeightSignal(n => n + 1);
        navigateTo('body', { initialTab: 'weight' });
      } else if (target.includes('progress') || target.includes('history') || target.includes('stats')) {
        navigateTo('history', { initialTab: 'stats', resetHistory: true });
      } else if (target.includes('split')) {
        navigateTo('split');
      }
    });
  }, [ready]);

  const profile = store.activeProfile;
  const activeSession = store.activeSession;
  const hasActiveSession = Boolean(activeSession);
  const todayKey = getLocalDateKey();

  const handleStartWorkout = (modeOrDate = 'scheduled') => {
    feedback.tap();
    if (modeOrDate === 'finish') {
      setOpenFinishSignal(n => n + 1);
      navigateTo('workout', { dir: 'sheet' });
      return;
    }
    if (modeOrDate === 'resume') {
      navigateTo('workout', { dir: 'sheet' });
      return;
    }
    if (modeOrDate === 'freestyle') {
      store.startFreestyleWorkout(getLocalDateKey());
    } else if (modeOrDate === 'scheduled') {
      store.startScheduledWorkout(getLocalDateKey());
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(modeOrDate)) {
      store.startFreestyleWorkout(modeOrDate);
    }
    navigateTo('workout', { dir: 'sheet' });
  };

  const handleStartRoutine = (routineOrDay) => {
    feedback.tap();
    store.startRoutine(routineOrDay, getLocalDateKey(), Boolean(routineOrDay?.isRest));
    navigateTo('workout', { dir: 'sheet' });
  };

  const handleResetAllData = async () => {
    restTimer.skip();
    await store.resetAllData();
    setProfileOpen(false);
    setShareSession(null);
    setSummaryWorkout(null);
    setInspectedLift(null);
    setLeaveWorkoutConfirmOpen(false);
    setRestCompleteBanner(false);
    setHistoryParams({ date: null, workoutId: null, initialTab: null });
    setBodyInitialTab(null);
    setSplitInitialTab(null);
    setOpenWeightSignal(0);
    setOpenFinishSignal(0);
    setVisitedTabs({ today: true, workout: false, history: false });
    scrollPositionsRef.current = { today: 0, history: 0 };
    if (pushExitTimerRef.current) {
      clearTimeout(pushExitTimerRef.current);
      pushExitTimerRef.current = null;
    }
    if (coverExitTimerRef.current) {
      clearTimeout(coverExitTimerRef.current);
      coverExitTimerRef.current = null;
    }
    setRenderedPush(null);
    setCoverRendered(false);
    screenHistoryRef.current = ['today'];
    screenRef.current = 'today';
    setScreen('today');
    setLastRootTab('today');
    loadWelcomeSetupModal().catch(() => { });
    ensureModalMounted('welcome');
    setWelcomeKey((k) => k + 1);
    setShowWelcome(true);
    showToast('All local data cleared');
  };

  const navTabs = [
    { id: 'today', label: 'Today', icon: Home },
    { id: 'workout', label: 'Train', icon: CirclePlay, isLive: hasActiveSession },
    { id: 'history', label: 'History', icon: BarChart2 },
  ];

  const isPushOpen = PUSH_SCREENS.includes(screen);
  const visibleRootTab = isPushOpen
    ? lastRootTab
    : (screen === 'workout' && hasActiveSession ? lastRootTab : screen);
  const isCoverOpen = ready && screen === 'workout' && hasActiveSession;
  const activeNavIdx = Math.max(0, navTabs.findIndex(t => t.id === visibleRootTab));
  const effectivePush = isPushOpen ? screen : renderedPush;
  const effectiveCover = (isCoverOpen || coverRendered) && hasActiveSession;

  useEffect(() => {
    if (pushExitTimerRef.current) {
      clearTimeout(pushExitTimerRef.current);
      pushExitTimerRef.current = null;
    }
    if (isPushOpen) {
      setRenderedPush(screen);
      setPushAnim('open');
    } else if (renderedPush) {
      if (reduceMotion) {
        setRenderedPush(null);
      } else {
        setPushAnim('exiting');
        pushExitTimerRef.current = setTimeout(() => {
          setRenderedPush(null);
          pushExitTimerRef.current = null;
        }, 260);
      }
    }
  }, [isPushOpen, screen, reduceMotion]);

  useEffect(() => {
    if (coverExitTimerRef.current) {
      clearTimeout(coverExitTimerRef.current);
      coverExitTimerRef.current = null;
    }
    if (isCoverOpen) {
      setCoverRendered(true);
      setCoverAnim('open');
    } else if (coverRendered) {
      if (reduceMotion) {
        setCoverRendered(false);
      } else {
        setCoverAnim('closing');
        coverExitTimerRef.current = setTimeout(() => {
          setCoverRendered(false);
          coverExitTimerRef.current = null;
        }, 260);
      }
    }
  }, [isCoverOpen, reduceMotion]);

  useEffect(() => {
    return () => {
      if (pushExitTimerRef.current) clearTimeout(pushExitTimerRef.current);
      if (coverExitTimerRef.current) clearTimeout(coverExitTimerRef.current);
    };
  }, []);

  const fullWeekdayDate = (() => {
    const d = new Date(`${todayKey}T12:00:00`);
    return Number.isNaN(d.getTime())
      ? formatDateShort(todayKey)
      : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  })();

  const activeProgram = store.getActiveProgram();
  const blockInfo = activeProgram ? getBlockWeekInfo(activeProgram.block, todayKey) : null;
  const sevenDaysAgoKey = (() => {
    const d = new Date(`${todayKey}T12:00:00`);
    d.setDate(d.getDate() - 6);
    return getLocalDateKey(d);
  })();
  const sessions7d = (profile.workouts || []).filter(
    (w) => hasCompletedSets(w) && (w.dateKey || '') >= sevenDaysAgoKey
  ).length;

  const headerMeta = {
    today: { kicker: fullWeekdayDate, title: 'Today' },
    workout: {
      kicker: activeProgram
        ? `${activeProgram.name}${blockInfo ? ` · Wk ${blockInfo.weekNumber}` : ''}`
        : (profile.split?.name || 'Ready to train'),
      title: 'Train',
    },
    history: {
      kicker: `${sessions7d} ${sessions7d === 1 ? 'session' : 'sessions'} · Last 7 days`,
      title: 'History',
    },
  };
  const currentHeader = headerMeta[visibleRootTab] || headerMeta.today;
  const anyModalOpen = Boolean(
    profileOpen ||
    shareSession ||
    summaryWorkout ||
    inspectedLift ||
    showWelcome ||
    leaveWorkoutConfirmOpen
  );

  const appSwipeHandlers = useSwipeNavigation({
    enabled:
      ready &&
      !anyModalOpen &&
      !isCoverOpen &&
      (screen === 'today' || (screen === 'workout' && !hasActiveSession)),
    onEdgeSwipeRight: () => {
      if (screenRef.current !== 'today' || screenHistoryRef.current.length > 1) {
        navigateBack();
      }
    },
    onSwipeLeft: () => {
      if (screenRef.current === 'today') {
        if (hasActiveSession) {
          navigateTo('history', { initialTab: 'workouts' });
        } else {
          navigateTo('workout');
        }
      } else if (screenRef.current === 'workout' && !hasActiveSession) {
        navigateTo('history', { initialTab: 'workouts' });
      }
    },
    onSwipeRight: () => {
      if (screenRef.current === 'workout' && !hasActiveSession) {
        navigateTo('today');
      }
    },
  });

  const scrollPaddingClass = 'min-h-full pb-36';
  const appRevealed = ready && splashPhase !== 'playing';
  const rootLayerHidden = isPushOpen || isCoverOpen;

  const rootLayerStyle = {
    transform:
      (isPushOpen || isCoverOpen) && !reduceMotion
        ? 'translate3d(-14%, 0, 0)'
        : 'translate3d(0, 0, 0)',
    transition: reduceMotion
      ? 'none'
      : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
    pointerEvents: rootLayerHidden ? 'none' : 'auto',
  };

  const tabLayerStyle = (isActive) => ({
    opacity: isActive ? 1 : 0,
    visibility: isActive ? 'visible' : 'hidden',
    contentVisibility: isActive ? 'visible' : 'hidden',
    zIndex: isActive ? 2 : 1,
    pointerEvents: isActive ? 'auto' : 'none',
    transition: reduceMotion
      ? 'none'
      : isActive
        ? 'opacity 120ms ease-out'
        : 'opacity 120ms ease-out, visibility 0s linear 120ms',
  });

  const rootProfileSlot = (
    <button
      type="button"
      onClick={() => {
        feedback.tap();
        setProfileOpen(true);
      }}
      aria-label={profile.name ? `Open profile and settings (${profile.name})` : 'Open profile and settings'}
      className="relative w-12 h-12 -mr-1 rounded-full flex items-center justify-center ui-press shrink-0"
    >
      <Avatar profile={profile} size={40} />
    </button>
  );

  const shellContent = (
    <div className="app-stage">
      <div id="app-shell" className="app-shell" {...appSwipeHandlers}>
        <div className="haki-noise-overlay" aria-hidden="true" />
        {/* Receding Root Layer (Today / Train idle / History + Locked RootHeader + Stationary Dock) */}
        {appRevealed && (
          <div
            className="absolute inset-0 flex flex-col overflow-hidden bg-bg will-change-transform haki-launch-enter"
            style={rootLayerStyle}
            aria-hidden={rootLayerHidden || undefined}
            inert={rootLayerHidden ? '' : undefined}
          >
            <RootHeader
              kicker={currentHeader.kicker}
              title={currentHeader.title}
              rightSlot={rootProfileSlot}
            />

            {/* Root Tab Keep-Alive Crossfade Stack (0px jump, preserved scrollTop) */}
            <main className="relative flex-1 min-h-0 overflow-hidden bg-bg">
              <>
                {/* Today Tab */}
                <div
                  ref={el => {
                    tabScrollRefs.current.today = el;
                  }}
                  aria-hidden={visibleRootTab !== 'today' || undefined}
                  inert={visibleRootTab !== 'today' ? '' : undefined}
                  className="scroll-area absolute inset-0 bg-bg"
                  style={tabLayerStyle(visibleRootTab === 'today')}
                >
                  <div className={scrollPaddingClass}>
                    <FreezeWhenHidden active={visibleRootTab === 'today' && !isPushOpen && !isCoverOpen}>
                      <ScreenErrorBoundary label="Today">
                        <TodayScreen
                          onStartWorkout={handleStartWorkout}
                          onStartRoutine={handleStartRoutine}
                          onOpenBody={() => {
                            setOpenWeightSignal(0);
                            navigateTo('body');
                          }}
                          onQuickLogWeight={() => {
                            setOpenWeightSignal(n => Math.max(1, n + 1));
                            navigateTo('body', { initialTab: 'weight' });
                          }}
                          onInspectLift={(lift) => setInspectedLift(lift)}
                          onOpenHistory={(date, workoutId = null, initialTab = null) =>
                            navigateTo('history', {
                              historyDate: date,
                              historyWorkoutId: workoutId,
                              initialTab,
                            })
                          }
                        />
                      </ScreenErrorBoundary>
                    </FreezeWhenHidden>
                  </div>
                </div>

                {/* Train Idle Tab (when no live workout is active) */}
                {visitedTabs.workout && !hasActiveSession && (
                  <div
                    aria-hidden={visibleRootTab !== 'workout' || undefined}
                    inert={visibleRootTab !== 'workout' ? '' : undefined}
                    className="scroll-area absolute inset-0 bg-bg"
                    style={tabLayerStyle(visibleRootTab === 'workout')}
                  >
                    <div className={scrollPaddingClass}>
                      <FreezeWhenHidden active={visibleRootTab === 'workout' && !isPushOpen && !isCoverOpen}>
                        <ScreenErrorBoundary
                          label="Workout"
                          onFallback={() => navigateTo('today', { resetHistory: true })}
                        >
                          <Suspense fallback={<ScreenSkeleton kind="workout" />}>
                            <WorkoutScreen
                              restCompleteBanner={restCompleteBanner}
                              onDismissRestBanner={() => setRestCompleteBanner(false)}
                              openFinishSignal={openFinishSignal}
                              onConsumeFinishSignal={() => setOpenFinishSignal(0)}
                              onInspectLift={(lift) => setInspectedLift(lift)}
                              onLeaveWorkout={() => {
                                feedback.tap();
                                const retTab = preWorkoutTabRef.current === 'history' ? 'history' : 'today';
                                navigateTo(retTab, { resetHistory: true });
                              }}
                              onSaved={(saved) => {
                                setHistoryParams({
                                  date: saved?.dateKey || null,
                                  workoutId: saved?.id || null,
                                  initialTab: null,
                                });
                                navigateTo('today', { resetHistory: true });
                                if (saved) setSummaryWorkout(saved);
                              }}
                              onDiscarded={() =>
                                navigateTo('today', { resetHistory: true })
                              }
                              onToast={showToast}
                            />
                          </Suspense>
                        </ScreenErrorBoundary>
                      </FreezeWhenHidden>
                    </div>
                  </div>
                )}

                {/* History Tab */}
                {visitedTabs.history && (
                  <div
                    ref={el => {
                      tabScrollRefs.current.history = el;
                    }}
                    aria-hidden={visibleRootTab !== 'history' || undefined}
                    inert={visibleRootTab !== 'history' ? '' : undefined}
                    className="scroll-area absolute inset-0 bg-bg"
                    style={tabLayerStyle(visibleRootTab === 'history')}
                  >
                    <div className={scrollPaddingClass}>
                      <FreezeWhenHidden active={visibleRootTab === 'history' && !isPushOpen && !isCoverOpen}>
                        <ScreenErrorBoundary
                          label="History"
                          onFallback={() => navigateTo('today', { resetHistory: true })}
                        >
                          <Suspense fallback={<ScreenSkeleton />}>
                            <HistoryScreen
                              initialDate={historyParams.date}
                              initialWorkoutId={historyParams.workoutId}
                              initialTab={historyParams.initialTab}
                              onStartWorkoutForDate={(dk) => handleStartWorkout(dk)}
                              onRepeatWorkout={(pastWorkout) => {
                                store.startFromPastWorkout(pastWorkout, getLocalDateKey());
                                navigateTo('workout');
                              }}
                              onOpenBody={() => navigateTo('body')}
                              onOpenSplit={() => navigateTo('split')}
                              onSwipeBoundaryRight={() =>
                                navigateTo(hasActiveSession ? 'today' : 'workout')
                              }
                              onEdgeBack={() => navigateBack()}
                              onInspectLift={(lift) => setInspectedLift(lift)}
                              onToast={showToast}
                            />
                          </Suspense>
                        </ScreenErrorBoundary>
                      </FreezeWhenHidden>
                    </div>
                  </div>
                )}
              </>
            </main>

            {/* Subtle Push Recession Scrim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 bg-black"
              style={{
                opacity: isPushOpen || isCoverOpen ? 0.28 : 0,
                transition: reduceMotion ? 'none' : 'opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />

            {/* Docked Solid-Backed Navigation Bar (no content bleed underneath) */}
            <div
              className="haki-bottom-chrome pointer-events-none absolute bottom-0 left-0 right-0 z-20 bg-bg border-t border-line"
              style={{
                paddingTop: '8px',
                paddingLeft: 'var(--screen-px)',
                paddingRight: 'var(--screen-px)',
                paddingBottom: 'max(var(--safe-bottom), 10px)',
              }}
            >
              <nav
                aria-label="Main Navigation"
                style={{ borderRadius: 'var(--panel-r)' }}
                className="pointer-events-auto w-full haki-glass border border-line-strong p-1.5"
              >
                <div className="relative grid grid-cols-3 gap-1.5">
                  <span
                    aria-hidden="true"
                    className="haki-dock-pill absolute top-0 bottom-0 left-0 rounded-card pointer-events-none will-change-transform"
                    style={{
                      width: 'calc((100% - 12px) / 3)',
                      transform: `translate3d(calc(${activeNavIdx * 100}% + ${activeNavIdx * 6}px), 0, 0)`,
                      transition: reduceMotion ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                  {navTabs.map(tab => {
                    const Icon = tab.icon;
                    const active = visibleRootTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onPointerDown={() => {
                          if (tab.id === 'workout') loadWorkoutScreen().catch(() => { });
                          else if (tab.id === 'history') loadHistoryScreen().catch(() => { });
                        }}
                        onClick={() => {
                          feedback.tap();
                          navigateTo(tab.id, {
                            resetHistory: tab.id === 'today',
                            initialTab: null,
                            historyDate: tab.id === 'history' ? null : undefined,
                            historyWorkoutId: tab.id === 'history' ? null : undefined,
                          });
                        }}
                        className={`relative min-h-14 rounded-card flex flex-col items-center justify-center gap-1 px-2 transition-colors duration-fast ui-press ${active
                          ? 'text-text-1'
                          : 'text-text-3 hover:text-text-2'
                          }`}
                      >
                        <div className="relative z-10 flex items-center justify-center">
                          <Icon
                            size={20}
                            strokeWidth={1.5}
                            className={active ? 'text-text-1' : ''}
                          />
                          {tab.isLive && (
                            <span
                              className={`absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ${activeSessionPaused ? 'bg-text-3' : 'bg-green'
                                }`}
                            />
                          )}
                        </div>
                        <div className="relative z-10 flex items-center gap-1.5">
                          {tab.isLive ? (
                            <LiveSessionClock
                              sessionId={activeSessionId}
                              isPaused={activeSessionPaused}
                              className="text-caption font-clock font-bold leading-none text-text-1"
                            />
                          ) : (
                            <span
                              className={`text-caption leading-none ${active ? 'font-bold text-text-1' : 'font-medium text-text-3'
                                }`}
                            >
                              {tab.label}
                            </span>
                          )}
                        </div>
                        <span
                          aria-hidden="true"
                          className={`relative z-10 w-4 h-0.5 rounded-full transition-opacity duration-fast ${active ? 'bg-ember opacity-100' : 'opacity-0'
                            }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </nav>
            </div>
          </div>
        )}

        {/* Hardware Push Layer (Body, Split, Settings) with Symmetric Push & Pop */}
        {appRevealed && effectivePush && (
          <div
            ref={pushScrollRef}
            className={`absolute inset-0 z-30 flex flex-col overflow-hidden bg-bg haki-push-shadow ${!isPushOpen && pushAnim === 'exiting' ? 'haki-nav-pop pointer-events-none' : 'haki-nav-push'
              }`}
          >
            <ScreenErrorBoundary
              label={effectivePush.charAt(0).toUpperCase() + effectivePush.slice(1)}
              onFallback={() => navigateTo('today', { resetHistory: true })}
            >
              <Suspense fallback={<ScreenSkeleton />}>
                {effectivePush === 'body' && (
                  <BodyScreen
                    initialTab={bodyInitialTab}
                    openWeightSignal={openWeightSignal}
                    onConsumeWeightSignal={() => setOpenWeightSignal(0)}
                    onBack={() => navigateBack()}
                    onOpenHistory={(date, initialTab = 'calendar') =>
                      navigateTo('history', { historyDate: date, initialTab })
                    }
                    onEdgeBack={() => navigateBack()}
                    onToast={showToast}
                  />
                )}
                {effectivePush === 'split' && (
                  <SplitScreen
                    initialTab={splitInitialTab}
                    onBack={() => navigateBack()}
                    onStartRoutine={handleStartRoutine}
                    onResumeWorkout={() => navigateTo('workout')}
                    onInspectLift={(lift) => setInspectedLift(lift)}
                    onOpenAnalytics={() => navigateTo('history', { initialTab: 'stats' })}
                    onEdgeBack={() => navigateBack()}
                    onToast={showToast}
                  />
                )}
                {effectivePush === 'settings' && (
                  <SettingsScreen
                    onBack={() => navigateBack()}
                    onOpenProfile={() => setProfileOpen(true)}
                    onOpenBody={() => navigateTo('body')}
                    onOpenSplit={() => navigateTo('split')}
                    onOpenGallery={DevIdentityGallery ? () => setGalleryOpen(true) : null}
                    onResetAllData={handleResetAllData}
                    onToast={showToast}
                  />
                )}
              </Suspense>
            </ScreenErrorBoundary>
          </div>
        )}

        {/* Active Workout Push Layer (matches Body, Split & Settings push/pop natively) */}
        {appRevealed && effectiveCover && (
          <div
            className={`absolute inset-0 z-40 flex flex-col overflow-hidden bg-bg haki-push-shadow will-change-transform ${!isCoverOpen && coverAnim === 'closing' ? 'haki-nav-pop pointer-events-none' : 'haki-nav-push'
              }`}
          >
            <ScreenErrorBoundary
              label="Workout"
              onFallback={() => navigateTo(preWorkoutTabRef.current || 'today', { resetHistory: true })}
            >
              <Suspense fallback={<ScreenSkeleton kind="workout" />}>
                {IS_PERF_MODE ? (
                  <Profiler id="WorkoutScreen" onRender={onPerfProfilerRender}>
                    <WorkoutScreen
                      restCompleteBanner={restCompleteBanner}
                      onDismissRestBanner={() => setRestCompleteBanner(false)}
                      openFinishSignal={openFinishSignal}
                      onConsumeFinishSignal={() => setOpenFinishSignal(0)}
                      onInspectLift={(lift) => setInspectedLift(lift)}
                      onLeaveWorkout={() => {
                        feedback.tap();
                        const retTab = preWorkoutTabRef.current === 'history' ? 'history' : 'today';
                        navigateTo(retTab, { resetHistory: true });
                      }}
                      onSaved={(saved) => {
                        setHistoryParams({
                          date: saved?.dateKey || null,
                          workoutId: saved?.id || null,
                          initialTab: null,
                        });
                        navigateTo('today', { resetHistory: true });
                        if (saved) setSummaryWorkout(saved);
                      }}
                      onDiscarded={() =>
                        navigateTo('today', { resetHistory: true })
                      }
                      onToast={showToast}
                    />
                  </Profiler>
                ) : (
                  <WorkoutScreen
                    restCompleteBanner={restCompleteBanner}
                    onDismissRestBanner={() => setRestCompleteBanner(false)}
                    openFinishSignal={openFinishSignal}
                    onConsumeFinishSignal={() => setOpenFinishSignal(0)}
                    onInspectLift={(lift) => setInspectedLift(lift)}
                    onLeaveWorkout={() => {
                      feedback.tap();
                      const retTab = preWorkoutTabRef.current === 'history' ? 'history' : 'today';
                      navigateTo(retTab, { resetHistory: true });
                    }}
                    onSaved={(saved) => {
                      setHistoryParams({
                        date: saved?.dateKey || null,
                        workoutId: saved?.id || null,
                        initialTab: null,
                      });
                      navigateTo('today', { resetHistory: true });
                      if (saved) setSummaryWorkout(saved);
                    }}
                    onDiscarded={() =>
                      navigateTo('today', { resetHistory: true })
                    }
                    onToast={showToast}
                  />
                )}
              </Suspense>
            </ScreenErrorBoundary>
          </div>
        )}

        {appRevealed && mountedModals.welcome && (
          <Suspense fallback={null}>
            <WelcomeSetupModal
              key={welcomeKey}
              isOpen={showWelcome}
              onDone={() => setShowWelcome(false)}
              onGoToRestore={() => {
                setShowWelcome(false);
                navigateTo('settings', { dir: 'push' });
              }}
            />
          </Suspense>
        )}

        {/* Restrained Stacked Toast Pills (up to 3) */}
        <StackedToast toasts={toasts} onDismiss={dismissToast} />

        {/* Signature One-Shot Opening Visual Animation */}
        <LaunchSplash phase={splashPhase} animate={ready} reduceMotion={reduceMotion} />
      </div>

      <ConfirmSheet
        isOpen={leaveWorkoutConfirmOpen}
        onClose={() => setLeaveWorkoutConfirmOpen(false)}
        onConfirm={() => {
          setLeaveWorkoutConfirmOpen(false);
          navigateTo('today', { dir: 'sheet', resetHistory: true });
        }}
        title="Leave workout view?"
        message="Your live session and timers stay running safely in the background. You can resume anytime from Today or History."
        cancelLabel="Keep Training"
        confirmLabel="Minimize View"
      />

      {mountedModals.profile && (
        <Suspense fallback={null}>
          <ProfileModal
            isOpen={profileOpen}
            onClose={() => setProfileOpen(false)}
            onOpenSettings={
              screen !== 'settings'
                ? () => {
                  setProfileOpen(false);
                  navigateTo('settings', { dir: 'push' });
                }
                : null
            }
            onToast={showToast}
          />
        </Suspense>
      )}

      {mountedModals.summary && (
        <Suspense fallback={null}>
          <WorkoutSummaryModal
            isOpen={Boolean(summaryWorkout)}
            onClose={() => setSummaryWorkout(null)}
            workout={summaryWorkout}
            onToast={showToast}
            onShare={(w) => {
              setSummaryWorkout(null);
              setShareSession(w);
            }}
          />
        </Suspense>
      )}

      {mountedModals.share && (
        <Suspense fallback={null}>
          <ShareCardModal
            isOpen={Boolean(shareSession)}
            onClose={() => setShareSession(null)}
            session={shareSession}
            onToast={showToast}
          />
        </Suspense>
      )}

      {mountedModals.lift && (
        <Suspense fallback={null}>
          <LiftProgressionSheet
            lift={inspectedLift}
            workouts={profile.workouts || []}
            customExercises={profile.customExercises || []}
            unit={profile.unit || 'kg'}
            onClose={() => setInspectedLift(null)}
          />
        </Suspense>
      )}

      {PerfFrameMonitor && (
        <Suspense fallback={null}>
          <PerfFrameMonitor screen={screen} />
        </Suspense>
      )}

      {DevIdentityGallery && galleryOpen && (
        <div className="fixed inset-0 z-[70] flex justify-center bg-[var(--bg-stage)]">
          <div className="w-full max-w-md h-full overflow-hidden">
            <Suspense fallback={<ScreenSkeleton />}>
              <DevIdentityGallery
                onClose={() => {
                  setGalleryOpen(false);
                  if (typeof window !== 'undefined' && (window.location.search.includes('gallery=1') || window.location.hash === '#gallery')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }}
              />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <SkinProvider>
      {IS_PERF_MODE ? (
        <Profiler id="AppShell" onRender={onPerfProfilerRender}>
          {shellContent}
        </Profiler>
      ) : (
        shellContent
      )}
    </SkinProvider>
  );
}
