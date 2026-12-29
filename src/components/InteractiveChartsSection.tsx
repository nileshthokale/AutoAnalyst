import { memo, useCallback, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { buildChartTakeaway } from '../engine/dashboardPrefs';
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
  sectionId?: string;
  chartsOverride?: ChartSpec[];
  title?: string;
  subtitle?: string;
  onRequireSignIn?: () => void;
  exportsDisabledReason?: string;
}

const CHART_TYPE_LABELS: Record<ChartSpec['kind'], string> = {
  line_trend: 'Time Trend',
  ranked_bar: 'Ranked Comparison',
  ordered_bar: 'Ordered Scale',
  histogram: 'Distribution',
  scatter: 'Relationship',
  bar: 'Category Breakdown',
  box_plot: 'Box Plot · Spread & Outliers',
  correlation_heatmap: 'Correlation Heatmap',
  donut: 'Share Breakdown',
};

export const InteractiveChartCard = memo(function InteractiveChartCard({
  chart,
  index,
  takeaway,
  large = false,
  onRequireSignIn,
  exportsDisabledReason,
}: {
  chart: ChartSpec;
  index: number;
  takeaway?: string;
  large?: boolean;
  onRequireSignIn?: () => void;
  exportsDisabledReason?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [customReadout, setCustomReadout] = useState<string | null>(null);
  const [pngState, setPngState] = useState<'idle' | 'saving' | 'done'>('idle');

  const hoveredPoint: ChartDataPoint | null =
    hoveredIdx !== null && chart.data[hoveredIdx] ? chart.data[hoveredIdx] : null;

  const resolvedTakeaway = useMemo(
    () => takeaway ?? buildChartTakeaway(chart),
    [takeaway, chart]
  );

  const handleTap = useCallback((idx: number) => {
    setHoveredIdx(idx);
  }, []);

  const handleDownloadPng = async () => {
    if (exportsDisabledReason) return;
    if (onRequireSignIn) {
      onRequireSignIn();
      return;
    }
    if (pngState === 'saving') return;
    setPngState('saving');
    try {
      const dark = document.documentElement.classList.contains('dark');
      const { downloadChartAsPng } = await import('../engine/chartPngExporter');
      await downloadChartAsPng(chart, { dark, takeaway: resolvedTakeaway });
      setPngState('done');
      window.setTimeout(() => setPngState('idle'), 2000);
    } catch {
      setPngState('idle');
    }
  };

  return (
    <ScrollReveal
      as="article"
      delay={(index % 2) * 0.08}
      data-chart-kind={chart.kind}
      className={`${large ? 'p-6 md:p-9 xl:p-12' : 'p-5 md:p-7 xl:p-10'} rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] flex flex-col justify-between print-break-inside-avoid min-w-0 h-full`}
    >
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="meta-key">{CHART_TYPE_LABELS[chart.kind]}</div>
            <h3 className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] mt-2 break-words">
              {chart.title}
            </h3>
            <p className="text-sm sm:text-base text-[var(--band-secondary)] mt-2">
              {chart.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={pngState === 'saving' || Boolean(exportsDisabledReason)}
            aria-label={exportsDisabledReason ?? 'Download this chart as PNG'}
            title={exportsDisabledReason ?? 'Download this chart as PNG'}
            data-chart-png-btn={chart.id}
            className="no-print shrink-0 w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-[var(--band-secondary)] hover:bg-[var(--band-inv-bg)] hover:text-[var(--band-inv-fg)] hover:border-[var(--band-inv-bg)] inline-flex items-center justify-center transition-colors duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {pngState === 'done' ? (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
              </svg>
            )}
          </button>
        </div>

        {/* Interactive hover/tap readout bar (fixed min-height so layout never shifts) */}
        <div className="mt-5 sm:mt-6 min-h-[34px] flex items-center text-xs tabular-nums">
          {customReadout ? (
            <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] transition-colors duration-200">
              <span>{customReadout}</span>
            </div>
          ) : hoveredPoint ? (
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
          {chart.kind === 'box_plot' && (
            <BoxPlotChart chart={chart} onReadout={setCustomReadout} />
          )}
          {chart.kind === 'correlation_heatmap' && (
            <CorrelationHeatmapChart chart={chart} onReadout={setCustomReadout} />
          )}
          {chart.kind === 'donut' && (
            <DonutChart
              chart={chart}
              hoveredIdx={hoveredIdx}
              onHover={setHoveredIdx}
              onTap={handleTap}
            />
          )}
        </div>
      </div>

      <div className="mt-6 sm:mt-8 pt-4 border-t border-[var(--line-hairline)] space-y-2">
        {resolvedTakeaway && (
          <p className="text-sm sm:text-base font-medium text-[var(--band-fg)] leading-snug">
            {resolvedTakeaway}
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
});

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

function BoxPlotChart({
  chart,
  onReadout,
}: {
  chart: ChartSpec;
  onReadout: (text: string | null) => void;
}) {
  const prefersReduced = useReducedMotion();
  const bp = chart.boxPlot;
  if (!bp) return null;

  const w = 520;
  const h = 196;
  const padL = 24;
  const padR = 24;
  const plotW = w - padL - padR;

  const minAll = Math.min(bp.min, bp.whiskerLow);
  const maxAll = Math.max(bp.max, bp.whiskerHigh);
  const nice = computeNiceTicks(minAll, maxAll, 4, minAll >= 0);
  const lo = nice.min;
  const hi = nice.max > lo ? nice.max : lo + 1;
  const sx = (v: number) => padL + ((v - lo) / (hi - lo)) * plotW;

  const cy = 86;
  const boxH = 48;
  const axisY = 152;
  const xWL = sx(bp.whiskerLow);
  const xQ1 = sx(bp.q1);
  const xMed = sx(bp.median);
  const xQ3 = sx(bp.q3);
  const xWH = sx(bp.whiskerHigh);

  const isCurr = chart.isCurrencyY ?? chart.isCurrencyX;
  const fmtExact = (v: number) =>
    formatMeasure(v, { isCurrency: isCurr, isPercentage: chart.isPercentageY, compact: false });
  const fmtCompact = (v: number) =>
    formatMeasure(v, { isCurrency: isCurr, isPercentage: chart.isPercentageY, compact: true });

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label={chart.title}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onReadout(null);
      }}
    >
      {nice.ticks.map((tv, i) => {
        const tx = sx(tv);
        return (
          <g key={i}>
            <line
              x1={tx}
              y1={24}
              x2={tx}
              y2={axisY}
              stroke="var(--band-chart-grid)"
              strokeWidth="1"
              strokeDasharray="2 4"
            />
            <text
              x={tx}
              y={axisY + 18}
              textAnchor="middle"
              fill="var(--band-chart-axis)"
              className="text-[10px] tabular-nums"
            >
              {formatAxisCompact(tv, isCurr)}
            </text>
          </g>
        );
      })}

      <line
        x1={padL}
        y1={axisY}
        x2={w - padR}
        y2={axisY}
        stroke="var(--band-chart-grid)"
        strokeWidth="1"
      />

      {/* Whisker stem */}
      <line
        x1={xWL}
        y1={cy}
        x2={xWH}
        y2={cy}
        stroke="var(--band-chart-primary)"
        strokeWidth="2.2"
      />

      {/* Min whisker cap */}
      <g
        className="cursor-pointer"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onReadout(`Min whisker · ${fmtExact(bp.whiskerLow)}`);
        }}
        onClick={() => onReadout(`Min whisker · ${fmtExact(bp.whiskerLow)}`)}
      >
        <rect x={xWL - 12} y={cy - 24} width="24" height="48" fill="transparent" />
        <line
          x1={xWL}
          y1={cy - 15}
          x2={xWL}
          y2={cy + 15}
          stroke="var(--band-chart-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>

      {/* Max whisker cap */}
      <g
        className="cursor-pointer"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onReadout(`Max whisker · ${fmtExact(bp.whiskerHigh)}`);
        }}
        onClick={() => onReadout(`Max whisker · ${fmtExact(bp.whiskerHigh)}`)}
      >
        <rect x={xWH - 12} y={cy - 24} width="24" height="48" fill="transparent" />
        <line
          x1={xWH}
          y1={cy - 15}
          x2={xWH}
          y2={cy + 15}
          stroke="var(--band-chart-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>

      {/* IQR Box (Q1 to Q3) */}
      <g
        className="cursor-pointer"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') {
            onReadout(`Middle 50% (Q1–Q3) · ${fmtExact(bp.q1)} to ${fmtExact(bp.q3)}`);
          }
        }}
        onClick={() => onReadout(`Middle 50% (Q1–Q3) · ${fmtExact(bp.q1)} to ${fmtExact(bp.q3)}`)}
      >
        <motion.rect
          x={xQ1}
          y={cy - boxH / 2}
          width={Math.max(4, xQ3 - xQ1)}
          height={boxH}
          rx={6}
          fill="var(--band-chart-primary)"
          fillOpacity={0.22}
          stroke="var(--band-chart-primary)"
          strokeWidth="2.2"
          initial={prefersReduced ? false : { opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
        />
      </g>

      {/* Median line */}
      <g
        className="cursor-pointer"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onReadout(`Median (50%) · ${fmtExact(bp.median)}`);
        }}
        onClick={() => onReadout(`Median (50%) · ${fmtExact(bp.median)}`)}
      >
        <rect x={xMed - 10} y={cy - boxH / 2 - 4} width="20" height={boxH + 8} fill="transparent" />
        <line
          x1={xMed}
          y1={cy - boxH / 2}
          x2={xMed}
          y2={cy + boxH / 2}
          stroke="var(--band-fg)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>

      {/* Outlier dots */}
      {bp.outliers.map((ov, idx) => {
        const ox = sx(ov);
        const jitter = ((idx % 5) - 2) * 4;
        return (
          <g
            key={`${ov}-${idx}`}
            className="cursor-pointer"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') onReadout(`Outlier · ${fmtExact(ov)}`);
            }}
            onClick={() => onReadout(`Outlier · ${fmtExact(ov)}`)}
          >
            <circle cx={ox} cy={cy + jitter} r={10} fill="transparent" />
            <circle
              cx={ox}
              cy={cy + jitter}
              r={3.6}
              fill="var(--band-chart-secondary)"
              fillOpacity={0.85}
              stroke="var(--band-alt)"
              strokeWidth="1"
            />
          </g>
        );
      })}

      {/* Median & Quartile annotations */}
      <text
        x={Math.min(w - padR - 44, Math.max(padL + 44, xMed))}
        y={cy - boxH / 2 - 12}
        textAnchor="middle"
        fill="var(--band-fg)"
        className="text-[11px] font-medium tabular-nums"
      >
        Median {fmtCompact(bp.median)}
      </text>
      <text
        x={padL}
        y={h - 6}
        textAnchor="start"
        fill="var(--band-chart-axis)"
        className="text-[10px] tabular-nums"
      >
        Q1 {fmtCompact(bp.q1)} · Q3 {fmtCompact(bp.q3)}
      </text>
      <text
        x={w - padR}
        y={h - 6}
        textAnchor="end"
        fill="var(--band-chart-axis)"
        className="text-[10px] tabular-nums"
      >
        {bp.outlierCount === 0
          ? '0 outliers'
          : `${formatIndianNumber(bp.outlierCount)} ${bp.outlierCount === 1 ? 'outlier' : 'outliers'}`}
      </text>
    </svg>
  );
}

