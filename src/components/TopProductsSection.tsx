import { memo } from 'react';
import { formatIndianNumber, formatMeasure } from '../engine/formatters';
import type { AnalysisReport } from '../engine/types';
import { ScrollReveal } from './MotionPrimitives';

interface TopProductsSectionProps {
  report: AnalysisReport;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
}

export const TopProductsSection = memo(function TopProductsSection({
  report,
  bandClass = 'band-primary',
  sectionNumber = '05',
}: TopProductsSectionProps) {
  const ranking = report.topProducts;
  if (!ranking || ranking.items.length === 0) return null;

  const topShare = ranking.items[0]?.sharePct ?? 0;
  const basis = `Based on ${formatIndianNumber(report.rowCountClean)} ${report.entityNoun}${
    report.dateRangeLabel ? `, ${report.dateRangeLabel}` : ''
  }`;

  return (
    <section
      id="section-top-products"
      aria-labelledby="heading-top-products"
      className={`${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20 print-break-inside-avoid`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Ranking</p>
          <h2 id="heading-top-products" className="type-section max-w-[48rem]">
            {ranking.title}
          </h2>
          <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)] max-w-[44rem]">
            Ranked by {ranking.metricLabel} — highest first.
            {ranking.groupCount > ranking.items.length
              ? ` Showing the top ${ranking.items.length} of ${ranking.groupCount} ${ranking.columnLabel.toLowerCase()}s.`
              : ''}
          </p>
        </ScrollReveal>

        <ol className="mt-8 sm:mt-12 space-y-3 sm:space-y-4">
          {ranking.items.map((item, idx) => (
            <ScrollReveal
              key={item.name}
              as="li"
              delay={idx * 0.04}
              className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] px-5 py-4 sm:px-7 sm:py-5"
            >
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="meta-key w-8 shrink-0 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="text-lg font-light text-[var(--band-fg)] min-w-0 flex-1">
                  {item.name}
                </span>
                <span className="text-lg text-[var(--band-fg)] tabular-nums shrink-0">
                  {formatMeasure(item.value, { isCurrency: ranking.isCurrency, compact: true })}
                </span>
                <span className="meta-key shrink-0 tabular-nums">
                  {item.sharePct}% of total
                </span>
              </div>
              <div className="mt-3 ml-12 flex items-center gap-3">
                <div
                  className="h-1.5 rounded-full bg-[var(--band-chart-track)] flex-1 overflow-hidden"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-[var(--band-chart-primary)]"
                    style={{ width: `${topShare > 0 ? Math.max(2, (item.sharePct / topShare) * 100) : 0}%` }}
                  />
                </div>
                <span className="text-xs text-[var(--band-muted)] shrink-0 tabular-nums">
                  {formatIndianNumber(item.count)} {report.entityNoun}
                </span>
              </div>
            </ScrollReveal>
          ))}
        </ol>

        <ScrollReveal className="mt-6 sm:mt-8">
          <p className="text-xs text-[var(--band-muted)]">
            {ranking.title} total {formatMeasure(ranking.total, { isCurrency: ranking.isCurrency, compact: true })}
            {' · '}
            {basis}
          </p>
        </ScrollReveal>
      </div>
    </section>
  );
});
