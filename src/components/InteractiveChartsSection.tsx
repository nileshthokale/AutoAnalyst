import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  computeNiceTicks,
  formatAxisCompact,
  formatIndianNumber,
  formatMeasure,
} from '../engine/formatters';
import type { AnalysisReport, ChartDataPoint, ChartSpec } from '../engine/types';
import { EDITORIAL_EASE, ScrollReveal, VIEWPORT_ONCE } from './MotionPrimitives';

interface InteractiveChartsSectionProps {
  report: AnalysisReport;
  bandClass?: 'band-primary' | 'band-contrast';
  sectionNumber?: string;
  chartsOverride?: ChartSpec[];
  title?: string;
  subtitle?: string;
}

const CHART_TYPE_LABELS: Record<ChartSpec['kind'], string> = {
  line_trend: 'Time Trend',
  ranked_bar: 'Ranked Comparison',
  ordered_bar: 'Ordered Scale',
  histogram: 'Distribution',
  scatter: 'Relationship',
  bar: 'Category Breakdown',
};

export function InteractiveChartCard({
  chart,
  index,
  takeaway,
  large = false,
}: {
  chart: ChartSpec;
  index: number;
  takeaway?: string;
  large?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hoveredPoint: ChartDataPoint | null =
    hoveredIdx !== null && chart.data[hoveredIdx] ? chart.data[hoveredIdx] : null;

  const handleTap = (idx: number) => {
    setHoveredIdx(idx);
  };

  return (
    <ScrollReveal
      as="article"
      delay={(index % 2) * 0.08}
      className={`${large ? 'p-6 md:p-9 xl:p-12' : 'p-5 md:p-7 xl:p-10'} rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] flex flex-col justify-between print-break-inside-avoid`}
    >
      <div>
        <div>
          <div className="meta-key">{CHART_TYPE_LABELS[chart.kind]}</div>
          <h3 className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] mt-2">
            {chart.title}
          </h3>
          <p className="text-sm sm:text-base text-[var(--band-secondary)] mt-2">
            {chart.subtitle}
          </p>
        </div>

        {/* Interactive hover/tap readout bar (fixed min-height so layout never shifts) */}
        <div className="mt-5 sm:mt-6 min-h-[34px] flex items-center text-xs tabular-nums">
          {hoveredPoint ? (
            <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] transition-colors duration-200">
              <span>{hoveredPoint.label}</span>
              <span aria-hidden="true">·</span>
              <span>
                {chart.kind === 'scatter'
                  ? hoveredPoint.meta
                  : formatMeasure(hoveredPoint.value, {
                      isCurrency: chart.isCurrencyY,
                      isPercentage: chart.isPercentageY,
                      compact: false,
                    })}
              </span>
              {chart.kind !== 'scatter' && hoveredPoint.meta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="opacity-80">{hoveredPoint.meta}</span>
                </>
              )}
            </div>
          ) : (
            <span className="text-[var(--band-muted)]">
              Hover or tap any point to inspect exact values
            </span>
          )}
        </div>

        <div className="mt-4 sm:mt-5">
          {chart.kind === 'line_trend' && (
            <LineTrendChart
              chart={chart}
              hoveredIdx={hoveredIdx}
              onHover={setHoveredIdx}
              onTap={handleTap}
            />
          )}
          {chart.kind === 'ranked_bar' && (
            <RankedBarChart
              chart={chart}
              hoveredIdx={hoveredIdx}
              onHover={setHoveredIdx}
              onTap={handleTap}
            />
          )}
          {(chart.kind === 'bar' ||
            chart.kind === 'ordered_bar' ||
            chart.kind === 'histogram') && (
            <VerticalBarChart
              chart={chart}
              hoveredIdx={hoveredIdx}
              onHover={setHoveredIdx}
              onTap={handleTap}
            />
          )}
          {chart.kind === 'scatter' && (
            <ScatterChart
              chart={chart}
              hoveredIdx={hoveredIdx}
              onHover={setHoveredIdx}
              onTap={handleTap}
            />
          )}
        </div>
      </div>

      <div className="mt-6 sm:mt-8 pt-4 border-t border-[var(--line-hairline)] space-y-2">
        {takeaway && (
          <p className="text-sm sm:text-base font-medium text-[var(--band-fg)] leading-snug">
            {takeaway}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--band-muted)]">
          <span>{chart.basis}</span>
          <span className="sm:whitespace-nowrap break-words">
            {chart.xLabel} / {chart.yLabel}
          </span>
        </div>
      </div>
    </ScrollReveal>
  );
}