function CorrelationHeatmapChart({
  chart,
  onReadout,
}: {
  chart: ChartSpec;
  onReadout: (text: string | null) => void;
}) {
  const hm = chart.heatmap;
  if (!hm || hm.labels.length === 0) return null;

  const n = hm.labels.length;
  const w = 520;
  const labelW = 104;
  const topH = 40;
  const gap = 4;
  const availW = w - labelW - 12;
  const cell = Math.min(64, Math.floor((availW - gap * (n - 1)) / n));
  const gridW = n * cell + (n - 1) * gap;
  const startX = labelW + Math.max(0, (availW - gridW) / 2);
  const h = topH + gridW + 32;

  const strengthText = (r: number) => {
    const a = Math.abs(r);
    if (a >= 0.7) return 'Very strong';
    if (a >= 0.45) return 'Strong';
    if (a >= 0.25) return 'Moderate';
    return 'Weak';
  };

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label={chart.title}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onReadout(null);
      }}
    >
      {/* Column headers */}
      {hm.shortLabels.map((lbl, j) => {
        const cx = startX + j * (cell + gap) + cell / 2;
        return (
          <text
            key={`col-${j}`}
            x={cx}
            y={topH - 10}
            textAnchor="middle"
            fill="var(--band-chart-axis)"
            className="text-[10px]"
          >
            {lbl}
          </text>
        );
      })}

      {/* Matrix rows */}
      {hm.matrix.map((row, i) => {
        const cy = topH + i * (cell + gap);
        return (
          <g key={`row-${i}`}>
            <text
              x={startX - 10}
              y={cy + cell / 2 + 3.5}
              textAnchor="end"
              fill="var(--band-secondary)"
              className="text-[10.5px]"
            >
              {hm.shortLabels[i]}
            </text>
            {row.map((val, j) => {
              const cx = startX + j * (cell + gap);
              const isDiag = i === j;
              const absR = Math.abs(val);
              const fillOpacity = isDiag ? 0.55 : 0.14 + absR * 0.74;
              const cellFill = isDiag
                ? 'var(--band-chart-track)'
                : val >= 0
                  ? 'var(--band-chart-primary)'
                  : 'var(--band-chart-secondary)';
              const txt = isDiag ? '1.00' : `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
              const readoutMsg = isDiag
                ? `${hm.labels[i]} (self · r = 1.00)`
                : `${hm.labels[i]} ↔ ${hm.labels[j]} · r = ${txt} (${strengthText(val)})`;

              return (
                <g
                  key={`cell-${i}-${j}`}
                  className="cursor-pointer"
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') onReadout(readoutMsg);
                  }}
                  onClick={() => onReadout(readoutMsg)}
                >
                  <rect
                    x={cx}
                    y={cy}
                    width={cell}
                    height={cell}
                    rx={6}
                    fill={cellFill}
                    fillOpacity={fillOpacity}
                  />
                  <text
                    x={cx + cell / 2}
                    y={cy + cell / 2 + 4}
                    textAnchor="middle"
                    fill={
                      isDiag
                        ? 'var(--band-muted)'
                        : absR >= 0.58
                          ? 'var(--band-inv-fg)'
                          : 'var(--band-fg)'
                    }
                    className={`tabular-nums ${cell < 52 ? 'text-[10px]' : 'text-[11px]'} ${absR >= 0.45 && !isDiag ? 'font-semibold' : ''}`}
                  >
                    {txt}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}

      {/* Compact color scale legend */}
      <g transform={`translate(${startX}, ${topH + gridW + 18})`}>
        <rect x="0" y="-8" width="10" height="10" rx="2" fill="var(--band-chart-secondary)" fillOpacity="0.8" />
        <text x="15" y="1" fill="var(--band-chart-axis)" className="text-[10px]">
          −1 Opposite
        </text>
        <rect x="92" y="-8" width="10" height="10" rx="2" fill="var(--band-chart-track)" />
        <text x="107" y="1" fill="var(--band-chart-axis)" className="text-[10px]">
          0 Neutral
        </text>
        <rect x="172" y="-8" width="10" height="10" rx="2" fill="var(--band-chart-primary)" fillOpacity="0.8" />
        <text x="187" y="1" fill="var(--band-chart-axis)" className="text-[10px]">
          +1 Together
        </text>
      </g>
    </svg>
  );
}

const DONUT_SLICE_COLORS = [
  'var(--band-chart-primary)',
  'var(--band-chart-tertiary)',
  'var(--band-chart-secondary)',
  'var(--band-chart-warm)',
  '#4F9E84',
  '#7D8B99',
];

function DonutChart({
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
  const total = chart.donutTotal ?? chart.data.reduce((s, d) => s + d.value, 0);
  const size = 216;
  const cx = size / 2;
  const cy = size / 2;
  const r = 78;
  const sw = 26;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  const slices = chart.data.map((d, idx) => {
    const frac = total > 0 ? d.value / total : 0;
    const dash = frac * circ;
    const gap = Math.max(0, circ - dash);
    const segOffset = offset;
    offset += dash;
    return {
      d,
      idx,
      dash,
      gap,
      segOffset,
      pct: total > 0 ? (d.value / total) * 100 : 0,
      color: DONUT_SLICE_COLORS[idx % DONUT_SLICE_COLORS.length],
    };
  });

  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div
      className="flex flex-col sm:flex-row items-center gap-5 sm:gap-7"
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onHover(null);
      }}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-[188px] sm:w-[208px] h-auto shrink-0 select-none"
        role="img"
        aria-label={chart.title}
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--band-chart-track)"
          strokeWidth={sw}
        />
        {slices.map((s) => {
          const isActive = hoveredIdx === s.idx;
          return (
            <circle
              key={s.d.label}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={isActive ? sw + 4 : sw}
              strokeDasharray={`${s.dash.toFixed(2)} ${s.gap.toFixed(2)}`}
              strokeDashoffset={-s.segOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
              opacity={hoveredIdx === null || isActive ? 1 : 0.45}
              className="transition-all duration-200 cursor-pointer"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') onHover(s.idx);
              }}
              onClick={() => onTap(s.idx)}
            />
          );
        })}

        <text
          x={cx}
          y={cy + 3}
          textAnchor="middle"
          fill="var(--band-fg)"
          className="text-[22px] font-medium tabular-nums"
        >
          {activeSlice ? `${activeSlice.pct.toFixed(1)}%` : formatIndianNumber(total)}
        </text>
        <text
          x={cx}
          y={cy + 21}
          textAnchor="middle"
          fill="var(--band-muted)"
          className="text-[10.5px]"
        >
          {activeSlice
            ? activeSlice.d.label.length > 14
              ? `${activeSlice.d.label.slice(0, 13)}…`
              : activeSlice.d.label
            : chart.entityNoun ?? 'total'}
        </text>
      </svg>

      <div className="w-full min-w-0 space-y-2">
        {slices.map((s) => {
          const isActive = hoveredIdx === s.idx;
          return (
            <button
              key={s.d.label}
              type="button"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') onHover(s.idx);
              }}
              onFocus={() => onHover(s.idx)}
              onClick={() => onTap(s.idx)}
              className={`w-full min-h-[38px] px-3 py-1.5 rounded-[10px] flex items-center justify-between gap-3 text-left text-xs sm:text-sm transition-colors cursor-pointer ${
                isActive ? 'bg-[var(--band-hover)]' : 'hover:bg-[var(--band-bg)]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate text-[var(--band-fg)]">{s.d.label}</span>
              </span>
              <span className="tabular-nums text-[var(--band-secondary)] shrink-0">
                {s.pct.toFixed(1)}%{' '}
                <span className="text-[var(--band-muted)]">({formatIndianNumber(s.d.value)})</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const InteractiveChartsSection = memo(function InteractiveChartsSection({
  report,
  bandClass = 'band-primary',
  sectionNumber = '04',
  sectionId = 'section-charts',
  chartsOverride,
  title = 'Automatic Charts',
  subtitle = 'Each chart is chosen to match its column types — ordered scales stay in logical order, and large numbers use ₹ Lakh / Crore formatting.',
  onRequireSignIn,
  exportsDisabledReason,
}: InteractiveChartsSectionProps) {
  const charts = chartsOverride ?? report.charts;
  const headingId = sectionId === 'section-charts' ? 'heading-charts' : `heading-${sectionId}`;

  return (
    <section
      id={sectionId}
      aria-labelledby={headingId}
      className={`${bandClass} py-16 md:py-24 xl:py-32 scroll-mt-20`}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4">{sectionNumber} · Visuals</p>
          <h2 id={headingId} className="type-section max-w-[48rem]">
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
              <InteractiveChartCard
                key={chart.id}
                chart={chart}
                index={idx}
                onRequireSignIn={onRequireSignIn}
                exportsDisabledReason={exportsDisabledReason}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
});
