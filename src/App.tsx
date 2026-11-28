import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import type { NavTarget, ThemeMode } from './components/Header';
import { HowItWorksPage } from './components/HowItWorksPage';
import { EDITORIAL_EASE, HeroBlock, HeroLines } from './components/MotionPrimitives';
import { Preloader } from './components/Preloader';
import { PrivacyPage } from './components/PrivacyPage';
import { ProcessingScreen, PROCESSING_STAGES } from './components/ProcessingScreen';
import { ReportView } from './components/ReportView';
import { SignInScreen } from './components/SignInScreen';
import { UploadScreen } from './components/UploadScreen';
import { runAutoAnalysis } from './engine/analyzer';
import { detectLocalMode, isLocalHostname } from './engine/mode';
import { FriendlyFileError, parseUploadedFile } from './engine/parsers';
import { SAMPLE_DATASETS } from './engine/samples';
import type { SampleDatasetInfo } from './engine/samples';
import type { AnalysisReport, ColumnType, ParsedDataset, UserProfile } from './engine/types';

type AppStep = 'signin' | 'upload' | 'processing' | 'dashboard' | 'how-it-works' | 'privacy';

const THEME_STORAGE_KEY = 'autoanalyst-theme';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  // Mode decided by hostname: localhost / 127.0.0.1 / ::1 => Local mode; any public hostname => Live mode (sign-in mandatory)
  const [isLocalMode] = useState<boolean>(() => detectLocalMode());

  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [step, setStep] = useState<AppStep>(() => (detectLocalMode() ? 'upload' : 'signin'));
  const [activeNav, setActiveNav] = useState<NavTarget>('home');
  const [signInNotice, setSignInNotice] = useState<string | null>(null);
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [user, setUser] = useState<UserProfile | null>(() =>
    detectLocalMode()
      ? {
          mode: 'local',
          name: 'Local User',
          email: '',
          role: 'Data Analyst',
        }
      : null
  );
  const [dataset, setDataset] = useState<ParsedDataset | null>(null);
  const [overrides, setOverrides] = useState<Record<string, ColumnType | 'SKIP'>>({});
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [processingFileName, setProcessingFileName] = useState('');
  const [processingStage, setProcessingStage] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const processingTimerRef = useRef<number | null>(null);
  const themeTransitionTimerRef = useRef<number | null>(null);
  const pendingScrollIdRef = useRef<string | null>(null);

  const handlePreloaderComplete = useCallback(() => {
    setShowPreloader(false);
  }, []);

  const clearProcessingTimer = () => {
    if (processingTimerRef.current !== null) {
      window.clearInterval(processingTimerRef.current);
      processingTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearProcessingTimer();
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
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

  // Force-redirect guard: on any non-localhost hostname, never permit local-mode state or unauthenticated workspace access
  useEffect(() => {
    if (!isLocalHostname()) {
      if (user?.mode === 'local') {
        setUser(null);
      }
      if (
        (!user || user.mode === 'local') &&
        step !== 'signin' &&
        step !== 'how-it-works' &&
        step !== 'privacy'
      ) {
        setStep('signin');
        setActiveNav('home');
      }
    }
  }, [user, step]);

  const toggleTheme = () => {
    const root = document.documentElement;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReduced) {
      root.classList.add('theme-transition');
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
      }
      themeTransitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove('theme-transition');
        themeTransitionTimerRef.current = null;
      }, 460);
    }

    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      return next;
    });
  };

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

  const flushPendingScroll = () => {
    const id = pendingScrollIdRef.current;
    if (!id) return;
    pendingScrollIdRef.current = null;
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  };

  const handleNavigate = (target: NavTarget) => {
    clearProcessingTimer();
    setActiveNav(target);

    // Dedicated full How It Works and Privacy pages — accessible in both Local and Live modes (even before sign-in)
    if (target === 'how-it-works' || target === 'privacy') {
      pendingScrollIdRef.current = null;
      setSignInNotice(null);
      setStep(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Live mode before sign-in: guide workspace links to Sign-in form
    if (!isLocalMode && (!user || user.mode === 'local')) {
      const changingStep = step !== 'signin';
      setStep('signin');
      if (target === 'home') {
        pendingScrollIdRef.current = null;
        setSignInNotice(null);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setSignInNotice('Sign in below to open the workspace and analyse data.');
        scrollToElement('section-signin', changingStep);
      }
      return;
    }

    setSignInNotice(null);

    if (target === 'dashboard') {
      pendingScrollIdRef.current = null;
      setStep('dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const changingStep = step !== 'upload';
    setStep('upload');
    if (target === 'home') {
      pendingScrollIdRef.current = null;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target === 'analyse') {
      scrollToElement('section-upload', changingStep);
    } else if (target === 'samples') {
      scrollToElement('section-samples', changingStep);
    }
  };

  const runAnalysisPipeline = (parsed: ParsedDataset) => {
    if (!isLocalMode && (!user || user.mode === 'local')) {
      setStep('signin');
      setActiveNav('home');
      return;
    }
    clearProcessingTimer();
    pendingScrollIdRef.current = null;
    setUploadError(null);
    setDataset(parsed);
    setOverrides({});
    setProcessingFileName(parsed.fileName);
    setProcessingStage(0);
    setStep('processing');
    window.scrollTo({ top: 0, behavior: 'auto' });

    // Compute real deterministic report immediately while stepping through the visual stages
    let computedReport: AnalysisReport;
    try {
      computedReport = runAutoAnalysis(parsed, {});
    } catch (err) {
      let msg: string;
      if (err instanceof FriendlyFileError) {
        msg = err.message;
      } else if (err instanceof RangeError) {
        msg =
          'This file is too large for your browser memory to process at once. Split it into a smaller file and try again.';
      } else {
        msg =
          'We ran into an unexpected problem while analysing this file. It may be corrupted or use an unsupported layout.';
      }
      setUploadError(msg);
      setStep('upload');
      setActiveNav('analyse');
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setReport(computedReport);
      setStep('dashboard');
      setActiveNav('dashboard');
      return;
    }

    const totalStages = PROCESSING_STAGES.length;
    let stage = 0;
    const stepDelay = 650; // Minimum readable dwell time per stage (~3.9s across all 6 stages)

    processingTimerRef.current = window.setInterval(() => {
      stage += 1;
      if (stage < totalStages) {
        setProcessingStage(stage);
      } else {
        clearProcessingTimer();
        setReport(computedReport);
        setStep('dashboard');
        setActiveNav('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, stepDelay);
  };

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    try {
      const parsed = await parseUploadedFile(file);
      runAnalysisPipeline(parsed);
    } catch (err) {
      let message: string;
      if (err instanceof FriendlyFileError) {
        message = err.message;
      } else if (err instanceof RangeError) {
        message =
          'This file is too large for your browser memory to read. Split it into a smaller file under 50 MB and try again.';
      } else {
        message =
          'We could not open this file — it may be corrupted, password-protected, or not a valid CSV, Excel (.xlsx), JSON, or XML file.';
      }
      setUploadError(message);
    }
  };

  const handleSampleSelected = (sample: SampleDatasetInfo) => {
    setUploadError(null);
    const parsed = sample.build();
    runAnalysisPipeline(parsed);
  };

  const handleOverrideColumn = (colName: string, newType: ColumnType | 'SKIP') => {
    if (!dataset) return;
    const nextOverrides = { ...overrides, [colName]: newType };
    setOverrides(nextOverrides);
    setReport(runAutoAnalysis(dataset, nextOverrides));
  };

  const handleResetOverrides = () => {
    if (!dataset) return;
    setOverrides({});
    setReport(runAutoAnalysis(dataset, {}));
  };

  const effectiveStep: AppStep =
    !isLocalMode &&
    (!user || user.mode === 'local') &&
    step !== 'how-it-works' &&
    step !== 'privacy'
      ? 'signin'
      : step;

  const screenKey =
    effectiveStep === 'dashboard'
      ? report
        ? `dashboard-${report.id}`
        : 'dashboard-empty'
      : effectiveStep;

  const isFirstHomePreloader =
    showPreloader && (effectiveStep === 'upload' || effectiveStep === 'signin');

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col band-primary">
        {isFirstHomePreloader && <Preloader onComplete={handlePreloaderComplete} />}

        <Header
          theme={theme}
          onToggleTheme={toggleTheme}
          activeNav={activeNav}
          onNavigate={handleNavigate}
          isLocalMode={isLocalMode}
          user={user}
          hasActiveReport={report !== null}
        />

        <div className="flex-1">
          <AnimatePresence mode="wait" onExitComplete={flushPendingScroll}>
            <motion.div
              key={screenKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
            >
              {effectiveStep === 'signin' && (
                <SignInScreen
                  notice={signInNotice}
                  heroAnimateDelay={isFirstHomePreloader ? 0.92 : 0.08}
                  onOpenPrivacy={() => handleNavigate('privacy')}
                  onComplete={(profile) => {
                    setUser(profile);
                    setSignInNotice(null);
                    setUploadError(null);
                    setStep('upload');
                    setActiveNav('home');
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                />
              )}

              {effectiveStep === 'upload' && (
                <UploadScreen
                  onFileSelected={handleFileSelected}
                  onSampleSelected={handleSampleSelected}
                  errorMessage={uploadError}
                  onClearError={() => setUploadError(null)}
                  hasActiveReport={report !== null}
                  heroAnimateDelay={isFirstHomePreloader ? 0.92 : 0.08}
                  onOpenDashboard={() => {
                    setStep('dashboard');
                    setActiveNav('dashboard');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {effectiveStep === 'how-it-works' && (
                <HowItWorksPage
                  onTrySampleData={() => handleNavigate('analyse')}
                />
              )}

              {effectiveStep === 'privacy' && <PrivacyPage />}

              {effectiveStep === 'processing' && (
                <ProcessingScreen
                  fileName={processingFileName}
                  activeStageIndex={processingStage}
                />
              )}

              {effectiveStep === 'dashboard' && report && (
                <ReportView
                  report={report}
                  overrides={overrides}
                  onOverrideColumn={handleOverrideColumn}
                  onResetOverrides={handleResetOverrides}
                  onAnalyseNewFile={() => {
                    setUploadError(null);
                    setStep('upload');
                    setActiveNav('analyse');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {effectiveStep === 'dashboard' && !report && (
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
                          {SAMPLE_DATASETS.map((sample) => (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleSampleSelected(sample)}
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
            </motion.div>
          </AnimatePresence>
        </div>

        <Footer onNavigate={handleNavigate} />
      </div>
    </MotionConfig>
  );
}
