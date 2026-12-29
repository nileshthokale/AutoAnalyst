import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import type { NavTarget, ThemeMode } from './components/Header';
import { HeroBlock, HeroLines } from './components/MotionPrimitives';
import { Preloader } from './components/Preloader';
import { UploadScreen } from './components/UploadScreen';
import { disableGoogleAutoSelect, isSafeHttpsUrl } from './engine/googleAuth';
import {
  clearAllHistory,
  deleteHistoryEntry,
  getHistoryEntry,
  listHistorySummaries,
  saveAnalysisToHistory,
} from './engine/historyStore';
import type { HistoryEntrySummary } from './engine/historyStore';
import { detectLocalMode, isLocalHostname } from './engine/mode';
import {
  applyDocumentSeo,
  getSeoMetaForRoute,
  parsePublicRoute,
} from './engine/routes';
import type { PublicPageRoute } from './engine/routes';
import { SAMPLE_CATALOG } from './engine/sampleCatalog';
import type { SampleDatasetMeta } from './engine/sampleCatalog';
import type { CleaningContext } from './engine/analyzer';
import type {
  AnalysisProgress,
  AnalysisReport,
  ColumnType,
  ParsedDataset,
  UserProfile,
} from './engine/types';
import {
  FriendlyFileError,
  isMemoryError,
  LIVE_PROGRESS_ROW_THRESHOLD,
  MEMORY_SAFETY_ERROR_MESSAGE,
} from './engine/uploadLimits';
import type { HistoryViewMeta } from './components/ReportView';

