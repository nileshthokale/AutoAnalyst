import { useCallback, useEffect, useRef, useState } from 'react';
import { isSafeHttpsUrl } from '../engine/googleAuth';
import type { UserProfile } from '../engine/types';

export type ThemeMode = 'light' | 'dark';
export type NavTarget =
  | 'home'
  | 'dashboard'
  | 'analyse'
  | 'samples'
  | 'history'
  | 'how-it-works'
  | 'privacy'
  | 'contact'
  | 'guides'
  | 'tools';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeNav: NavTarget | null;
  onNavigate: (target: NavTarget, featureLabel?: string) => void;
  onOpenLogin?: () => void;
  onSignOut?: () => void;
  isLocalMode: boolean;
  user: UserProfile | null;
  hasActiveReport?: boolean;
}

const NAV_ITEMS: { id: NavTarget; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'analyse', label: 'Analyse' },
  { id: 'samples', label: 'Sample Data' },
  { id: 'history', label: 'History' },
  { id: 'how-it-works', label: 'How It Works' },
];

const MOBILE_CLOSE_DURATION_MS = 240;

const MOBILE_STAGGER_CLASSES = [
  'mobile-nav-delay-0',
  'mobile-nav-delay-1',
  'mobile-nav-delay-2',
  'mobile-nav-delay-3',
  'mobile-nav-delay-4',
  'mobile-nav-delay-5',
  'mobile-nav-delay-6',
  'mobile-nav-delay-7',
  'mobile-nav-delay-8',
] as const;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Floating translucent pill navigation modelled on matteosrr.webflow.io:
 * - Desktop (>=md): Left wordmark pill, Centre links pill, Right theme + user pill + primary action pill
 * - Mobile (<md): Single-row floating pill bar (wordmark + theme + animated Menu pill) with blurred backdrop & staggered glass panel (>=44px tap targets)
 */