function LineTrendChart({
  chart,
  hoveredIdx,
  onHover,
  onTap,
}: {
  chart: ChartSpec;
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
  onTap: (idx: number) => void;
}) {
  const prefersReduced = useReducedMotion();
  const w = 520;
  const h = 224;
  const padL = 62;
  const padR = 20;
  const padT = 18;
  const padB = 36;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const vals = chart.data.map((d) => d.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals, 1);
  const nice = computeNiceTicks(rawMin, rawMax, 3, rawMin >= 0);
  const minV = nice.min;
  const maxV = nice.max;
  const range = maxV - minV || 1;

  const points = chart.data.map((d, idx) => {
    const x =
      padL + (chart.data.length === 1 ? plotW / 2 : (idx / (chart.data.length - 1)) * plotW);
    const y = padT + plotH - ((d.value - minV) / range) * plotH;
    return { x, y, d, idx };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = nice.ticks.map((v) => {
    const t = (v - minV) / range;
    const y = padT + plotH - t * plotH;
    return { v, y };
  });

  const safeId = chart.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const areaGradId = `auroraArea-${safeId}`;
  const strokeGradId = `auroraStroke-${safeId}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label={chart.title}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onHover(null);
      }}
    >
      <defs>
        <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--chart-area-start)" />
          <stop offset="100%" stopColor="var(--chart-area-end)" />
        </linearGradient>
        <linearGradient id={strokeGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--band-chart-primary)" />
          <stop offset="55%" stopColor="var(--band-chart-tertiary)" />
          <stop offset="100%" stopColor="var(--band-chart-secondary)" />
        </linearGradient>
      </defs>

      {yTicks.map((t, i) => (
        <g key={i}>
          <line
            x1={padL}
            y1={t.y}
            x2={w - padR}
            y2={t.y}
            stroke="var(--band-chart-grid)"
            strokeWidth="1"
            strokeDasharray={i === 0 ? undefined : '2 4'}
          />
          <text
            x={padL - 8}
            y={t.y + 4}
            textAnchor="end"
            fill="var(--band-chart-axis)"
            className="text-[10px] tabular-nums"
          >
            {formatAxisCompact(t.v, chart.isCurrencyY)}
          </text>
        </g>
      ))}

      {areaPath && (
        <motion.path
          d={areaPath}
          fill={`url(#${areaGradId})`}
          initial={prefersReduced ? false : { opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.7, delay: 0.2, ease: EDITORIAL_EASE }}
        />
      )}

      <motion.path
        d={linePath}
        fill="none"
        stroke={`url(#${strokeGradId})`}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReduced ? false : { pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.85, ease: EDITORIAL_EASE }}
      />

      {points.map((p) => {
        const active = hoveredIdx === p.idx;
        const r = active ? 5.5 : 3.8;
        return (
          <g
            key={p.idx}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') onHover(p.idx);
            }}
            onClick={() => onTap(p.idx)}
            className="cursor-pointer"
          >
            <rect x={p.x - 18} y={p.y - 18} width="36" height="36" fill="transparent" />
            <motion.circle
              cx={p.x}
              cy={p.y}
              r={r}
              fill={active ? 'var(--band-chart-secondary)' : 'var(--band-alt)'}
              stroke={active ? 'var(--band-chart-secondary)' : 'var(--band-chart-primary)'}
              strokeWidth="2.2"
              initial={prefersReduced ? false : { opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={VIEWPORT_ONCE}
              transition={{
                duration: 0.32,
                delay: 0.22 + Math.min(0.35, p.idx * 0.04),
                ease: EDITORIAL_EASE,
              }}
            />
            <text
              x={p.x}
              y={h - 10}
              textAnchor="middle"
              fill={active ? 'var(--band-fg)' : 'var(--band-chart-axis)'}
              className="text-[10px] tabular-nums"
            >
              {p.d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function RankedBarChart({
  chart,
  hoveredIdx,
  onHover,
  onTap,
}: {
  chart: ChartSpec;
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
  onTap: (idx: number) => void;
}) {
  const prefersReduced = useReducedMotion();
  const maxVal = Math.max(...chart.data.map((d) => d.value), 1);

  return (
    <div
      className="space-y-2 sm:space-y-4 py-1"
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onHover(null);
      }}
    >
      {chart.data.map((item, idx) => {
        const pct = Math.max(4, (item.value / maxVal) * 100);
        const isTop = idx === 0;
        const isHovered = hoveredIdx === idx;

        const barColor = isHovered
          ? 'var(--band-chart-secondary)'
          : isTop
            ? 'var(--band-chart-primary)'
            : idx === 1
              ? 'var(--band-chart-tertiary)'
              : idx === 2
                ? 'var(--band-chart-secondary)'
                : 'var(--band-chart-warm)';

        return (
          <button
            key={item.label}
            type="button"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') onHover(idx);
            }}
            onFocus={() => onHover(idx)}
            onClick={() => onTap(idx)}
            className="w-full min-h-[44px] xl:min-h-0 text-left group py-1.5 xl:py-0.5 cursor-pointer"
          >
            <div className="flex items-baseline justify-between gap-4 text-sm mb-2">
              <span
                className={`truncate transition-colors duration-200 ${
                  isTop || isHovered ? 'text-[var(--band-fg)]' : 'text-[var(--band-secondary)]'
                }`}
              >
                {item.label}
              </span>
              <span className="text-sm text-[var(--band-fg)] tabular-nums shrink-0">
                {formatMeasure(item.value, { isCurrency: chart.isCurrencyY, compact: true })}
              </span>
            </div>
            {/* Rounded pastel aurora bar track */}
            <div className="h-3 w-full rounded-full bg-[var(--band-chart-track)] overflow-hidden">
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={VIEWPORT_ONCE}
                transition={{ duration: 0.62, delay: idx * 0.05, ease: EDITORIAL_EASE }}
                style={{
                  width: `${pct}%`,
                  transformOrigin: 'left center',
                  backgroundColor: barColor,
                }}
                className="h-full rounded-full transition-colors duration-200"
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

function VerticalBarChart({
  chart,
  hoveredIdx,
  onHover,
  onTap,
}: {
  chart: ChartSpec;
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
  onTap: (idx: number) => void;
}) {
  const prefersReduced = useReducedMotion();
  const w = 520;
  const h = 230;
  const padL = 44;
  const padR = 14;
  const padT = 22;
  const padB = 42;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const rawMax = Math.max(...chart.data.map((d) => d.value), 1);
  const nice = computeNiceTicks(0, rawMax, 3, true);
  const maxV = nice.max || 1;
  const gap = chart.data.length <= 6 ? 14 : 10;
  const barW = Math.max(16, (plotW - gap * (chart.data.length - 1)) / chart.data.length);
  const maxIdx = chart.data.reduce(
    (best, d, i) => (d.value > chart.data[best].value ? i : best),
    0
  );

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label={chart.title}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onHover(null);
      }}
    >
      {nice.ticks.map((tickVal, i) => {
        const y = padT + plotH - (tickVal / maxV) * plotH;
        return (
          <g key={i}>
            <line
              x1={padL}
              y1={y}
              x2={w - padR}
              y2={y}
              stroke="var(--band-chart-grid)"
              strokeWidth="1"
              strokeDasharray={i === 0 ? undefined : '2 4'}
            />
            <text
              x={padL - 8}
              y={y + 4}
              textAnchor="end"
              fill="var(--band-chart-axis)"
              className="text-[10px] tabular-nums"
            >
              {formatIndianNumber(tickVal)}
            </text>
          </g>
        );
      })}

      {chart.data.map((d, idx) => {
        const x = padL + idx * (barW + gap);
        const bh = d.value > 0 ? Math.max(4, (d.value / maxV) * plotH) : 0;
        const y = padT + plotH - bh;
        const active = hoveredIdx === idx;
        const isPeak = idx === maxIdx;
        const xTickText =
          d.shortLabel ?? (d.label.length > 14 ? `${d.label.slice(0, 13)}…` : d.label);

        return (
          <g
            key={d.label}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') onHover(idx);
            }}
            onClick={() => onTap(idx)}
            className="cursor-pointer"
          >
            <rect x={x} y={padT} width={barW} height={plotH} fill="transparent" />
            {bh > 0 && (
              <motion.rect
                x={x}
                y={y}
                width={barW}
                height={bh}
                rx={4}
                initial={prefersReduced ? false : { opacity: 0, scaleY: 0 }}
                whileInView={{ opacity: 1, scaleY: 1 }}
                viewport={VIEWPORT_ONCE}
                transition={{ duration: 0.56, delay: idx * 0.04, ease: EDITORIAL_EASE }}
                style={{
                  transformOrigin: `${x + barW / 2}px ${padT + plotH}px`,
                  fill: active
                    ? 'var(--band-chart-secondary)'
                    : isPeak
                      ? 'var(--band-chart-primary)'
                      : 'var(--band-chart-tertiary)',
                }}
              />
            )}
            <text
              x={x + barW / 2}
              y={Math.max(padT - 5, y - 6)}
              textAnchor="middle"
              fill={active || isPeak ? 'var(--band-fg)' : 'var(--band-chart-axis)'}
              className="text-[10px] tabular-nums"
            >
              {formatIndianNumber(d.value)}
            </text>
            <text
              x={x + barW / 2}
              y={h - 16}
              textAnchor="middle"
              fill={active ? 'var(--band-fg)' : 'var(--band-chart-axis)'}
              className="text-[10px] tabular-nums"
            >
              {xTickText}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ScatterChart({
  chart,
  hoveredIdx,
  onHover,
  onTap,
}: {
  chart: ChartSpec;
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
  onTap: (idx: number) => void;
}) {
  const prefersReduced = useReducedMotion();
  const w = 520;
  const h = 224;
  const padL = 54;
  const padR = 18;
  const padT = 16;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const xs = chart.data.map((d) => d.x ?? 0);
  const ys = chart.data.map((d) => d.y ?? 0);
  const niceX = computeNiceTicks(Math.min(...xs), Math.max(...xs), 3, false);
  const niceY = computeNiceTicks(Math.min(...ys), Math.max(...ys), 3, false);
  const minX = niceX.min;
  const maxX = niceX.max;
  const minY = niceY.min;
  const maxY = niceY.max;
  const rx = maxX - minX || 1;
  const ry = maxY - minY || 1;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label={chart.title}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onHover(null);
      }}
    >
      <line
        x1={padL}
        y1={padT + plotH}
        x2={w - padR}
        y2={padT + plotH}
        stroke="var(--band-chart-grid)"
        strokeWidth="1"
      />
      <line
        x1={padL}
        y1={padT}
        x2={padL}
        y2={padT + plotH}
        stroke="var(--band-chart-grid)"
        strokeWidth="1"
      />

      {/* Y min/max labels */}
      <text
        x={padL - 8}
        y={padT + 6}
        textAnchor="end"
        fill="var(--band-chart-axis)"
        className="text-[10px] tabular-nums"
      >
        {formatAxisCompact(maxY, chart.isCurrencyY)}
      </text>
      <text
        x={padL - 8}
        y={padT + plotH}
        textAnchor="end"
        fill="var(--band-chart-axis)"
        className="text-[10px] tabular-nums"
      >
        {formatAxisCompact(minY, chart.isCurrencyY)}
      </text>

      {/* X min/max labels */}
      <text
        x={padL}
        y={h - 10}
        textAnchor="start"
        fill="var(--band-chart-axis)"
        className="text-[10px] tabular-nums"
      >
        {formatAxisCompact(minX, chart.isCurrencyX)}
      </text>
      <text
        x={w - padR}
        y={h - 10}
        textAnchor="end"
        fill="var(--band-chart-axis)"
        className="text-[10px] tabular-nums"
      >
        {formatAxisCompact(maxX, chart.isCurrencyX)}
      </text>

      {chart.data.map((d, idx) => {
        const cx = padL + (((d.x ?? 0) - minX) / rx) * plotW;
        const cy = padT + plotH - (((d.y ?? 0) - minY) / ry) * plotH;
        const active = hoveredIdx === idx;
        const r = active ? 5.5 : 3.6;
        return (
          <g
            key={idx}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') onHover(idx);
            }}
            onClick={() => onTap(idx)}
            className="cursor-pointer"
          >
            <circle cx={cx} cy={cy} r={16} fill="transparent" />
            <motion.circle
              cx={cx}
              cy={cy}
              r={r}
              fill={active ? 'var(--band-chart-secondary)' : 'var(--band-chart-primary)'}
              initial={prefersReduced ? false : { opacity: 0 }}
              whileInView={{ opacity: active ? 1 : 0.7 }}
              viewport={VIEWPORT_ONCE}
              transition={{
                duration: 0.35,
                delay: Math.min(0.32, idx * 0.008),
                ease: EDITORIAL_EASE,
              }}
            />
          </g>
        );
      })}
    </svg>
  );
}

export function InteractiveChartsSection({
  report,
  bandClass = 'band-primary',
  sectionNumber = '04',
  chartsOverride,
  title = 'Automatic Charts',
  subtitle = 'Each chart is chosen to match its column types — ordered scales stay in logical order, and large numbers use ₹ Lakh / Crore formatting.',
}: InteractiveChartsSectionProps) {
  const charts = chartsOverride ?? report.charts;

  return (
    <section
      id="section-charts"
      aria-labelledby="heading-charts"
      className={`${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Visuals</p>
          <h2 id="heading-charts" className="type-section max-w-[48rem]">
            {title}
          </h2>
          <p className="mt-4 sm:mt-5 type-body text-[var(--band-secondary)] max-w-[44rem]">
            {subtitle}
          </p>
        </ScrollReveal>

        {charts.length === 0 ? (
          <ScrollReveal className="mt-8 sm:mt-12 p-5 sm:p-10 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] type-body text-[var(--band-secondary)] max-w-[48rem]">
            Not enough numeric or categorical columns were active to plot charts. Try adjusting
            column types in Column Explorer below.
          </ScrollReveal>
        ) : (
          <div className="mt-8 sm:mt-12 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {charts.map((chart, idx) => (
              <InteractiveChartCard key={chart.id} chart={chart} index={idx} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
