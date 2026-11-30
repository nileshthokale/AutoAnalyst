import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_COLUMN_TYPES } from '../engine/types';
import type { AnalysisReport, ColumnType } from '../engine/types';
import { formatIndianNumber } from '../engine/formatters';
import { AccordionPanel, PlusToggleIcon, ScrollReveal } from './MotionPrimitives';

interface ColumnExplorerSectionProps {
  report: AnalysisReport;
  overrides: Record<string, ColumnType | 'SKIP'>;
  onOverrideColumn: (colName: string, newType: ColumnType | 'SKIP') => void;
  onResetOverrides: () => void;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
  showColumnExplorer?: boolean;
  showDataPreview?: boolean;
  readOnly?: boolean;
  summaryOnly?: boolean;
}

const TYPE_STYLE: Record<ColumnType | 'SKIP', string> = {
  Continuous: 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]',
  Discrete: 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] opacity-85',
  Ordinal: 'bg-[var(--band-alt-2)] text-[var(--band-fg)] border border-[var(--line-hairline)]',
  Nominal: 'bg-[var(--band-bg)] text-[var(--band-fg)] border border-[var(--line-hairline)]',
  'Date/Time': 'bg-[var(--band-alt-2)] text-[var(--band-fg)] border border-[var(--line-hairline)]',
  Boolean: 'bg-[var(--band-bg)] text-[var(--band-secondary)] border border-[var(--line-hairline)]',
  ID: 'bg-[var(--band-bg)] text-[var(--band-muted)] border border-[var(--line-hairline)]',
  'Free Text': 'bg-[var(--band-bg)] text-[var(--band-muted)] border border-[var(--line-hairline)]',
  SKIP: 'bg-[var(--band-bg)] text-[var(--band-muted)] border border-[var(--line-hairline)] line-through',
};

const ROW_PAGE_SIZE = 50;