export function Header({
  theme,
  onToggleTheme,
  activeNav,
  onNavigate,
  onOpenLogin,
  onSignOut,
  isLocalMode,
  user,
  hasActiveReport = false,
}: HeaderProps) {
  const [mobileMenuState, setMobileMenuState] = useState<'closed' | 'open' | 'closing'>('closed');
  const [menuCycleKey, setMenuCycleKey] = useState(0);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const mobileMenuOpen = mobileMenuState === 'open';
  const mobileMenuMounted = mobileMenuState !== 'closed';

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMobileMenu = useCallback(() => {
    clearCloseTimer();
    setMenuCycleKey((k) => k + 1);
    setMobileMenuState('open');
  }, [clearCloseTimer]);

  const closeMobileMenu = useCallback(
    (afterClose?: () => void) => {
      clearCloseTimer();
      if (mobileMenuState === 'closed') {
        afterClose?.();
        return;
      }
      if (prefersReducedMotion()) {
        setMobileMenuState('closed');
        afterClose?.();
        return;
      }
      setMobileMenuState('closing');
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setMobileMenuState('closed');
        afterClose?.();
      }, MOBILE_CLOSE_DURATION_MS);
    },
    [clearCloseTimer, mobileMenuState]
  );

  const toggleMobileMenu = useCallback(() => {
    if (mobileMenuState === 'open') {
      closeMobileMenu();
    } else {
      openMobileMenu();
    }
  }, [mobileMenuState, closeMobileMenu, openMobileMenu]);

  useEffect(() => {
    return () => {
      clearCloseTimer();
    };
  }, [clearCloseTimer]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photo]);

  // Lock page scroll while mobile menu is open/animating closed; restore cleanly on close or unmount
  useEffect(() => {
    if (!mobileMenuMounted) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [mobileMenuMounted]);

  // Reset mobile menu cleanly if viewport resizes to desktop (>=md)
  useEffect(() => {
    if (!mobileMenuMounted || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 768px)');
    const handleResize = (e: MediaQueryListEvent) => {
      if (e.matches) {
        clearCloseTimer();
        setMobileMenuState('closed');
      }
    };
    mq.addEventListener('change', handleResize);
    return () => mq.removeEventListener('change', handleResize);
  }, [mobileMenuMounted, clearCloseTimer]);

  useEffect(() => {
    if (!mobileMenuOpen && !userMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileMenuOpen) {
          closeMobileMenu();
        }
        setUserMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [mobileMenuOpen, userMenuOpen, closeMobileMenu]);

  // Close user menu automatically when user signs out
  useEffect(() => {
    if (!user) {
      setUserMenuOpen(false);
    }
  }, [user]);

  const primaryActionLabel =
    activeNav === 'dashboard'
      ? 'Analyse file'
      : hasActiveReport
        ? 'Dashboard'
        : 'Upload file';

  const runPrimaryAction = () => {
    if (activeNav === 'dashboard') {
      onNavigate('analyse', 'Analyse');
    } else if (hasActiveReport) {
      onNavigate('dashboard', 'Dashboard');
    } else {
      onNavigate('analyse', 'Upload file');
    }
  };

  const handlePrimaryAction = () => {
    setUserMenuOpen(false);
    if (mobileMenuOpen) {
      closeMobileMenu(runPrimaryAction);
    } else {
      runPrimaryAction();
    }
  };

  const handleNavClick = (target: NavTarget) => {
    setUserMenuOpen(false);
    if (mobileMenuOpen) {
      closeMobileMenu(() => onNavigate(target));
    } else {
      onNavigate(target);
    }
  };

  const handleSignOutClick = () => {
    setUserMenuOpen(false);
    if (mobileMenuOpen) {
      closeMobileMenu(() => onSignOut?.());
    } else {
      onSignOut?.();
    }
  };

  const handleSignInClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setUserMenuOpen(false);
    if (mobileMenuOpen) {
      closeMobileMenu(() => onOpenLogin?.());
    } else {
      onOpenLogin?.();
    }
  };

  const showLiveUser = !isLocalMode && user && user.mode === 'live';
  const showSignInLink = !isLocalMode && !showLiveUser;
  const safeUserPhoto =
    showLiveUser && !avatarFailed && isSafeHttpsUrl(user.photo) ? user.photo : null;
  const userInitial = showLiveUser && user.name ? user.name.trim().charAt(0).toUpperCase() : 'U';

  return (
    <>
      {mobileMenuMounted && (
        <div
          key={`mobile-backdrop-${menuCycleKey}`}
          aria-hidden="true"
          data-state={mobileMenuState}
          onClick={() => closeMobileMenu()}
          className="no-print md:hidden fixed inset-0 z-30 mobile-nav-backdrop"
        />
      )}
      <header
        ref={headerRef}
        className="no-print fixed top-0 inset-x-0 z-40 pointer-events-none pt-3 sm:pt-4 xl:pt-5 px-3 sm:px-5 lg:px-6 xl:px-8"
      >
      <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-1.5 sm:gap-2 xl:gap-3">
        {/* Left floating cluster: wordmark pill + icon-only theme toggle */}
        <div className="pointer-events-auto flex items-center gap-1.5 xl:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="nav-pill-glass rounded-full h-11 px-4 md:px-3.5 lg:px-4 xl:px-5 text-sm xl:text-[15px] font-medium tracking-[-0.03em] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
          >
            autoanalyst
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="nav-pill-glass rounded-full h-11 w-11 inline-flex items-center justify-center hover:opacity-80 shrink-0 cursor-pointer"
          >
            <span aria-hidden="true" className="theme-toggle-icon">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                data-active={theme === 'light' ? 'true' : 'false'}
                className="theme-toggle-glyph theme-toggle-moon"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                data-active={theme === 'dark' ? 'true' : 'false'}
                className="theme-toggle-glyph theme-toggle-sun"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
            </span>
          </button>
        </div>

        {/* Centre floating translucent links pill (Tablet & Desktop >=md) */}
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto hidden md:flex items-center gap-0.5 xl:gap-1 nav-pill-glass rounded-full h-12 p-0.5 xl:h-11 xl:px-2 xl:py-0 text-xs tracking-[0.02em]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`h-11 xl:h-8 px-2.5 lg:px-3 xl:px-3.5 rounded-full whitespace-nowrap shrink-0 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                  isActive
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-fg)] font-medium'
                    : 'text-[var(--pill-muted)] hover:text-[var(--pill-fg)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right floating cluster: user menu pill + theme pill + solid dark primary action pill (Tablet/Desktop) / Menu toggle (Mobile) */}
        <div className="pointer-events-auto flex items-center gap-1.5 xl:gap-2 shrink-0">
          {showLiveUser && (
            <div ref={userMenuRef} className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label={`Account menu for ${user.name}`}
                className="inline-flex items-center gap-2 h-11 pl-2 pr-3 lg:pr-3.5 xl:pr-4 rounded-full nav-pill-glass text-xs text-[var(--pill-fg)] hover:opacity-85 whitespace-nowrap cursor-pointer"
              >
                {safeUserPhoto ? (
                  <img
                    src={safeUserPhoto}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-full object-cover shrink-0 border border-[var(--pill-border)]"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-6 h-6 rounded-full bg-[var(--pill-active-bg)] text-[var(--pill-fg)] text-[11px] font-medium inline-flex items-center justify-center shrink-0"
                  >
                    {userInitial}
                  </span>
                )}
                <span className="truncate max-w-[92px] lg:max-w-[120px] xl:max-w-[144px]">
                  {user.name}
                </span>
                <span
                  aria-hidden="true"
                  className={`text-[10px] opacity-65 transition-transform duration-200 ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                >
                  ▾
                </span>
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account options"
                  className="absolute right-0 mt-2 w-64 nav-pill-glass rounded-[16px] p-2.5 shadow-lg"
                >
                  <div className="px-2.5 py-2 border-b border-[var(--pill-border)] flex items-center gap-2.5">
                    {safeUserPhoto ? (
                      <img
                        src={safeUserPhoto}
                        alt={`${user.name} profile photo`}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="w-9 h-9 rounded-full object-cover shrink-0 border border-[var(--pill-border)]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-9 h-9 rounded-full bg-[var(--pill-active-bg)] text-[var(--pill-fg)] text-xs font-medium inline-flex items-center justify-center shrink-0"
                      >
                        {userInitial}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--pill-fg)] truncate">
                        {user.name}
                      </p>
                      {user.email && (
                        <p className="mt-0.5 text-[11px] text-[var(--pill-muted)] truncate">
                          {user.email}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="px-2.5 pt-2.5 pb-1 text-[11px] text-[var(--pill-muted)] leading-snug">
                    Your history stays on this device
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOutClick}
                    className="mt-1 w-full min-h-[40px] px-2.5 rounded-[10px] text-left text-xs font-medium text-[var(--pill-fg)] hover:bg-[var(--pill-active-bg)] transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>Sign out</span>
                    <span aria-hidden="true" className="opacity-60">
                      →
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {showSignInLink && (
            <a
              href="/login"
              onClick={handleSignInClick}
              className="hidden md:inline-flex items-center nav-pill-glass rounded-full h-11 px-3.5 lg:px-4 text-xs font-medium tracking-[0.02em] text-[var(--pill-fg)] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </a>
          )}

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="hidden md:inline-flex items-center nav-pill-solid rounded-full h-11 px-3.5 lg:px-4 xl:px-5 text-xs tracking-[0.03em] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            {primaryActionLabel}
          </button>

          <button
            type="button"
            onClick={toggleMobileMenu}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center gap-2 nav-pill-solid rounded-full h-11 px-4 text-xs tracking-[0.03em] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{mobileMenuOpen ? 'Close' : 'Menu'}</span>
            <span
              aria-hidden="true"
              data-open={mobileMenuOpen ? 'true' : 'false'}
              className="hamburger-icon"
            >
              <span className="hamburger-bar hamburger-bar-top" />
              <span className="hamburger-bar hamburger-bar-mid" />
              <span className="hamburger-bar hamburger-bar-bot" />
            </span>
          </button>
        </div>
      </div>

      {/* Animated floating translucent glass menu (Mobile <md) — guaranteed >=44px tap targets */}
      {mobileMenuMounted && (
        <nav
          key={`mobile-panel-${menuCycleKey}`}
          id="mobile-nav-menu"
          aria-label="Mobile navigation"
          data-state={mobileMenuState}
          className="pointer-events-auto md:hidden mt-2.5 max-w-[1360px] mx-auto nav-pill-glass mobile-nav-panel rounded-[24px] p-3.5 max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item, idx) => {
              const isActive = activeNav === item.id;
              const delayClass = MOBILE_STAGGER_CLASSES[idx] ?? 'mobile-nav-delay-8';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`mobile-nav-item ${delayClass} w-full min-h-[44px] h-11 px-4 rounded-[14px] text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--pill-active-bg)] text-[var(--pill-fg)] font-medium'
                      : 'text-[var(--pill-fg)]/85 hover:bg-[var(--pill-active-bg)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span aria-hidden="true" className="text-xs opacity-60">
                      •
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 pt-3 border-t border-[var(--pill-border)] flex flex-col gap-2">
            {showLiveUser && (
              <div className="mobile-nav-item mobile-nav-delay-6 px-4 py-1.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {safeUserPhoto ? (
                      <img
                        src={safeUserPhoto}
                        alt={`${user.name} profile photo`}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="w-8 h-8 rounded-full object-cover shrink-0 border border-[var(--pill-border)]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-8 h-8 rounded-full bg-[var(--pill-active-bg)] text-[var(--pill-fg)] text-xs font-medium inline-flex items-center justify-center shrink-0"
                      >
                        {userInitial}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--pill-fg)] truncate">
                        {user.name}
                      </p>
                      {user.email && (
                        <p className="text-[11px] text-[var(--pill-muted)] truncate">{user.email}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOutClick}
                    className="min-h-[44px] px-3.5 rounded-full nav-pill-glass text-xs font-medium text-[var(--pill-fg)] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
                <p className="text-[11px] text-[var(--pill-muted)]">
                  Your history stays on this device
                </p>
              </div>
            )}
            {showSignInLink && (
              <a
                href="/login"
                onClick={handleSignInClick}
                className="mobile-nav-item mobile-nav-delay-6 w-full min-h-[44px] h-12 px-5 rounded-full nav-pill-glass text-sm font-medium text-[var(--pill-fg)] flex items-center justify-between cursor-pointer"
              >
                <span>Sign in</span>
                <span aria-hidden="true">→</span>
              </a>
            )}
            <button
              type="button"
              onClick={handlePrimaryAction}
              className={`mobile-nav-item ${
                showLiveUser || showSignInLink ? 'mobile-nav-delay-7' : 'mobile-nav-delay-6'
              } w-full h-12 px-5 rounded-full nav-pill-solid text-sm font-medium flex items-center justify-between cursor-pointer`}
            >
              <span>{primaryActionLabel}</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </nav>
      )}
    </header>
    </>
  );
}
