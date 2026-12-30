import { memo, useEffect, useRef, useState } from 'react';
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
  onPrefetchTarget?: (target: NavTarget | 'login') => void;
  onOpenLogin?: () => void;
  onSignOut?: () => void;
  isLocalMode: boolean;
  user: UserProfile | null;
  hasActiveReport?: boolean;
}

const NAV_ITEMS: { id: NavTarget; label: string; desktopOnlyWide?: boolean }[] = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'analyse', label: 'Analyse' },
  { id: 'samples', label: 'Sample Data' },
  { id: 'history', label: 'History' },
  { id: 'how-it-works', label: 'How It Works' },
  // Guides + Free tools join the desktop pill at lg+, where it has room;
  // below lg they stay in the mobile menu only.
  { id: 'guides', label: 'Guides', desktopOnlyWide: true },
  { id: 'tools', label: 'Free tools', desktopOnlyWide: true },
];

/** Mobile menu shows every item. Stagger animation is index-based,
 *  so adding items here keeps the 65ms/item stagger working. */
const MOBILE_NAV_ITEMS: { id: NavTarget; label: string }[] = [...NAV_ITEMS];

/**
 * Floating translucent pill navigation modelled on matteosrr.webflow.io:
 * - Desktop (>=md): Left wordmark pill, Centre links pill, Right theme + user pill + primary action pill
 * - Mobile (<md): Single-row floating pill bar (wordmark + theme + Menu pill) with collapsible glass dropdown (>=44px tap targets)
 */
export const Header = memo(function Header({
  theme,
  onToggleTheme,
  activeNav,
  onNavigate,
  onPrefetchTarget,
  onOpenLogin,
  onSignOut,
  isLocalMode,
  user,
  hasActiveReport = false,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photo]);

  useEffect(() => {
    if (!mobileMenuOpen && !userMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (mobileMenuOpen && headerRef.current && !headerRef.current.contains(target)) {
        setMobileMenuOpen(false);
      }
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
  }, [mobileMenuOpen, userMenuOpen]);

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

  const handlePrimaryAction = () => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    if (activeNav === 'dashboard') {
      onNavigate('analyse', 'Analyse');
    } else if (hasActiveReport) {
      onNavigate('dashboard', 'Dashboard');
    } else {
      onNavigate('analyse', 'Upload file');
    }
  };

  const handleNavClick = (target: NavTarget) => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    onNavigate(target);
  };

  const handleSignOutClick = () => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    onSignOut?.();
  };

  const handleSignInClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    onOpenLogin?.();
  };

  const showLiveUser = !isLocalMode && user && user.mode === 'live';
  const showSignInLink = !isLocalMode && !showLiveUser;
  const safeUserPhoto =
    showLiveUser && !avatarFailed && isSafeHttpsUrl(user.photo) ? user.photo : null;
  const userInitial = showLiveUser && user.name ? user.name.trim().charAt(0).toUpperCase() : 'U';

  return (
    <header
      ref={headerRef}
      className="no-print fixed top-0 inset-x-0 z-40 pointer-events-none pt-3 sm:pt-4 xl:pt-5 px-3 sm:px-5 lg:px-6 xl:px-8"
    >
      <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-1.5 sm:gap-2 xl:gap-3">
        {/* Left floating translucent wordmark pill */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="pointer-events-auto nav-pill-glass rounded-full h-11 px-4 md:px-3.5 lg:px-4 xl:px-5 text-sm xl:text-[15px] font-medium tracking-[-0.03em] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
        >
          autoanalyst
        </button>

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
                onPointerEnter={() => onPrefetchTarget?.(item.id)}
                onTouchStart={() => onPrefetchTarget?.(item.id)}
                onFocus={() => onPrefetchTarget?.(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`${item.desktopOnlyWide ? 'hidden lg:block' : ''} h-11 xl:h-8 px-2.5 lg:px-3 xl:px-3.5 rounded-full whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer ${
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
              onPointerEnter={() => onPrefetchTarget?.('login')}
              onTouchStart={() => onPrefetchTarget?.('login')}
              onFocus={() => onPrefetchTarget?.('login')}
              className="hidden md:inline-flex items-center nav-pill-glass rounded-full h-11 px-3.5 lg:px-4 text-xs font-medium tracking-[0.02em] text-[var(--pill-fg)] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in
            </a>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="nav-pill-glass rounded-full w-11 h-11 inline-flex items-center justify-center text-[var(--pill-fg)] hover:opacity-80 shrink-0 cursor-pointer"
          >
            <span className="theme-toggle-icon" aria-hidden="true">
              <svg
                className="theme-toggle-glyph theme-toggle-moon"
                data-active={theme === 'light'}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
              <svg
                className="theme-toggle-glyph theme-toggle-sun"
                data-active={theme === 'dark'}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="12" cy="12" r="4" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            </span>
          </button>

          <button
            type="button"
            onClick={handlePrimaryAction}
            onPointerEnter={() => onPrefetchTarget?.('dashboard')}
            onTouchStart={() => onPrefetchTarget?.('dashboard')}
            onFocus={() => onPrefetchTarget?.('dashboard')}
            className="hidden md:inline-flex items-center nav-pill-solid rounded-full h-11 px-3.5 lg:px-4 xl:px-5 text-xs tracking-[0.03em] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            {primaryActionLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center gap-1.5 nav-pill-solid rounded-full h-11 px-4 text-xs tracking-[0.03em] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{mobileMenuOpen ? 'Close' : 'Menu'}</span>
            <span aria-hidden="true" className="text-[11px] leading-none">
              {mobileMenuOpen ? '✕' : '☰'}
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible floating translucent glass menu (Mobile <md) — guaranteed >=44px tap targets */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Mobile navigation"
          data-state="open"
          className="mobile-nav-panel pointer-events-auto md:hidden mt-2.5 max-w-[1360px] mx-auto nav-pill-glass rounded-[20px] p-3"
        >
          <div className="flex flex-col gap-1">
            {MOBILE_NAV_ITEMS.map((item, idx) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`mobile-nav-item mobile-nav-delay-${idx} w-full min-h-[44px] h-11 px-4 rounded-[12px] text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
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

          <div className="mt-2.5 pt-2.5 border-t border-[var(--pill-border)] flex flex-col gap-2">
            {showLiveUser && (
              <div className="px-4 py-1.5 space-y-1.5">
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
                className="w-full min-h-[44px] h-12 px-5 rounded-full nav-pill-glass text-sm font-medium text-[var(--pill-fg)] flex items-center justify-between cursor-pointer"
              >
                <span>Sign in</span>
                <span aria-hidden="true">→</span>
              </a>
            )}
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="w-full h-12 px-5 rounded-full nav-pill-solid text-sm font-medium flex items-center justify-between cursor-pointer"
            >
              <span>{primaryActionLabel}</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
});