export const ColumnExplorerSection = memo(function ColumnExplorerSection({
  report,
  overrides,
  onOverrideColumn,
  onResetOverrides,
  bandClass = 'band-primary',
  sectionNumber = '06',
  showColumnExplorer = true,
  showDataPreview = true,
  readOnly = false,
  summaryOnly = false,
}: ColumnExplorerSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [editingCol, setEditingCol] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const [scrollState, setScrollState] = useState({
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false,
  });

  useEffect(() => {
    setPageIndex(0);
  }, [report.id]);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const nextOverflow = maxScroll > 6;
    const nextLeft = el.scrollLeft > 4;
    const nextRight = el.scrollLeft < maxScroll - 4;
    setScrollState((prev) =>
      prev.hasOverflow === nextOverflow &&
      prev.canScrollLeft === nextLeft &&
      prev.canScrollRight === nextRight
        ? prev
        : { hasOverflow: nextOverflow, canScrollLeft: nextLeft, canScrollRight: nextRight }
    );
  }, []);

  const handleHorizontalScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      updateScrollState();
    });
  }, [updateScrollState]);

  useEffect(() => {
    if (!isExpanded) return;
    const raf = window.requestAnimationFrame(updateScrollState);
    window.addEventListener('resize', updateScrollState, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      window.removeEventListener('resize', updateScrollState);
    };
  }, [isExpanded, report.columns.length, pageIndex, updateScrollState]);

  const scrollByColumns = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const delta = Math.max(280, Math.round(el.clientWidth * 0.65));
    el.scrollBy({
      left: direction === 'right' ? delta : -delta,
      behavior: 'smooth',
    });
  };

  const totalRows = report.cleanedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / ROW_PAGE_SIZE));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pageStart = safePageIndex * ROW_PAGE_SIZE;
  const pageEnd = Math.min(totalRows, pageStart + ROW_PAGE_SIZE);

  const previewRows = useMemo(
    () => report.cleanedRows.slice(pageStart, pageEnd),
    [report.cleanedRows, pageStart, pageEnd]
  );

  if (!showColumnExplorer && !showDataPreview) return null;

  const hasOverrides = Object.keys(overrides).length > 0;

  const headingLabel =
    showColumnExplorer && showDataPreview
      ? 'Column Explorer & Full Data Preview'
      : showColumnExplorer
        ? 'Column Explorer'
        : 'Full Data Preview';

  const kickerLabel =
    showColumnExplorer && showDataPreview
      ? `${sectionNumber} · Column Explorer & Data Preview · ${report.columns.length} columns`
      : showColumnExplorer
        ? `${sectionNumber} · Column Explorer · ${report.columns.length} columns`
        : `${sectionNumber} · Data Preview · ${formatIndianNumber(report.rowCountClean)} rows`;

  return (
    <section
      id="section-explorer"
      aria-labelledby="heading-explorer"
      className={`no-print ${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8">
          <div className="max-w-[48rem]">
            <p className="meta-key mb-4">{kickerLabel}</p>
            <h2 id="heading-explorer" className="type-section">
              {headingLabel}
            </h2>
            <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)]">
              {readOnly
                ? 'Inspect the detected column types, confidence scores, and saved data preview from this analysis.'
                : showColumnExplorer && showDataPreview
                  ? 'Inspect every cleaned row and column confidence score, or tap any column type to change it and recalculate the dashboard.'
                  : showColumnExplorer
                    ? 'Inspect detected column types and confidence scores, or tap any type to override it and recalculate the dashboard.'
                    : 'Inspect the cleaned rows prepared from your file.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
            className="w-full sm:w-auto h-12 px-6 sm:px-7 rounded-full btn-invert-solid text-sm sm:text-xs font-medium tracking-[0.03em] inline-flex items-center justify-between sm:justify-center gap-3 whitespace-nowrap shrink-0 self-start lg:self-end cursor-pointer"
          >
            <span>{isExpanded ? 'Collapse table' : 'Inspect table'}</span>
            <PlusToggleIcon isOpen={isExpanded} />
          </button>
        </ScrollReveal>

        <AccordionPanel isOpen={isExpanded}>
          <ScrollReveal delay={0.06} className="mt-8 sm:mt-12">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4 sm:mb-6">
              <p className="text-sm sm:text-xs text-[var(--band-secondary)] tabular-nums">
                {summaryOnly && totalRows === 0
                  ? `Saved as summary only (${formatIndianNumber(report.rowCountClean)} clean ${report.entityNoun}) — re-upload the file to preview rows or export again.`
                  : report.detailSampling
                    ? `Showing rows ${formatIndianNumber(pageStart + 1)}–${formatIndianNumber(pageEnd)} of ${formatIndianNumber(totalRows)} sampled mobile rows (from ${formatIndianNumber(report.rowCountClean)} total ${report.entityNoun}).${readOnly ? '' : ' Click any column type below to override it.'}`
                    : readOnly
                      ? `Showing rows ${formatIndianNumber(pageStart + 1)}–${formatIndianNumber(pageEnd)} of ${formatIndianNumber(report.rowCountClean)} clean ${report.entityNoun} from saved device history.`
                      : `Showing rows ${formatIndianNumber(pageStart + 1)}–${formatIndianNumber(pageEnd)} of ${formatIndianNumber(report.rowCountClean)} clean ${report.entityNoun}. Click any column type below to override it.`}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                {scrollState.hasOverflow && (
                  <div className="inline-flex items-center gap-3 text-xs text-[var(--band-muted)]">
                    <span className="sm:hidden">
                      Swipe table · {report.columns.length} columns
                    </span>
                    <span className="hidden sm:inline">
                      Scroll all {report.columns.length} columns
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => scrollByColumns('left')}
                        disabled={!scrollState.canScrollLeft}
                        aria-label="Scroll table left"
                        className="h-11 w-11 xl:h-9 xl:w-9 rounded-full btn-invert-subtle disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollByColumns('right')}
                        disabled={!scrollState.canScrollRight}
                        aria-label="Scroll table right"
                        className="h-11 w-11 xl:h-9 xl:w-9 rounded-full btn-invert-subtle disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      >
                        →
                      </button>
                    </div>
                  </div>
                )}

                {hasOverrides && (
                  <button
                    type="button"
                    onClick={onResetOverrides}
                    className="h-11 xl:h-9 px-4 rounded-full btn-invert-subtle text-xs cursor-pointer"
                  >
                    Reset auto-types
                  </button>
                )}
              </div>
            </div>

            {report.columns.length > 2 && (
              <div
                aria-hidden="true"
                className="sm:hidden mb-3 px-4 py-2 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] text-xs text-[var(--band-secondary)] flex items-center justify-between gap-2"
              >
                <span>Swipe horizontally to inspect all {report.columns.length} columns</span>
                <span className="shrink-0">← →</span>
              </div>
            )}

            {scrollState.hasOverflow && (
              <div
                aria-hidden="true"
                className="hidden sm:flex xl:hidden mb-3 px-4 py-2 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] text-xs text-[var(--band-secondary)] items-center justify-between gap-2"
              >
                <span>Scroll horizontally or use ← → to inspect all {report.columns.length} columns</span>
                <span className="shrink-0">← →</span>
              </div>
            )}

            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden max-w-full">
              <div
                ref={scrollRef}
                onScroll={handleHorizontalScroll}
                className="w-full max-w-full overflow-x-auto"
              >
                <table className="w-max min-w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[var(--band-bg)] border-b border-[var(--line-hairline)]">
                      <th className="p-4 align-top w-14 font-normal meta-key">#</th>
                      {report.columns.map((col) => {
                        const activeKey = col.skipped ? 'SKIP' : col.type;
                        const isEditing = editingCol === col.name;

                        return (
                          <th
                            key={col.name}
                            className="p-4 align-top min-w-[152px] font-normal text-[var(--band-fg)]"
                          >
                            <div
                              title={col.name}
                              className="text-sm font-medium text-[var(--band-fg)] whitespace-nowrap"
                            >
                              {col.name}
                            </div>
                            <div className="text-xs text-[var(--band-muted)] mt-0.5 whitespace-nowrap">
                              {col.label}
                            </div>

                            {showColumnExplorer && (
                              <div className="mt-3">
                                {readOnly ? (
                                  <span
                                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs whitespace-nowrap ${TYPE_STYLE[activeKey]}`}
                                  >
                                    <span>{col.skipped ? 'Skipped' : col.type}</span>
                                    <span className="tabular-nums opacity-75">
                                      {col.confidence}%
                                    </span>
                                  </span>
                                ) : isEditing ? (
                                  <select
                                    aria-label={`Change column type for ${col.name}`}
                                    value={col.skipped ? 'SKIP' : col.type}
                                    autoFocus
                                    onBlur={() => setEditingCol(null)}
                                    onChange={(e) => {
                                      onOverrideColumn(
                                        col.name,
                                        e.target.value as ColumnType | 'SKIP'
                                      );
                                      setEditingCol(null);
                                    }}
                                    className="w-full h-11 xl:h-9 px-2.5 rounded-[8px] bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] text-xs"
                                  >
                                    {ALL_COLUMN_TYPES.map((t) => (
                                      <option key={t} value={t}>
                                        {t}
                                      </option>
                                    ))}
                                    <option value="SKIP">Skip column</option>
                                  </select>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setEditingCol(col.name)}
                                    title="Click to change column type and regenerate report"
                                    className={`inline-flex items-center gap-2 min-h-[44px] xl:min-h-0 px-3 py-1 rounded-full text-xs transition-opacity duration-200 hover:opacity-75 whitespace-nowrap cursor-pointer ${TYPE_STYLE[activeKey]}`}
                                  >
                                    <span>{col.skipped ? 'Skipped' : col.type}</span>
                                    <span className="tabular-nums opacity-75">
                                      {col.confidence}%
                                    </span>
                                  </button>
                                )}
                              </div>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  {showDataPreview && (
                    <tbody>
                      {previewRows.map((row, rIdx) => {
                        const absoluteRowNumber = pageStart + rIdx + 1;
                        return (
                        <tr
                          key={absoluteRowNumber}
                          className={`border-b border-[var(--line-hairline)] last:border-b-0 ${
                            rIdx % 2 === 0
                              ? 'bg-[var(--band-alt)]'
                              : 'bg-[var(--band-bg)]'
                          }`}
                        >
                          <td className="px-4 py-3.5 text-xs text-[var(--band-muted)] tabular-nums">
                            {formatIndianNumber(absoluteRowNumber)}
                          </td>
                          {report.columns.map((col) => {
                            const cell = row[col.name];
                            const isNum = typeof cell === 'number';
                            const textVal =
                              cell === null || cell === undefined ? 'blank' : String(cell);
                            return (
                              <td
                                key={col.name}
                                title={textVal}
                                className={`px-4 py-3.5 whitespace-nowrap max-w-[220px] truncate ${
                                  isNum ? 'tabular-nums text-right' : ''
                                } ${
                                  cell === null || cell === undefined
                                    ? 'text-[var(--band-muted)] italic'
                                    : col.skipped
                                      ? 'text-[var(--band-muted)]'
                                      : 'text-[var(--band-fg)]'
                                }`}
                              >
                                {textVal}
                              </td>
                            );
                          })}
                        </tr>
                        );
                      })}
                    </tbody>
                  )}
                </table>
              </div>
            </div>

            {/* Paginated Data Preview controls (renders at most 50 DOM rows at a time while reaching every row) */}
            {showDataPreview && totalPages > 1 && (
              <div
                data-testid="data-preview-pagination"
                className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-3"
              >
                <span className="text-xs text-[var(--band-secondary)] tabular-nums">
                  Rows {formatIndianNumber(pageStart + 1)}–{formatIndianNumber(pageEnd)} of{' '}
                  {formatIndianNumber(totalRows)} · Page {formatIndianNumber(safePageIndex + 1)} of{' '}
                  {formatIndianNumber(totalPages)}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPageIndex(0)}
                    disabled={safePageIndex === 0}
                    className="h-11 xl:h-9 px-4 rounded-full btn-invert-surface text-xs disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    First
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    disabled={safePageIndex === 0}
                    className="h-11 xl:h-9 px-4 rounded-full btn-invert-subtle text-xs disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                    disabled={safePageIndex >= totalPages - 1}
                    className="h-11 xl:h-9 px-4 rounded-full btn-invert-subtle text-xs disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next →
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageIndex(totalPages - 1)}
                    disabled={safePageIndex >= totalPages - 1}
                    className="h-11 xl:h-9 px-4 rounded-full btn-invert-surface text-xs disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Last
                  </button>
                </div>
              </div>
            )}
          </ScrollReveal>
        </AccordionPanel>
      </div>
    </section>
  );
});
