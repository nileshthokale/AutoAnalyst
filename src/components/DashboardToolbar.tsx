import { memo, useEffect, useRef, useState } from 'react';
import {
  DASHBOARD_SECTION_ITEMS,
  DASHBOARD_STYLES,
  DEFAULT_SECTION_VISIBILITY,
} from '../engine/dashboardPrefs';
import type {
  DashboardPreferences,
  DashboardSectionKey,
  DashboardStyle,
} from '../engine/dashboardPrefs';

interface DashboardToolbarProps {
  prefs: DashboardPreferences;
  onChangeStyle: (style: DashboardStyle) => void;
  onToggleSection: (key: DashboardSectionKey) => void;
  onResetSections: () => void;
  onPrefetchStyleViews?: () => void;
  darkSurface?: boolean;
}

export const DashboardToolbar = memo(function DashboardToolbar({
  prefs,
  onChangeStyle,
  onToggleSection,
  onResetSections,
  onPrefetchStyleViews,
  darkSurface = false,
}: DashboardToolbarProps) {
  const [customiseOpen, setCustomiseOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const visibleCount = DASHBOARD_SECTION_ITEMS.filter((item) => prefs.sections[item.key]).length;
  const totalCount = DASHBOARD_SECTION_ITEMS.length;
  const hasHidden = visibleCount < totalCount;

  useEffect(() => {
    if (!customiseOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setCustomiseOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setCustomiseOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [customiseOpen]);

  const shellClass = darkSurface
    ? 'bg-[#1A1A22] border border-[#F7F3EA]/16 text-[#F7F3EA]'
    : 'bg-[var(--band-alt)] border border-[var(--line-hairline)] text-[var(--band-fg)]';

  const activeTabClass = darkSurface
    ? 'bg-[#F7F3EA] text-[#111114] font-medium'
    : 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] font-medium';

  const inactiveTabClass = darkSurface
    ? 'text-[#C5C0B5] hover:text-[#F7F3EA] hover:bg-[#F7F3EA]/10'
    : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)] hover:bg-[var(--band-hover)]';

  const popoverSurfaceClass = darkSurface
    ? 'bg-[#17171F] border border-[#F7F3EA]/18 text-[#F7F3EA]'
    : 'bg-[var(--band-alt)] border border-[var(--line-hairline)] text-[var(--band-fg)]';

  return (
    <div className="no-print flex flex-wrap items-center gap-2.5 sm:gap-3">
      {/* Desktop / Tablet Segmented Style Switcher */}
      <div
        role="tablist"
        aria-label="Dashboard style"
        onPointerEnter={onPrefetchStyleViews}
        onTouchStart={onPrefetchStyleViews}
        className={`hidden md:inline-flex items-center gap-1 p-1 rounded-full ${shellClass}`}
      >
        {DASHBOARD_STYLES.map((item) => {
          const active = prefs.style === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeStyle(item.id)}
              onFocus={onPrefetchStyleViews}
              title={item.description}
              className={`h-9 px-3.5 lg:px-4 rounded-full text-xs tracking-[0.02em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer ${
                active ? activeTabClass : inactiveTabClass
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Mobile Dropdown Style Switcher */}
      <div className="md:hidden flex-1 min-w-[165px]">
        <label htmlFor={darkSurface ? 'present-style-select' : 'dashboard-style-select'} className="sr-only">
          Dashboard style
        </label>
        <select
          id={darkSurface ? 'present-style-select' : 'dashboard-style-select'}
          aria-label="Dashboard style"
          value={prefs.style}
          onFocus={onPrefetchStyleViews}
          onTouchStart={onPrefetchStyleViews}
          onChange={(e) => onChangeStyle(e.target.value as DashboardStyle)}
          className={`w-full min-h-[44px] h-11 px-4 rounded-full text-sm font-medium cursor-pointer ${shellClass}`}
        >
          {DASHBOARD_STYLES.map((item) => (
            <option key={item.id} value={item.id} className="text-[#111114] bg-white">
              Style: {item.label}
            </option>
          ))}
        </select>
      </div>

      {/* Customise Panel Trigger & Popover */}
      <div ref={popoverRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setCustomiseOpen((v) => !v)}
          aria-expanded={customiseOpen}
          aria-haspopup="dialog"
          aria-label="Customise visible dashboard sections"
          className={`min-h-[44px] md:min-h-0 md:h-11 px-4 rounded-full text-xs tracking-[0.02em] font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors duration-200 cursor-pointer ${shellClass} ${
            darkSurface ? 'hover:bg-[#24242E]' : 'hover:bg-[var(--band-hover)]'
          }`}
        >
          <svg
            className="w-4 h-4 shrink-0 opacity-80"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>Customise</span>
          {hasHidden && (
            <span className="opacity-65 tabular-nums">
              {visibleCount}/{totalCount}
            </span>
          )}
        </button>

        {customiseOpen && (
          <div
            role="dialog"
            aria-label="Customise dashboard sections"
            className={`absolute right-0 mt-2.5 w-[min(320px,calc(100vw-2rem))] rounded-[20px] p-4 sm:p-5 shadow-2xl z-50 ${popoverSurfaceClass}`}
          >
            <div className="flex items-baseline justify-between gap-3 pb-3 border-b border-[var(--line-hairline)]">
              <div>
                <p className="text-sm font-medium">Visible sections</p>
                <p className={`text-xs mt-0.5 ${darkSurface ? 'text-[#9E9990]' : 'text-[var(--band-muted)]'}`}>
                  Applies to every style &amp; HTML/PDF export
                </p>
              </div>
              {hasHidden && (
                <button
                  type="button"
                  onClick={onResetSections}
                  className={`text-xs underline underline-offset-4 shrink-0 cursor-pointer ${
                    darkSurface ? 'text-[#F7F3EA]' : 'text-[var(--band-fg)]'
                  }`}
                >
                  Show all
                </button>
              )}
            </div>

            <div className="mt-2.5 space-y-1">
              {DASHBOARD_SECTION_ITEMS.map((item) => {
                const checked = prefs.sections[item.key];
                const inputId = `${darkSurface ? 'present' : 'dash'}-sec-${item.key}`;
                return (
                  <label
                    key={item.key}
                    htmlFor={inputId}
                    className={`flex items-center justify-between gap-3 min-h-[40px] px-2.5 py-1.5 rounded-[10px] cursor-pointer transition-colors ${
                      darkSurface ? 'hover:bg-[#F7F3EA]/8' : 'hover:bg-[var(--band-bg)]'
                    }`}
                  >
                    <span className="text-sm leading-snug select-none">{item.label}</span>
                    <input
                      id={inputId}
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleSection(item.key)}
                      className="w-4 h-4 accent-[var(--band-inv-bg)] cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            <p
              className={`mt-3 pt-3 border-t border-[var(--line-hairline)] text-[11px] leading-relaxed ${
                darkSurface ? 'text-[#9E9990]' : 'text-[var(--band-muted)]'
              }`}
            >
              Executive view always keeps KPIs, Headline Finding, and Data Health score. Choices are
              remembered on this browser.
            </p>
          </div>
        )}
      </div>
    </div>
  );
});

export function isSectionResetNeeded(sections: DashboardPreferences['sections']): boolean {
  return DASHBOARD_SECTION_ITEMS.some(
    (item) => sections[item.key] !== DEFAULT_SECTION_VISIBILITY[item.key]
  );
}
