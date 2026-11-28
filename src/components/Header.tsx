import { useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../engine/types';

export type ThemeMode = 'light' | 'dark';
export type NavTarget = 'home' | 'dashboard' | 'analyse' | 'samples' | 'how-it-works' | 'privacy';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeNav: NavTarget;
  onNavigate: (target: NavTarget) => void;
  isLocalMode: boolean;
  user: UserProfile | null;
  hasActiveReport?: boolean;
}

const NAV_ITEMS: { id: NavTarget; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'analyse', label: 'Analyse' },
  { id: 'samples', label: 'Sample Data' },
  { id: 'how-it-works', label: 'How It Works' },
];

/**
 * Floating translucent pill navigation modelled on matteosrr.webflow.io:
 * - Desktop (>=md): Left wordmark pill, Centre links pill, Right theme + primary action pill
 * - Mobile (<md): Single-row floating pill bar (wordmark + theme + Menu pill) with collapsible glass dropdown (>=44px tap targets)
 */
export function Header({
  theme,
  onToggleTheme,
  activeNav,
  onNavigate,
  isLocalMode,
  user,
  hasActiveReport = false,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [mobileMenuOpen]);

  const primaryActionLabel =
    activeNav === 'dashboard'
      ? 'Analyse file'
      : hasActiveReport
        ? 'Dashboard'
        : 'Upload file';

  const handlePrimaryAction = () => {
    setMobileMenuOpen(false);
    if (activeNav === 'dashboard') {
      onNavigate('analyse');
    } else if (hasActiveReport) {
      onNavigate('dashboard');
    } else {
      onNavigate('analyse');
    }
  };

  const handleNavClick = (target: NavTarget) => {
    setMobileMenuOpen(false);
    onNavigate(target);
  };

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

        {/* Right floating cluster: theme pill + solid dark primary action pill (Tablet/Desktop) / Menu toggle (Mobile) */}
        <div className="pointer-events-auto flex items-center gap-1.5 xl:gap-2 shrink-0">
          {!isLocalMode && user && (
            <span className="hidden xl:inline-flex items-center h-11 px-4 rounded-full nav-pill-glass text-xs text-[var(--pill-muted)] whitespace-nowrap truncate max-w-[150px]">
              {user.name}
            </span>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="nav-pill-glass rounded-full h-11 px-3.5 md:px-3 lg:px-3.5 xl:px-4 text-xs tracking-[0.03em] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>

          <button
            type="button"
            onClick={handlePrimaryAction}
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
          className="pointer-events-auto md:hidden mt-2.5 max-w-[1360px] mx-auto nav-pill-glass rounded-[20px] p-3"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] h-11 px-4 rounded-[12px] text-left text-sm flex items-center justify-between transition-colors cursor-pointer ${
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
            {!isLocalMode && user && (
              <div className="px-4 py-1 text-xs text-[var(--pill-muted)] truncate">
                Signed in as {user.name}
              </div>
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
}