// Lazy-loaded heavy routes & views (not downloaded on initial landing paint)
const ReportView = lazy(() =>
  import('./components/ReportView').then((m) => ({ default: m.ReportView }))
);
const ProcessingScreen = lazy(() =>
  import('./components/ProcessingScreen').then((m) => ({ default: m.ProcessingScreen }))
);
const HowItWorksPage = lazy(() =>
  import('./components/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage }))
);
const PrivacyPage = lazy(() =>
  import('./components/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const HistoryPage = lazy(() =>
  import('./components/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const MiniToolsPage = lazy(() =>
  import('./components/MiniToolsPage').then((m) => ({ default: m.MiniToolsPage }))
);
const GuidesPage = lazy(() =>
  import('./components/GuidesPage').then((m) => ({ default: m.GuidesPage }))
);
const LoginPage = lazy(() =>
  import('./components/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const NotFoundPage = lazy(() =>
  import('./components/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const SharedReportPage = lazy(() =>
  import('./components/SharedReportPage').then((m) => ({ default: m.SharedReportPage }))
);
const SignInScreen = lazy(() =>
  import('./components/SignInScreen').then((m) => ({ default: m.SignInScreen }))
);

// Idempotent chunk prefetchers triggered on hover / touch / focus
const prefetchedSet = new Set<string>();
function prefetchOnce(key: string, loader: () => Promise<unknown>) {
  if (prefetchedSet.has(key)) return;
  prefetchedSet.add(key);
  void loader().catch(() => {
    prefetchedSet.delete(key);
  });
}

function prefetchDashboardChunks() {
  prefetchOnce('report', () => import('./components/ReportView'));
  prefetchOnce('analyzer', () => import('./engine/analyzer'));
  prefetchOnce('samples', () => import('./engine/samples'));
}

function prefetchHistoryChunk() {
  prefetchOnce('history', () => import('./components/HistoryPage'));
}

function prefetchLoginChunk() {
  prefetchOnce('login', () => import('./components/LoginPage'));
}

type AppStep =
  | 'signin'
  | 'upload'
  | 'processing'
  | 'dashboard'
  | 'history'
  | 'how-it-works'
  | 'privacy';

const THEME_STORAGE_KEY = 'autoanalyst-theme';
const LIVE_USER_STORAGE_KEY = 'autoanalyst-live-user';
const LOGIN_RETURN_STORAGE_KEY = 'autoanalyst-login-return';
const PROCESSING_STAGE_COUNT = 6;

type LoginReturnTarget =
  | { kind: 'public-path'; pathname: string }
  | { kind: 'app-step'; step: AppStep; activeNav: NavTarget; scrollId?: string };

function saveLoginReturnTarget(target: LoginReturnTarget | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!target) {
      window.sessionStorage.removeItem(LOGIN_RETURN_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(LOGIN_RETURN_STORAGE_KEY, JSON.stringify(target));
    }
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

function loadLoginReturnTarget(): LoginReturnTarget | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LOGIN_RETURN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LoginReturnTarget>;
    if (parsed.kind === 'public-path' && typeof parsed.pathname === 'string' && parsed.pathname.startsWith('/')) {
      return { kind: 'public-path', pathname: parsed.pathname };
    }
    if (parsed.kind === 'app-step' && typeof parsed.step === 'string' && typeof parsed.activeNav === 'string') {
      return {
        kind: 'app-step',
        step: parsed.step as AppStep,
        activeNav: parsed.activeNav as NavTarget,
        scrollId: typeof parsed.scrollId === 'string' ? parsed.scrollId : undefined,
      };
    }
  } catch {
    // Ignore malformed storage values
  }
  return null;
}

const VALID_ROLES = new Set<UserProfile['role']>(['Student', 'Data Analyst', 'Business']);

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const SIGNED_TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{16,}$/;

function hasSignedTokenFormat(value: unknown): value is string {
  return typeof value === 'string' && SIGNED_TOKEN_PATTERN.test(value.trim());
}

function loadSavedLiveUser(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LIVE_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (
      parsed &&
      parsed.mode === 'live' &&
      typeof parsed.name === 'string' &&
      parsed.name.trim().length > 0 &&
      typeof parsed.email === 'string' &&
      parsed.email.trim().length > 0 &&
      parsed.role &&
      VALID_ROLES.has(parsed.role) &&
      hasSignedTokenFormat(parsed.sessionToken)
    ) {
      return {
        mode: 'live',
        name: parsed.name.trim(),
        email: parsed.email.trim().toLowerCase(),
        role: parsed.role,
        photo: isSafeHttpsUrl(parsed.photo) ? parsed.photo.trim() : undefined,
        authProvider:
          parsed.authProvider === 'google' || parsed.authProvider === 'email'
            ? parsed.authProvider
            : 'email',
        sessionToken: parsed.sessionToken.trim(),
      };
    }
    window.localStorage.removeItem(LIVE_USER_STORAGE_KEY);
  } catch {
    try {
      window.localStorage.removeItem(LIVE_USER_STORAGE_KEY);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }
  return null;
}

function saveLiveUser(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIVE_USER_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function clearSavedLiveUser(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LIVE_USER_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

function getGatedFeatureName(target: NavTarget, explicitLabel?: string): string {
  if (explicitLabel) {
    if (explicitLabel.toLowerCase() === 'upload file') return 'Upload';
    return explicitLabel;
  }
  if (target === 'dashboard') return 'Dashboard';
  if (target === 'analyse') return 'Analyse';
  if (target === 'samples') return 'Sample Data';
  return 'this feature';
}

function LazyRouteFallback() {
  return (
    <main className="band-primary min-h-[70svh] flex items-center justify-center px-6 pt-28 pb-20">
      <p className="meta-key">Loading workspace…</p>
    </main>
  );
}

export default function App() {
  // Mode decided by hostname: local/private-LAN addresses => Local mode; any public hostname => Live mode (sign-in mandatory)
  const [isLocalMode] = useState<boolean>(() => detectLocalMode());

  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [user, setUser] = useState<UserProfile | null>(() =>
    detectLocalMode()
      ? {
          mode: 'local',
          name: '',
          email: '',
          role: 'Data Analyst',
        }
      : loadSavedLiveUser()
  );
  // On the live site, never trust localStorage until GET /api/session verifies the signed token server-side
  const [sessionVerified, setSessionVerified] = useState<boolean>(() => detectLocalMode());
  const [publicRoute, setPublicRoute] = useState<PublicPageRoute>(() => {
    if (typeof window === 'undefined') return { kind: 'app' };
    const parsed = parsePublicRoute(window.location.pathname);
    // Local mode has no login page at all — redirect /login straight into the tool
    if (detectLocalMode() && parsed.kind === 'login') {
      return { kind: 'app' };
    }
    return parsed;
  });
  const [step, setStep] = useState<AppStep>(() => (detectLocalMode() ? 'upload' : 'signin'));
  const [activeNav, setActiveNav] = useState<NavTarget>(() => {
    if (typeof window === 'undefined') return 'home';
    const initial = parsePublicRoute(window.location.pathname);
    if (initial.kind === 'tool') return 'tools';
    if (initial.kind === 'guides-index' || initial.kind === 'guide') return 'guides';
    return 'home';
  });
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [gatedToast, setGatedToast] = useState<string | null>(null);
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const initial = parsePublicRoute(window.location.pathname);
    if (detectLocalMode() && initial.kind === 'login') {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    if (initial.kind !== 'app') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [cleaningContext, setCleaningContext] = useState<CleaningContext | null>(null);
  const [overrides, setOverrides] = useState<Record<string, ColumnType | 'SKIP'>>({});
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [activeHistoryMeta, setActiveHistoryMeta] = useState<HistoryViewMeta | null>(null);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntrySummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(true);
  const [processingFileName, setProcessingFileName] = useState('');
  const [processingStage, setProcessingStage] = useState(0);
  const [processingProgress, setProcessingProgress] = useState<AnalysisProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const processingTimerRef = useRef<number | null>(null);
  const gatedToastTimerRef = useRef<number | null>(null);
  const pendingScrollIdRef = useRef<string | null>(null);
  const loginReturnRef = useRef<LoginReturnTarget | null>(loadLoginReturnTarget());
  const analyzerModuleRef = useRef<typeof import('./engine/analyzer') | null>(null);
  const historyReportCacheRef = useRef<
    Map<string, { report: AnalysisReport; meta: HistoryViewMeta }>
  >(new Map());

  const refreshHistory = useCallback(async () => {
    const items = await listHistorySummaries();
    setHistoryEntries(items);
    setHistoryLoading(false);
  }, []);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  const loadAnalyzerModule = useCallback(async () => {
    if (!analyzerModuleRef.current) {
      analyzerModuleRef.current = await import('./engine/analyzer');
    }
    return analyzerModuleRef.current;
  }, []);

  const handlePreloaderComplete = useCallback(() => {
    setShowPreloader(false);
  }, []);

  const clearProcessingTimer = () => {
    if (processingTimerRef.current !== null) {
      window.clearInterval(processingTimerRef.current);
      processingTimerRef.current = null;
    }
  };

  const clearGatedToast = useCallback(() => {
    if (gatedToastTimerRef.current !== null) {
      window.clearTimeout(gatedToastTimerRef.current);
      gatedToastTimerRef.current = null;
    }
    setGatedToast(null);
  }, []);

  useEffect(() => {
    return () => {
      clearProcessingTimer();
      if (gatedToastTimerRef.current !== null) {
        window.clearTimeout(gatedToastTimerRef.current);
      }
    };
  }, []);

  // Sync dark class onto <html> and remember user preference
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Sync per-page <title>, meta description, canonical, and Open Graph tags with active route
  useEffect(() => {
    applyDocumentSeo(getSeoMetaForRoute(publicRoute));
  }, [publicRoute]);

  const syncHistoryPath = useCallback((path: string, replace = false) => {
    if (typeof window === 'undefined') return;
    const preserveSearch =
      isLocalHostname() && window.location.search.includes('mode=live') ? '?mode=live' : '';
    const nextUrl = `${path}${preserveSearch}`;
    if (window.location.pathname !== path || window.location.search !== preserveSearch) {
      if (replace) {
        window.history.replaceState({}, '', nextUrl);
      } else {
        window.history.pushState({}, '', nextUrl);
      }
    }
  }, []);

  // Verify any stored live session token against the server on mount; reject fake/tampered/expired localStorage entries
  useEffect(() => {
    if (isLocalMode) return;
    const token = user?.mode === 'live' ? user.sessionToken : undefined;
    if (!token || sessionVerified) return;

    let cancelled = false;
    void fetch('/api/session', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        if (cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          user?: { name?: string; email?: string; role?: string; provider?: string };
        };
        if (res.ok && data.ok && data.user?.email) {
          const verifiedRole: UserProfile['role'] = VALID_ROLES.has(
            data.user.role as UserProfile['role']
          )
            ? (data.user.role as UserProfile['role'])
            : 'Data Analyst';
          const verifiedProfile: UserProfile = {
            mode: 'live',
            name: (data.user.name ?? '').trim() || data.user.email.split('@')[0],
            email: data.user.email.trim().toLowerCase(),
            role: verifiedRole,
            photo: user?.photo,
            authProvider: data.user.provider === 'google' ? 'google' : 'email',
            sessionToken: token,
          };
          saveLiveUser(verifiedProfile);
          setUser(verifiedProfile);
          setSessionVerified(true);
          setStep((prev) => (prev === 'signin' ? 'upload' : prev));
        } else {
          clearSavedLiveUser();
          setUser(null);
          setSessionVerified(false);
          setStep((prev) => (prev === 'upload' ? 'signin' : prev));
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearSavedLiveUser();
        setUser(null);
        setSessionVerified(false);
        setStep((prev) => (prev === 'upload' ? 'signin' : prev));
      });

    return () => {
      cancelled = true;
    };
  }, [isLocalMode, user?.mode, user?.sessionToken, user?.photo, sessionVerified]);

  // Re-verify immediately if localStorage is manually edited or cleared across tabs/DevTools
  useEffect(() => {
    if (isLocalMode || typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== LIVE_USER_STORAGE_KEY) return;
      const nextStored = loadSavedLiveUser();
      setSessionVerified(false);
      setUser(nextStored);
      if (!nextStored) {
        setStep((prev) => (prev === 'upload' ? 'signin' : prev));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [isLocalMode]);

  // Local mode never exposes /login — redirect straight into the tool immediately.
  // Also redirect already server-verified Live users away from /login into the workspace.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentParsed = parsePublicRoute(window.location.pathname);
    if (isLocalMode && (currentParsed.kind === 'login' || publicRoute.kind === 'login')) {
      window.history.replaceState({}, '', '/');
      if (publicRoute.kind === 'login') {
        setPublicRoute({ kind: 'app' });
      }
      setStep('upload');
      setActiveNav('home');
      return;
    }
    if (!isLocalMode && sessionVerified && user?.mode === 'live' && publicRoute.kind === 'login') {
      syncHistoryPath('/', true);
      setPublicRoute({ kind: 'app' });
      setStep(report ? 'dashboard' : 'upload');
      setActiveNav(report ? 'dashboard' : 'home');
    }
  }, [isLocalMode, sessionVerified, user, publicRoute.kind, report, syncHistoryPath]);

  // Keep browser Back / Forward history in sync for /login, /tools/*, /guides/*, and /
  useEffect(() => {
    const handlePopState = () => {
      const next = parsePublicRoute(window.location.pathname);
      if (isLocalMode && next.kind === 'login') {
        window.history.replaceState({}, '', '/');
        setPublicRoute({ kind: 'app' });
        setStep('upload');
        setActiveNav('home');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      if (!isLocalMode && sessionVerified && user?.mode === 'live' && next.kind === 'login') {
        syncHistoryPath('/', true);
        setPublicRoute({ kind: 'app' });
        setStep('upload');
        setActiveNav('home');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      setPublicRoute(next);
      if (next.kind === 'tool') {
        setActiveNav('tools');
      } else if (next.kind === 'guides-index' || next.kind === 'guide') {
        setActiveNav('guides');
      } else if (next.kind !== 'login' && next.kind !== 'not-found' && next.kind !== 'share') {
        setActiveNav('home');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isLocalMode, user, syncHistoryPath]);

  const navigateToPath = useCallback(
    (path: string) => {
      clearProcessingTimer();
      clearGatedToast();
      pendingScrollIdRef.current = null;
      setLoginNotice(null);
      const nextRoute = parsePublicRoute(path);
      if (isLocalMode && nextRoute.kind === 'login') {
        window.history.replaceState({}, '', '/');
        setPublicRoute({ kind: 'app' });
        setStep('upload');
        setActiveNav('home');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      syncHistoryPath(path);
      setPublicRoute(nextRoute);
      if (nextRoute.kind === 'tool') {
        setActiveNav('tools');
      } else if (nextRoute.kind === 'guides-index' || nextRoute.kind === 'guide') {
        setActiveNav('guides');
      } else if (
        nextRoute.kind !== 'login' &&
        nextRoute.kind !== 'not-found' &&
        nextRoute.kind !== 'share'
      ) {
        setActiveNav('home');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearGatedToast, isLocalMode, syncHistoryPath]
  );

  const verifiedUser = isLocalMode || sessionVerified ? user : null;
  const isLiveGuest = !isLocalMode && (!verifiedUser || verifiedUser.mode === 'local');
  const isGuestSampleActive =
    isLiveGuest &&
    (cleaningContext?.fileFormat === 'Sample' ||
      report?.fileFormat === 'Sample' ||
      activeHistoryMeta !== null);

  // Force-redirect guard: on any non-localhost hostname, never permit local-mode state or unauthenticated own-file workspace access
  // (Guest exploration of the 3 built-in Sample datasets and device History are permitted; uploading own files & exports remain strictly gated.)
  useEffect(() => {
    if (!isLocalHostname()) {
      if (user?.mode === 'local') {
        setUser(null);
        setSessionVerified(false);
      }
      const allowedGuestStep =
        (step === 'processing' || step === 'dashboard') &&
        (cleaningContext?.fileFormat === 'Sample' ||
          report?.fileFormat === 'Sample' ||
          activeHistoryMeta !== null);
      if (
        (!verifiedUser || verifiedUser.mode === 'local') &&
        step !== 'signin' &&
        step !== 'history' &&
        step !== 'how-it-works' &&
        step !== 'privacy' &&
        !allowedGuestStep
      ) {
        setStep('signin');
        setActiveNav('home');
      }
    }
  }, [user, verifiedUser, step, cleaningContext, report, activeHistoryMeta]);

  // Pure CSS-level theme toggle: synchronous <html> class flip (<16ms), zero mid-transition grey flash, zero chart remounting
  const themeInstantTimerRef = useRef<number | null>(null);
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      const root = document.documentElement;
      if (themeInstantTimerRef.current !== null) {
        window.cancelAnimationFrame(themeInstantTimerRef.current);
      }
      root.classList.add('theme-instant');
      root.classList.toggle('dark', next === 'dark');
      themeInstantTimerRef.current = window.requestAnimationFrame(() => {
        themeInstantTimerRef.current = window.requestAnimationFrame(() => {
          root.classList.remove('theme-instant');
          themeInstantTimerRef.current = null;
        });
      });
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }, []);

  const handlePrefetchTarget = useCallback((target: NavTarget | 'login') => {
    if (target === 'dashboard' || target === 'analyse' || target === 'samples') {
      prefetchDashboardChunks();
    } else if (target === 'history') {
      prefetchHistoryChunk();
    } else if (target === 'login') {
      prefetchLoginChunk();
    } else if (target === 'how-it-works') {
      prefetchOnce('how-it-works', () => import('./components/HowItWorksPage'));
    } else if (target === 'privacy') {
      prefetchOnce('privacy', () => import('./components/PrivacyPage'));
    } else if (target === 'guides') {
      prefetchOnce('guides', () => import('./components/GuidesPage'));
    } else if (target === 'tools') {
      prefetchOnce('tools', () => import('./components/MiniToolsPage'));
    }
  }, []);

  const scrollToElement = (id: string, deferForStepChange = false) => {
    if (deferForStepChange) {
      pendingScrollIdRef.current = id;
      return;
    }
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const openLoginPage = (options?: {
    featureName?: string;
    returnTarget?: LoginReturnTarget;
  }) => {
    clearProcessingTimer();
    clearGatedToast();
    pendingScrollIdRef.current = null;

    if (isLocalMode) {
      window.history.replaceState({}, '', '/');
      setPublicRoute({ kind: 'app' });
      setStep('upload');
      setActiveNav('home');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    let resolvedReturn: LoginReturnTarget | null = options?.returnTarget ?? null;
    if (!resolvedReturn) {
      if (
        publicRoute.kind === 'tool' ||
        publicRoute.kind === 'guides-index' ||
        publicRoute.kind === 'guide'
      ) {
        resolvedReturn = {
          kind: 'public-path',
          pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
        };
      } else if (
        publicRoute.kind === 'app' &&
        (step === 'dashboard' ||
          step === 'history' ||
          step === 'how-it-works' ||
          step === 'privacy')
      ) {
        resolvedReturn = {
          kind: 'app-step',
          step,
          activeNav,
        };
      } else {
        resolvedReturn = {
          kind: 'app-step',
          step: 'upload',
          activeNav: 'home',
        };
      }
    }

    loginReturnRef.current = resolvedReturn;
    saveLoginReturnTarget(resolvedReturn);

    setLoginNotice(
      options?.featureName
        ? `Please sign in to use ${options.featureName} — it is free and takes 10 seconds.`
        : null
    );
    syncHistoryPath('/login');
    setPublicRoute({ kind: 'login' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginComplete = (profile: UserProfile) => {
    if (!isLocalMode && !hasSignedTokenFormat(profile.sessionToken)) {
      return;
    }
    saveLiveUser(profile);
    clearGatedToast();
    setUser(profile);
    setSessionVerified(true);
    setLoginNotice(null);
    setUploadError(null);

    const target = loginReturnRef.current ?? loadLoginReturnTarget();
    loginReturnRef.current = null;
    saveLoginReturnTarget(null);

    if (target?.kind === 'public-path') {
      const destRoute = parsePublicRoute(target.pathname);
      if (
        destRoute.kind !== 'login' &&
        destRoute.kind !== 'not-found'
      ) {
        syncHistoryPath(target.pathname, true);
        setPublicRoute(destRoute);
        setStep('upload');
        if (destRoute.kind === 'tool') {
          setActiveNav('tools');
        } else if (destRoute.kind === 'guides-index' || destRoute.kind === 'guide') {
          setActiveNav('guides');
        } else {
          setActiveNav('home');
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
    }

    syncHistoryPath('/', true);
    setPublicRoute({ kind: 'app' });

    if (target?.kind === 'app-step') {
      const destStep = target.step === 'signin' ? 'upload' : target.step;
      setStep(destStep);
      setActiveNav(target.activeNav);
      if (target.scrollId) {
        pendingScrollIdRef.current = target.scrollId;
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      return;
    }

    if (report?.fileFormat === 'Sample' || activeHistoryMeta !== null) {
      setStep('dashboard');
      setActiveNav('dashboard');
    } else {
      setStep('upload');
      setActiveNav('home');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSignOut = () => {
    clearProcessingTimer();
    clearGatedToast();
    clearSavedLiveUser();
    disableGoogleAutoSelect();
    pendingScrollIdRef.current = null;
    loginReturnRef.current = null;
    saveLoginReturnTarget(null);
    setSessionVerified(false);
    setUser(null);
    setCleaningContext(null);
    setOverrides({});
    setReport(null);
    setActiveHistoryMeta(null);
    setUploadError(null);
    setLoginNotice(null);
    syncHistoryPath('/');
    setPublicRoute({ kind: 'app' });
    setStep('signin');
    setActiveNav('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (target: NavTarget, featureLabel?: string) => {
    clearProcessingTimer();

    if (target === 'guides') {
      navigateToPath('/guides');
      return;
    }
    if (target === 'tools') {
      navigateToPath('/tools/histogram-maker');
      return;
    }

    const leavingPublicRoute = publicRoute.kind !== 'app';

    // Dedicated full History, How It Works, and Privacy pages — accessible in both Local and Live modes (even before sign-in)
    if (target === 'history' || target === 'how-it-works' || target === 'privacy') {
      if (leavingPublicRoute) {
        syncHistoryPath('/');
        setPublicRoute({ kind: 'app' });
      }
      clearGatedToast();
      pendingScrollIdRef.current = null;
      setLoginNotice(null);
      setActiveNav(target);
      setStep(target);
      if (target === 'history') {
        void refreshHistory();
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    // Live mode before sign-in: Home, Contact, Sample Data, History, and an active guest sample / history Dashboard are open;
    // own-file Upload / Analyse / empty Dashboard navigate directly to /login with a clear feature note.
    if (isLiveGuest) {
      if (target === 'dashboard' && (report?.fileFormat === 'Sample' || activeHistoryMeta !== null)) {
        if (leavingPublicRoute) {
          syncHistoryPath('/');
          setPublicRoute({ kind: 'app' });
        }
        clearGatedToast();
        pendingScrollIdRef.current = null;
        setLoginNotice(null);
        setStep('dashboard');
        setActiveNav('dashboard');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      if (target === 'home' || target === 'contact' || target === 'samples') {
        if (leavingPublicRoute) {
          syncHistoryPath('/');
          setPublicRoute({ kind: 'app' });
        }
        const changingStep = leavingPublicRoute || step !== 'signin';
        setStep('signin');
        setActiveNav(target === 'samples' ? 'samples' : 'home');
        clearGatedToast();
        setLoginNotice(null);
        if (target === 'contact') {
          scrollToElement('section-contact', changingStep);
        } else if (target === 'samples') {
          scrollToElement('section-samples', changingStep);
        } else {
          pendingScrollIdRef.current = null;
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        return;
      }

      const gatedName = getGatedFeatureName(target, featureLabel);
      openLoginPage({
        featureName: gatedName,
        returnTarget:
          target === 'dashboard'
            ? { kind: 'app-step', step: 'dashboard', activeNav: 'dashboard' }
            : {
                kind: 'app-step',
                step: 'upload',
                activeNav: 'analyse',
                scrollId: 'section-upload',
              },
      });
      return;
    }

    if (leavingPublicRoute) {
      syncHistoryPath('/');
      setPublicRoute({ kind: 'app' });
    }

    clearGatedToast();
    setLoginNotice(null);
    setActiveNav(target === 'contact' ? 'home' : target);

    if (target === 'dashboard') {
      pendingScrollIdRef.current = null;
      setStep('dashboard');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    const changingStep = leavingPublicRoute || step !== 'upload';
    setStep('upload');
    if (target === 'home') {
      pendingScrollIdRef.current = null;
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (target === 'analyse') {
      scrollToElement('section-upload', changingStep);
    } else if (target === 'samples') {
      scrollToElement('section-samples', changingStep);
    } else if (target === 'contact') {
      scrollToElement('section-contact', changingStep);
    }
  };

  const finishAnalysisTransition = async (
    computedReport: AnalysisReport,
    context: CleaningContext,
    reportChunkPromise: Promise<unknown>,
    _skipDwellAnimation: boolean
  ) => {
    setCleaningContext(context);

    // Automatically persist completed analysis to device-only IndexedDB history (signed-in, guest-sample, and local modes)
    void saveAnalysisToHistory(computedReport).then(() => {
      void refreshHistory();
    });

    // Open the finished dashboard immediately once the ReportView chunk is ready (no artificial dwell wait)
    setProcessingStage(PROCESSING_STAGE_COUNT - 1);
    await reportChunkPromise;
    setProcessingProgress(null);
    setReport(computedReport);
    setStep('dashboard');
    setActiveNav('dashboard');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const runAnalysisPipeline = async (parsed: ParsedDataset) => {
    // On live site before sign-in, ONLY the 3 built-in Sample datasets may run; own files & pasted tables stay gated
    if (isLiveGuest && parsed.fileFormat !== 'Sample') {
      openLoginPage({
        featureName: 'Upload',
        returnTarget: {
          kind: 'app-step',
          step: 'upload',
          activeNav: 'analyse',
          scrollId: 'section-upload',
        },
      });
      return;
    }
    clearProcessingTimer();
    pendingScrollIdRef.current = null;
    setUploadError(null);
    setActiveHistoryMeta(null);
    setCleaningContext(null);
    setOverrides({});
    setProcessingFileName(parsed.fileName);
    setProcessingStage(0);
    setProcessingProgress(null);
    setStep('processing');
    window.scrollTo({ top: 0, behavior: 'auto' });

    // Preload ReportView chunk in parallel while the analysis engine computes
    const reportChunkPromise = import('./components/ReportView');

    const isLarge = parsed.rows.length >= LIVE_PROGRESS_ROW_THRESHOLD;

    let computedReport: AnalysisReport;
    let context: CleaningContext;
    try {
      const mod = await loadAnalyzerModule();
      const result = await mod.analyzeDatasetAsync(parsed, {}, {
        onProgress: (progress) => {
          if (isLarge) {
            setProcessingStage(progress.stageIndex);
            setProcessingProgress(progress);
          }
        },
      });
      computedReport = result.report;
      context = result.context;
    } catch (err) {
      let msg: string;
      if (err instanceof FriendlyFileError) {
        msg = err.message;
      } else if (isMemoryError(err)) {
        msg = MEMORY_SAFETY_ERROR_MESSAGE;
      } else {
        msg =
          'We ran into an unexpected problem while analysing this file. It may be corrupted or use an unsupported layout.';
      }
      setProcessingProgress(null);
      setUploadError(msg);
      setStep('upload');
      setActiveNav('analyse');
      return;
    }

    await finishAnalysisTransition(computedReport, context, reportChunkPromise, isLarge);
  };

  const handleOpenHistoryEntry = async (id: string) => {
    // Serve instantly from memory cache if already loaded
    const cached = historyReportCacheRef.current.get(id);
    if (cached) {
      if (publicRoute.kind !== 'app') {
        syncHistoryPath('/');
        setPublicRoute({ kind: 'app' });
      }
      clearProcessingTimer();
      clearGatedToast();
      pendingScrollIdRef.current = null;
      setUploadError(null);
      setCleaningContext(null);
      setOverrides({});
      setReport(cached.report);
      setActiveHistoryMeta(cached.meta);
      setStep('dashboard');
      setActiveNav('dashboard');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    const entry = await getHistoryEntry(id);
    if (!entry) {
      void refreshHistory();
      return;
    }
    const meta: HistoryViewMeta = {
      id: entry.id,
      savedAt: entry.savedAt,
      summaryOnly: entry.summaryOnly,
    };
    historyReportCacheRef.current.set(id, { report: entry.report, meta });
    if (publicRoute.kind !== 'app') {
      syncHistoryPath('/');
      setPublicRoute({ kind: 'app' });
    }
    clearProcessingTimer();
    clearGatedToast();
    pendingScrollIdRef.current = null;
    setUploadError(null);
    setCleaningContext(null);
    setOverrides({});
    setReport(entry.report);
    setActiveHistoryMeta(meta);
    setStep('dashboard');
    setActiveNav('dashboard');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleDeleteHistoryEntry = async (id: string) => {
    historyReportCacheRef.current.delete(id);
    await deleteHistoryEntry(id);
    setHistoryEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAllHistory = async () => {
    historyReportCacheRef.current.clear();
    await clearAllHistory();
    setHistoryEntries([]);
  };

  const handleFileSelected = async (file: File) => {
    if (isLiveGuest) {
      openLoginPage({
        featureName: 'Upload',
        returnTarget: {
          kind: 'app-step',
          step: 'upload',
          activeNav: 'analyse',
          scrollId: 'section-upload',
        },
      });
      return;
    }

    clearProcessingTimer();
    pendingScrollIdRef.current = null;
    setUploadError(null);
    setActiveHistoryMeta(null);
    setCleaningContext(null);
    setOverrides({});
    setProcessingFileName(file.name);
    setProcessingStage(0);
    setProcessingProgress({
      stageIndex: 0,
      phase: 'Reading file in chunks',
      processedRows: 0,
      percent: 4,
    });
    setStep('processing');
    window.scrollTo({ top: 0, behavior: 'auto' });

    const reportChunkPromise = import('./components/ReportView');
    let sawLargeRowCount = false;

    try {
      const mod = await loadAnalyzerModule();
      const { report: computedReport, context } = await mod.analyzeUploadedFile(file, {
        onProgress: (progress) => {
          if (
            progress.processedRows >= LIVE_PROGRESS_ROW_THRESHOLD ||
            (progress.totalRows !== undefined && progress.totalRows >= LIVE_PROGRESS_ROW_THRESHOLD)
          ) {
            sawLargeRowCount = true;
          }
          setProcessingStage(progress.stageIndex);
          setProcessingProgress(progress);
        },
      });
      await finishAnalysisTransition(
        computedReport,
        context,
        reportChunkPromise,
        sawLargeRowCount || computedReport.rowCountRaw >= LIVE_PROGRESS_ROW_THRESHOLD
      );
    } catch (err) {
      let message: string;
      if (err instanceof FriendlyFileError) {
        message = err.message;
      } else if (isMemoryError(err)) {
        message = MEMORY_SAFETY_ERROR_MESSAGE;
      } else {
        message =
          'We could not open this file — it may be corrupted, password-protected, or not a valid CSV, Excel (.xlsx), JSON, or XML file.';
      }
      setProcessingProgress(null);
      setUploadError(message);
      setStep('upload');
      setActiveNav('analyse');
    }
  };

  const handlePasteData = async (text: string) => {
    if (isLiveGuest) {
      openLoginPage({
        featureName: 'Upload',
        returnTarget: {
          kind: 'app-step',
          step: 'upload',
          activeNav: 'analyse',
          scrollId: 'section-upload',
        },
      });
      return;
    }
    setUploadError(null);
    try {
      const { parsePastedTableText } = await import('./engine/parsers');
      const parsed = parsePastedTableText(text);
      await runAnalysisPipeline(parsed);
    } catch (err) {
      if (err instanceof FriendlyFileError) {
        setUploadError(err.message);
      } else if (isMemoryError(err)) {
        setUploadError(MEMORY_SAFETY_ERROR_MESSAGE);
      } else {
        setUploadError(
          'We could not read the pasted text. Copy a table with headers and at least two rows of data from Excel, Google Sheets, or CSV text.'
        );
      }
    }
  };

  const handleSampleSelected = async (sample: SampleDatasetMeta) => {
    if (publicRoute.kind !== 'app') {
      syncHistoryPath('/');
      setPublicRoute({ kind: 'app' });
    }
    setUploadError(null);
    const { buildSampleById } = await import('./engine/samples');
    const parsed = buildSampleById(sample.id);
    await runAnalysisPipeline(parsed);
  };

  const cleaningContextRef = useRef(cleaningContext);
  cleaningContextRef.current = cleaningContext;
  const reportRef = useRef(report);
  reportRef.current = report;
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;
  const handleNavigateRef = useRef(handleNavigate);
  handleNavigateRef.current = handleNavigate;
  const openLoginPageRef = useRef(openLoginPage);
  openLoginPageRef.current = openLoginPage;
  const isLiveGuestRef = useRef(isLiveGuest);
  isLiveGuestRef.current = isLiveGuest;

  const handleOverrideColumn = useCallback(
    async (colName: string, newType: ColumnType | 'SKIP') => {
      const ctx = cleaningContextRef.current;
      const curReport = reportRef.current;
      if (!ctx || !curReport) return;
      const nextOverrides = { ...overridesRef.current, [colName]: newType };
      setOverrides(nextOverrides);
      const mod = await loadAnalyzerModule();
      const updatedReport = mod.rebuildReportWithOverrides(
        curReport.cleanedRows,
        ctx,
        nextOverrides
      );
      setReport(updatedReport);
      void saveAnalysisToHistory(updatedReport).then(() => {
        void refreshHistory();
      });
    },
    [loadAnalyzerModule, refreshHistory]
  );

  const handleResetOverrides = useCallback(async () => {
    const ctx = cleaningContextRef.current;
    const curReport = reportRef.current;
    if (!ctx || !curReport) return;
    setOverrides({});
    const mod = await loadAnalyzerModule();
    const updatedReport = mod.rebuildReportWithOverrides(curReport.cleanedRows, ctx, {});
    setReport(updatedReport);
    void saveAnalysisToHistory(updatedReport).then(() => {
      void refreshHistory();
    });
  }, [loadAnalyzerModule, refreshHistory]);

  const handleGuestSignIn = useCallback(() => {
    openLoginPageRef.current({
      returnTarget: {
        kind: 'app-step',
        step: 'dashboard',
        activeNav: 'dashboard',
      },
    });
  }, []);

  const handleGuestExportAttempt = useCallback(() => {
    openLoginPageRef.current({
      featureName: 'downloads and exports',
      returnTarget: {
        kind: 'app-step',
        step: 'dashboard',
        activeNav: 'dashboard',
      },
    });
  }, []);

  const handleOpenHistoryFromReport = useCallback(() => {
    handleNavigateRef.current('history');
  }, []);

  const handleAnalyseNewFileFromReport = useCallback(() => {
    if (isLiveGuestRef.current) {
      openLoginPageRef.current({
        featureName: 'Upload',
        returnTarget: {
          kind: 'app-step',
          step: 'upload',
          activeNav: 'analyse',
          scrollId: 'section-upload',
        },
      });
      return;
    }
    setUploadError(null);
    setStep('upload');
    setActiveNav('analyse');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const effectiveStep: AppStep =
    isLiveGuest &&
    step !== 'history' &&
    step !== 'how-it-works' &&
    step !== 'privacy' &&
    !((step === 'processing' || step === 'dashboard') && isGuestSampleActive)
      ? 'signin'
      : step;

  const screenKey =
    publicRoute.kind === 'not-found'
      ? `not-found-${publicRoute.pathname}`
      : publicRoute.kind === 'share'
        ? 'share'
        : publicRoute.kind === 'login'
          ? 'login'
          : publicRoute.kind === 'tool'
            ? `tool-${publicRoute.toolId}`
            : publicRoute.kind === 'guides-index'
              ? 'guides-index'
              : publicRoute.kind === 'tools-index'
                ? 'tools-index'
                : publicRoute.kind === 'privacy'
                  ? 'privacy'
              : publicRoute.kind === 'guide'
                ? `guide-${publicRoute.slug}`
                : effectiveStep === 'dashboard'
                  ? report
                    ? `dashboard-${report.id}`
                    : 'dashboard-empty'
                  : effectiveStep;

  const hasMountedRef = useRef(false);
  useEffect(() => {
    hasMountedRef.current = true;
    const id = pendingScrollIdRef.current;
    if (!id) return;
    pendingScrollIdRef.current = null;
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }, [screenKey]);

  const isFirstHomePreloader =
    publicRoute.kind === 'app' &&
    showPreloader &&
    (effectiveStep === 'upload' || effectiveStep === 'signin');

  const isDashboardActive = publicRoute.kind === 'app' && effectiveStep === 'dashboard';

  return (
    <div className="min-h-screen flex flex-col band-primary">
      {isFirstHomePreloader && <Preloader onComplete={handlePreloaderComplete} />}

      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        activeNav={
          publicRoute.kind === 'not-found' ||
          publicRoute.kind === 'login' ||
          publicRoute.kind === 'share'
            ? null
            : activeNav
        }
        onNavigate={handleNavigate}
        onPrefetchTarget={handlePrefetchTarget}
        onOpenLogin={() => openLoginPage()}
        onSignOut={handleSignOut}
        isLocalMode={isLocalMode}
        user={verifiedUser}
        hasActiveReport={report !== null}
      />

      {/* Gated-action notice banner near the top — appears on signed-out clicks to gated features and auto-dismisses */}
      {gatedToast && (
        <div
          key="gated-toast"
          role="status"
          aria-live="polite"
          className="no-print fixed top-[4.5rem] sm:top-[5rem] xl:top-[5.25rem] left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-[540px] px-1 animate-toast-in"
        >
          <div className="nav-pill-glass rounded-[16px] sm:rounded-full px-4 sm:px-5 py-3 shadow-lg border border-[var(--pill-border)] flex items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-medium text-[var(--pill-fg)] leading-snug">
              {gatedToast}
            </p>
            <button
              type="button"
              onClick={clearGatedToast}
              aria-label="Dismiss notice"
              className="shrink-0 w-7 h-7 rounded-full inline-flex items-center justify-center text-xs text-[var(--pill-muted)] hover:text-[var(--pill-fg)] hover:bg-[var(--pill-active-bg)] transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <div className="flex-1">
        {/* Persistent cached ReportView: stays mounted while visiting History/Home so returning to Dashboard is instant with zero re-computation or remounting */}
        {report && (
          <div
            hidden={!isDashboardActive}
            aria-hidden={!isDashboardActive || undefined}
          >
            <Suspense fallback={<LazyRouteFallback />}>
              <ReportView
                report={report}
                overrides={overrides}
                onOverrideColumn={handleOverrideColumn}
                onResetOverrides={handleResetOverrides}
                isGuestMode={isLiveGuest}
                onGuestSignIn={handleGuestSignIn}
                onGuestGateSignIn={handleGuestSignIn}
                onGuestExportAttempt={handleGuestExportAttempt}
                historyMeta={activeHistoryMeta}
                onOpenHistory={handleOpenHistoryFromReport}
                onAnalyseNewFile={handleAnalyseNewFileFromReport}
                isActive={isDashboardActive}
              />
            </Suspense>
          </div>
        )}

        {!(isDashboardActive && report) && (
          <div key={screenKey} className={hasMountedRef.current ? 'animate-route-enter' : undefined}>
              {publicRoute.kind === 'not-found' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <NotFoundPage
                    onGoHome={() => handleNavigate('home')}
                    onTrySample={() => handleNavigate('samples', 'Sample Data')}
                    onOpenTools={() => navigateToPath('/tools/histogram-maker')}
                    onOpenGuides={() => navigateToPath('/guides')}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'share' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <SharedReportPage onAnalyseOwnFile={() => handleNavigate('home')} />
                </Suspense>
              )}

              {publicRoute.kind === 'login' && !isLocalMode && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <LoginPage
                    notice={loginNotice}
                    theme={theme}
                    onOpenPrivacy={() => handleNavigate('privacy')}
                    onComplete={handleLoginComplete}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'tool' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <MiniToolsPage
                    toolId={publicRoute.toolId}
                    onNavigatePath={navigateToPath}
                    onAnalyzeFullFile={() => handleNavigate('analyse', 'Upload file')}
                    onExploreSamples={() => handleNavigate('samples', 'Sample Data')}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'privacy' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <PrivacyPage />
                </Suspense>
              )}

              {publicRoute.kind === 'tools-index' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <MiniToolsPage
                    toolId="histogram-maker"
                    onNavigatePath={navigateToPath}
                    onAnalyzeFullFile={() => handleNavigate('analyse', 'Upload file')}
                    onExploreSamples={() => handleNavigate('samples', 'Sample Data')}
                  />
                </Suspense>
              )}

              {(publicRoute.kind === 'guides-index' || publicRoute.kind === 'guide') && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <GuidesPage
                    slug={publicRoute.kind === 'guide' ? publicRoute.slug : undefined}
                    onNavigatePath={navigateToPath}
                    onAnalyzeFullFile={() => handleNavigate('analyse', 'Upload file')}
                    onOpenSample={handleSampleSelected}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'app' && effectiveStep === 'signin' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <SignInScreen
                    heroAnimateDelay={0.04}
                    historyEntries={historyEntries}
                    onOpenHistoryEntry={handleOpenHistoryEntry}
                    onDeleteHistoryEntry={handleDeleteHistoryEntry}
                    onOpenHistoryPage={() => handleNavigate('history')}
                    onOpenPrivacy={() => handleNavigate('privacy')}
                    onSampleSelected={handleSampleSelected}
                    onPrefetchDashboard={prefetchDashboardChunks}
                    onPrefetchLogin={prefetchLoginChunk}
                    onOpenLogin={() => openLoginPage()}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'app' && effectiveStep === 'upload' && (
                <UploadScreen
                  onFileSelected={handleFileSelected}
                  onPasteData={handlePasteData}
                  onSampleSelected={handleSampleSelected}
                  onPrefetchDashboard={prefetchDashboardChunks}
                  errorMessage={uploadError}
                  onClearError={() => setUploadError(null)}
                  hasActiveReport={report !== null}
                  heroAnimateDelay={0.04}
                  historyEntries={historyEntries}
                  onOpenHistoryEntry={handleOpenHistoryEntry}
                  onDeleteHistoryEntry={handleDeleteHistoryEntry}
                  onOpenHistoryPage={() => handleNavigate('history')}
                  onOpenDashboard={() => {
                    setStep('dashboard');
                    setActiveNav('dashboard');
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                />
              )}

              {publicRoute.kind === 'app' && effectiveStep === 'history' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <HistoryPage
                    entries={historyEntries}
                    isLoading={historyLoading}
                    isSignedIn={Boolean(user && user.mode === 'live')}
                    onOpenEntry={handleOpenHistoryEntry}
                    onDeleteEntry={handleDeleteHistoryEntry}
                    onClearAll={handleClearAllHistory}
                    onStartNewAnalysis={() => handleNavigate('analyse', 'Upload file')}
                    onExploreSamples={() => handleNavigate('samples', 'Sample Data')}
                    onOpenPrivacy={() => handleNavigate('privacy')}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'app' && effectiveStep === 'how-it-works' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <HowItWorksPage
                    onTrySampleData={() => handleNavigate('samples', 'Sample Data')}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'app' && effectiveStep === 'privacy' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <PrivacyPage />
                </Suspense>
              )}

              {publicRoute.kind === 'app' && effectiveStep === 'processing' && (
                <Suspense fallback={<LazyRouteFallback />}>
                  <ProcessingScreen
                    fileName={processingFileName}
                    activeStageIndex={processingStage}
                    progress={processingProgress}
                  />
                </Suspense>
              )}

              {publicRoute.kind === 'app' && effectiveStep === 'dashboard' && !report && (
                <main>
                  <section className="band-primary pt-24 sm:pt-40 pb-16 sm:pb-36">
                    <div className="max-w-[1280px] mx-auto px-4 sm:px-10">
                      <HeroBlock delay={0.02} y={12}>
                        <p className="meta-key mb-4 sm:mb-5">Dashboard</p>
                      </HeroBlock>
                      <HeroLines
                        lines={['No file analysed yet.']}
                        className="type-hero max-w-[48rem]"
                      />
                      <HeroBlock delay={0.2}>
                        <p className="mt-5 sm:mt-6 type-body text-[var(--band-secondary)] max-w-[44rem]">
                          Upload your own CSV, Excel, JSON, or XML file — or pick any sample dataset below
                          to see a complete live dashboard in seconds.
                        </p>

                        <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleNavigate('analyse')}
                            className="w-full sm:w-auto h-12 px-7 rounded-full btn-invert-solid text-sm font-medium inline-flex items-center justify-center cursor-pointer"
                          >
                            Upload a file →
                          </button>
                          {SAMPLE_CATALOG.map((sample) => (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleSampleSelected(sample)}
                              onPointerEnter={prefetchDashboardChunks}
                              onTouchStart={prefetchDashboardChunks}
                              className="w-full sm:w-auto h-12 px-6 rounded-full btn-invert-subtle text-sm sm:text-xs tracking-[0.03em] inline-flex items-center justify-center cursor-pointer"
                            >
                              Try {sample.title}
                            </button>
                          ))}
                        </div>
                      </HeroBlock>
                    </div>
                  </section>
                </main>
              )}
          </div>
        )}
      </div>

      <Footer onNavigate={handleNavigate} onNavigatePath={navigateToPath} />
    </div>
  );
}
