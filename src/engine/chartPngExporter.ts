import { buildChartTakeaway } from './dashboardPrefs';
import {
  computeNiceTicks,
  formatAxisCompact,
  formatIndianNumber,
  formatMeasure,
} from './formatters';
import { triggerDownload } from './htmlExporter';
import type { ChartSpec } from './types';

interface ThemePalette {
  bg: string;
  fg: string;
  secondary: string;
  muted: string;
  border: string;
  primary: string;
  secondaryChart: string;
  tertiary: string;
  warm: string;
  track: string;
  grid: string;
  axis: string;
  areaStart: string;
  areaEnd: string;
  donutColors: string[];
  posRgb: [number, number, number];
  negRgb: [number, number, number];
  diagBg: string;
}

const LIGHT_PALETTE: ThemePalette = {
  bg: '#FFFFFF',
  fg: '#111114',
  secondary: '#52525B',
  muted: '#71717A',
  border: 'rgba(17, 17, 20, 0.12)',
  primary: '#2D8CA0',
  secondaryChart: '#C26C95',
  tertiary: '#7E72B8',
  warm: '#C59B42',
  track: '#E7E7EE',
  grid: 'rgba(17, 17, 20, 0.09)',
  axis: '#62626C',
  areaStart: 'rgba(108, 206, 224, 0.34)',
  areaEnd: 'rgba(218, 198, 250, 0.04)',
  donutColors: ['#2D8CA0', '#7E72B8', '#C26C95', '#C59B42', '#4F9E84', '#6E7F91'],
  posRgb: [45, 140, 160],
  negRgb: [194, 108, 149],
  diagBg: 'rgba(17, 17, 20, 0.06)',
};

const DARK_PALETTE: ThemePalette = {
  bg: '#16161B',
  fg: '#F3F2EE',
  secondary: '#B4B2AC',
  muted: '#86858E',
  border: 'rgba(243, 242, 238, 0.14)',
  primary: '#7BDCEB',
  secondaryChart: '#F0A3C6',
  tertiary: '#B8AEF5',
  warm: '#F1D98A',
  track: '#262630',
  grid: 'rgba(243, 242, 238, 0.10)',
  axis: '#A4A3AE',
  areaStart: 'rgba(123, 220, 235, 0.28)',
  areaEnd: 'rgba(184, 174, 245, 0.02)',
  donutColors: ['#7BDCEB', '#B8AEF5', '#F0A3C6', '#F1D98A', '#7AD1B3', '#9AA8B8'],
  posRgb: [123, 220, 235],
  negRgb: [240, 163, 198],
  diagBg: 'rgba(243, 242, 238, 0.08)',
};

const CHART_KIND_LABELS: Record<ChartSpec['kind'], string> = {
  line_trend: 'TIME TREND',
  ranked_bar: 'RANKED COMPARISON',
  ordered_bar: 'ORDERED SCALE',
  histogram: 'DISTRIBUTION',
  scatter: 'RELATIONSHIP',
  bar: 'CATEGORY BREAKDOWN',
  box_plot: 'BOX PLOT · SPREAD & OUTLIERS',
  correlation_heatmap: 'CORRELATION HEATMAP',
  donut: 'SHARE BREAKDOWN',
};

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 2) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > maxChars - 1 ? `${last.slice(0, maxChars - 2)}…` : `${last}…`;
  }
  return lines;
}

export function slugifyChartTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'chart'}.png`;
}

function renderChartBodySvg(
  chart: ChartSpec,
  p: ThemePalette,
  dark: boolean,
  xOff: number,
  yOff: number,
  bodyW: number
): { bodySvg: string; bodyH: number } {
  const font = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";

  if (chart.kind === 'line_trend' && chart.data.length > 0) {
    const h = 280;
    const padL = 72;
    const padR = 24;
    const padT = 20;
    const padB = 42;
    const plotW = bodyW - padL - padR;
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
        xOff + padL + (chart.data.length === 1 ? plotW / 2 : (idx / (chart.data.length - 1)) * plotW);
      const y = yOff + padT + plotH - ((d.value - minV) / range) * plotH;
      return { x, y, d };
    });

    const linePath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(yOff + padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(yOff + padT + plotH).toFixed(1)} Z`;

    const grid = nice.ticks
      .map((tickVal, i) => {
        const y = yOff + padT + plotH - ((tickVal - minV) / range) * plotH;
        return (
          `<line x1="${xOff + padL}" y1="${y.toFixed(1)}" x2="${xOff + bodyW - padR}" y2="${y.toFixed(1)}" stroke="${p.grid}" stroke-width="1" ${i === 0 ? '' : 'stroke-dasharray="3 4"'} />` +
          `<text x="${xOff + padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="11.5" fill="${p.axis}">${escXml(formatAxisCompact(tickVal, chart.isCurrencyY))}</text>`
        );
      })
      .join('');

    const dots = points
      .map(
        (pt) =>
          `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4.5" fill="${p.bg}" stroke="${p.primary}" stroke-width="2.5" />` +
          `<text x="${pt.x.toFixed(1)}" y="${yOff + h - 12}" text-anchor="middle" font-family="${font}" font-size="11.5" fill="${p.axis}">${escXml(pt.d.label)}</text>`
      )
      .join('');

    const bodySvg = `
      <defs>
        <linearGradient id="pngArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${p.areaStart}" />
          <stop offset="100%" stop-color="${p.areaEnd}" />
        </linearGradient>
        <linearGradient id="pngStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${p.primary}" />
          <stop offset="55%" stop-color="${p.tertiary}" />
          <stop offset="100%" stop-color="${p.secondaryChart}" />
        </linearGradient>
      </defs>
      ${grid}
      <path d="${areaPath}" fill="url(#pngArea)" />
      <path d="${linePath}" fill="none" stroke="url(#pngStroke)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}
    `;
    return { bodySvg, bodyH: h };
  }

  if (chart.kind === 'ranked_bar' && chart.data.length > 0) {
    const maxVal = Math.max(...chart.data.map((d) => d.value), 1);
    const rowH = 44;
    const h = chart.data.length * rowH + 8;
    const bars = chart.data
      .map((item, idx) => {
        const y = yOff + idx * rowH;
        const pct = Math.max(0.04, item.value / maxVal);
        const barW = pct * bodyW;
        const color =
          idx === 0
            ? p.primary
            : idx === 1
              ? p.tertiary
              : idx === 2
                ? p.secondaryChart
                : p.warm;
        const valText = formatMeasure(item.value, { isCurrency: chart.isCurrencyY, compact: true });
        return `
          <text x="${xOff}" y="${y + 14}" font-family="${font}" font-size="13.5" font-weight="${idx === 0 ? '600' : '400'}" fill="${idx === 0 ? p.fg : p.secondary}">${escXml(item.label.slice(0, 44))}</text>
          <text x="${xOff + bodyW}" y="${y + 14}" text-anchor="end" font-family="${font}" font-size="13.5" font-weight="500" fill="${p.fg}">${escXml(valText)}</text>
          <rect x="${xOff}" y="${y + 22}" width="${bodyW}" height="12" rx="6" fill="${p.track}" />
          <rect x="${xOff}" y="${y + 22}" width="${barW.toFixed(1)}" height="12" rx="6" fill="${color}" />
        `;
      })
      .join('');
    return { bodySvg: bars, bodyH: h };
  }

  if (chart.kind === 'box_plot' && chart.boxPlot) {
    const bp = chart.boxPlot;
    const h = 230;
    const padL = 28;
    const padR = 28;
    const plotW = bodyW - padL - padR;
    const minAll = Math.min(bp.min, bp.whiskerLow);
    const maxAll = Math.max(bp.max, bp.whiskerHigh);
    const nice = computeNiceTicks(minAll, maxAll, 4, minAll >= 0);
    const lo = nice.min;
    const hi = nice.max > lo ? nice.max : lo + 1;
    const scaleX = (v: number) => xOff + padL + ((v - lo) / (hi - lo)) * plotW;

    const cy = yOff + 102;
    const boxH = 56;
    const xWL = scaleX(bp.whiskerLow);
    const xQ1 = scaleX(bp.q1);
    const xMed = scaleX(bp.median);
    const xQ3 = scaleX(bp.q3);
    const xWH = scaleX(bp.whiskerHigh);
    const axisY = yOff + 178;

    const isCurr = chart.isCurrencyY ?? chart.isCurrencyX;
    const fmt = (v: number) =>
      formatMeasure(v, { isCurrency: isCurr, isPercentage: chart.isPercentageY, compact: true });

    const ticksSvg = nice.ticks
      .map((tv) => {
        const tx = scaleX(tv);
        return `
          <line x1="${tx.toFixed(1)}" y1="${yOff + 24}" x2="${tx.toFixed(1)}" y2="${axisY}" stroke="${p.grid}" stroke-dasharray="3 4" />
          <text x="${tx.toFixed(1)}" y="${axisY + 20}" text-anchor="middle" font-family="${font}" font-size="11.5" fill="${p.axis}">${escXml(formatAxisCompact(tv, isCurr))}</text>
        `;
      })
      .join('');

    const outliersSvg = bp.outliers
      .map((ov, idx) => {
        const ox = scaleX(ov);
        const jitter = ((idx % 5) - 2) * 4.5;
        return `<circle cx="${ox.toFixed(1)}" cy="${(cy + jitter).toFixed(1)}" r="4.2" fill="${p.secondaryChart}" fill-opacity="0.85" stroke="${p.bg}" stroke-width="1" />`;
      })
      .join('');

    const medLabelX = Math.min(xOff + bodyW - padR - 56, Math.max(xOff + padL + 56, xMed));
    const quartileLabelsSvg =
      xQ3 - xQ1 < 104
        ? `<text x="${xOff + padL}" y="${cy + boxH / 2 + 22}" text-anchor="start" font-family="${font}" font-size="11" fill="${p.secondary}">Q1 ${escXml(fmt(bp.q1))} · Q3 ${escXml(fmt(bp.q3))}</text>`
        : `<text x="${xQ1.toFixed(1)}" y="${cy + boxH / 2 + 22}" text-anchor="middle" font-family="${font}" font-size="11" fill="${p.secondary}">Q1 ${escXml(fmt(bp.q1))}</text>
           <text x="${xQ3.toFixed(1)}" y="${cy + boxH / 2 + 22}" text-anchor="middle" font-family="${font}" font-size="11" fill="${p.secondary}">Q3 ${escXml(fmt(bp.q3))}</text>`;

    const bodySvg = `
      ${ticksSvg}
      <line x1="${xOff + padL}" y1="${axisY}" x2="${xOff + bodyW - padR}" y2="${axisY}" stroke="${p.grid}" stroke-width="1.2" />
      <line x1="${xWL.toFixed(1)}" y1="${cy}" x2="${xWH.toFixed(1)}" y2="${cy}" stroke="${p.primary}" stroke-width="2.2" />
      <line x1="${xWL.toFixed(1)}" y1="${cy - 18}" x2="${xWL.toFixed(1)}" y2="${cy + 18}" stroke="${p.primary}" stroke-width="2.2" stroke-linecap="round" />
      <line x1="${xWH.toFixed(1)}" y1="${cy - 18}" x2="${xWH.toFixed(1)}" y2="${cy + 18}" stroke="${p.primary}" stroke-width="2.2" stroke-linecap="round" />
      <rect x="${xQ1.toFixed(1)}" y="${cy - boxH / 2}" width="${Math.max(4, xQ3 - xQ1).toFixed(1)}" height="${boxH}" rx="7" fill="${p.primary}" fill-opacity="${dark ? '0.28' : '0.22'}" stroke="${p.primary}" stroke-width="2.4" />
      <line x1="${xMed.toFixed(1)}" y1="${cy - boxH / 2}" x2="${xMed.toFixed(1)}" y2="${cy + boxH / 2}" stroke="${p.fg}" stroke-width="3" stroke-linecap="round" />
      ${outliersSvg}
      <text x="${medLabelX.toFixed(1)}" y="${cy - boxH / 2 - 14}" text-anchor="middle" font-family="${font}" font-size="12" font-weight="600" fill="${p.fg}">Median ${escXml(fmt(bp.median))}</text>
      ${quartileLabelsSvg}
    `;
    return { bodySvg, bodyH: h };
  }

  if (chart.kind === 'correlation_heatmap' && chart.heatmap) {
    const hm = chart.heatmap;
    const n = hm.labels.length;
    const labelColW = 128;
    const topHeaderH = 44;
    const cellGap = 4;
    const maxGridW = bodyW - labelColW - 12;
    const cellSize = Math.min(72, Math.floor((maxGridW - cellGap * (n - 1)) / n));
    const gridW = n * cellSize + (n - 1) * cellGap;
    const startX = xOff + labelColW + Math.max(0, (maxGridW - gridW) / 2);
    const startY = yOff + topHeaderH;
    const h = topHeaderH + gridW + 34;

    const [pr, pg, pb] = p.posRgb;
    const [nr, ng, nb] = p.negRgb;

    const colHeaders = hm.shortLabels
      .map((lbl, j) => {
        const cx = startX + j * (cellSize + cellGap) + cellSize / 2;
        return `<text x="${cx.toFixed(1)}" y="${startY - 12}" text-anchor="middle" font-family="${font}" font-size="11" fill="${p.axis}">${escXml(lbl)}</text>`;
      })
      .join('');

    const rowsSvg = hm.matrix
      .map((row, i) => {
        const cy = startY + i * (cellSize + cellGap);
        const rowLabel = `<text x="${startX - 12}" y="${(cy + cellSize / 2 + 4).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="11.5" fill="${p.secondary}">${escXml(hm.shortLabels[i])}</text>`;
        const cells = row
          .map((val, j) => {
            const cx = startX + j * (cellSize + cellGap);
            const isDiag = i === j;
            const absR = Math.abs(val);
            const alpha = isDiag ? 1 : 0.12 + absR * 0.74;
            const fill = isDiag
              ? p.diagBg
              : val >= 0
                ? `rgba(${pr}, ${pg}, ${pb}, ${alpha.toFixed(2)})`
                : `rgba(${nr}, ${ng}, ${nb}, ${alpha.toFixed(2)})`;
            const textColor = isDiag
              ? p.muted
              : absR >= 0.56
                ? dark
                  ? '#111114'
                  : '#FFFFFF'
                : p.fg;
            const labelVal = isDiag ? '1.00' : `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
            return `
              <rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cellSize}" height="${cellSize}" rx="7" fill="${fill}" />
              <text x="${(cx + cellSize / 2).toFixed(1)}" y="${(cy + cellSize / 2 + 4.5).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="${cellSize < 52 ? '10.5' : '12'}" font-weight="${absR >= 0.45 && !isDiag ? '600' : '400'}" fill="${textColor}">${labelVal}</text>
            `;
          })
          .join('');
        return rowLabel + cells;
      })
      .join('');

    const legendY = startY + gridW + 22;
    const legendSvg = `
      <rect x="${startX}" y="${legendY - 9}" width="12" height="12" rx="3" fill="rgba(${nr},${ng},${nb},0.78)" />
      <text x="${startX + 18}" y="${legendY + 1}" font-family="${font}" font-size="11" fill="${p.muted}">−1.00 Opposite</text>
      <rect x="${startX + 126}" y="${legendY - 9}" width="12" height="12" rx="3" fill="${p.diagBg}" />
      <text x="${startX + 144}" y="${legendY + 1}" font-family="${font}" font-size="11" fill="${p.muted}">0.00 Neutral</text>
      <rect x="${startX + 238}" y="${legendY - 9}" width="12" height="12" rx="3" fill="rgba(${pr},${pg},${pb},0.78)" />
      <text x="${startX + 256}" y="${legendY + 1}" font-family="${font}" font-size="11" fill="${p.muted}">+1.00 Together</text>
    `;

    return { bodySvg: colHeaders + rowsSvg + legendSvg, bodyH: h };
  }

  if (chart.kind === 'donut' && chart.data.length > 0) {
    const h = 260;
    const total = chart.donutTotal ?? chart.data.reduce((s, d) => s + d.value, 0);
    const cx = xOff + 145;
    const cy = yOff + 130;
    const radius = 92;
    const strokeW = 30;
    const circumference = 2 * Math.PI * radius;

    let offset = 0;
    const arcs = chart.data
      .map((d, idx) => {
        const frac = total > 0 ? d.value / total : 0;
        const dash = frac * circumference;
        const gap = Math.max(0, circumference - dash);
        const color = p.donutColors[idx % p.donutColors.length];
        const seg = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
        offset += dash;
        return seg;
      })
      .join('');

    const legendX = xOff + 295;
    const legendStartY = yOff + Math.max(24, (h - chart.data.length * 36) / 2);
    const legend = chart.data
      .map((d, idx) => {
        const ly = legendStartY + idx * 36;
        const color = p.donutColors[idx % p.donutColors.length];
        const pct = total > 0 ? ((d.value / total) * 100).toFixed(1) : '0.0';
        return `
          <rect x="${legendX}" y="${ly}" width="12" height="12" rx="3" fill="${color}" />
          <text x="${legendX + 20}" y="${ly + 11}" font-family="${font}" font-size="13.5" font-weight="${idx === 0 ? '600' : '400'}" fill="${p.fg}">${escXml(d.label.slice(0, 26))}</text>
          <text x="${xOff + bodyW}" y="${ly + 11}" text-anchor="end" font-family="${font}" font-size="13" fill="${p.secondary}">${escXml(pct)}% (${escXml(formatIndianNumber(d.value))})</text>
        `;
      })
      .join('');

    const noun = chart.entityNoun ?? 'total';
    const centerText = `
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="${font}" font-size="26" font-weight="500" fill="${p.fg}">${escXml(formatIndianNumber(total))}</text>
      <text x="${cx}" y="${cy + 24}" text-anchor="middle" font-family="${font}" font-size="11.5" fill="${p.muted}">${escXml(noun)}</text>
    `;

    return { bodySvg: arcs + centerText + legend, bodyH: h };
  }

  if (chart.kind === 'scatter' && chart.data.length > 0) {
    const h = 270;
    const padL = 66;
    const padR = 22;
    const padT = 18;
    const padB = 38;
    const plotW = bodyW - padL - padR;
    const plotH = h - padT - padB;

    const xs = chart.data.map((d) => d.x ?? 0);
    const ys = chart.data.map((d) => d.y ?? 0);
    const niceX = computeNiceTicks(Math.min(...xs), Math.max(...xs), 3, false);
    const niceY = computeNiceTicks(Math.min(...ys), Math.max(...ys), 3, false);
    const rx = niceX.max - niceX.min || 1;
    const ry = niceY.max - niceY.min || 1;

    const dots = chart.data
      .map((d) => {
        const cx = xOff + padL + (((d.x ?? 0) - niceX.min) / rx) * plotW;
        const cy = yOff + padT + plotH - (((d.y ?? 0) - niceY.min) / ry) * plotH;
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.2" fill="${p.primary}" fill-opacity="0.72" />`;
      })
      .join('');

    const bodySvg = `
      <line x1="${xOff + padL}" y1="${yOff + padT + plotH}" x2="${xOff + bodyW - padR}" y2="${yOff + padT + plotH}" stroke="${p.grid}" stroke-width="1.2" />
      <line x1="${xOff + padL}" y1="${yOff + padT}" x2="${xOff + padL}" y2="${yOff + padT + plotH}" stroke="${p.grid}" stroke-width="1.2" />
      <text x="${xOff + padL - 10}" y="${yOff + padT + 8}" text-anchor="end" font-family="${font}" font-size="11" fill="${p.axis}">${escXml(formatAxisCompact(niceY.max, chart.isCurrencyY))}</text>
      <text x="${xOff + padL - 10}" y="${yOff + padT + plotH}" text-anchor="end" font-family="${font}" font-size="11" fill="${p.axis}">${escXml(formatAxisCompact(niceY.min, chart.isCurrencyY))}</text>
      <text x="${xOff + padL}" y="${yOff + h - 10}" text-anchor="start" font-family="${font}" font-size="11" fill="${p.axis}">${escXml(formatAxisCompact(niceX.min, chart.isCurrencyX))}</text>
      <text x="${xOff + bodyW - padR}" y="${yOff + h - 10}" text-anchor="end" font-family="${font}" font-size="11" fill="${p.axis}">${escXml(formatAxisCompact(niceX.max, chart.isCurrencyX))}</text>
      ${dots}
    `;
    return { bodySvg, bodyH: h };
  }

  // Default: vertical bars (bar, ordered_bar, histogram)
  const h = 276;
  const padL = 52;
  const padR = 16;
  const padT = 26;
  const padB = 46;
  const plotW = bodyW - padL - padR;
  const plotH = h - padT - padB;
  const rawMax = Math.max(...chart.data.map((d) => d.value), 1);
  const nice = computeNiceTicks(0, rawMax, 3, true);
  const maxV = nice.max || 1;
  const gap = chart.data.length <= 6 ? 16 : 10;
  const barW = Math.max(18, (plotW - gap * Math.max(0, chart.data.length - 1)) / Math.max(1, chart.data.length));
  const maxIdx = chart.data.reduce((best, d, i) => (d.value > chart.data[best].value ? i : best), 0);

  const grid = nice.ticks
    .map((tv, i) => {
      const y = yOff + padT + plotH - (tv / maxV) * plotH;
      return `
        <line x1="${xOff + padL}" y1="${y.toFixed(1)}" x2="${xOff + bodyW - padR}" y2="${y.toFixed(1)}" stroke="${p.grid}" stroke-width="1" ${i === 0 ? '' : 'stroke-dasharray="3 4"'} />
        <text x="${xOff + padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="11" fill="${p.axis}">${escXml(formatIndianNumber(tv))}</text>
      `;
    })
    .join('');

  const bars = chart.data
    .map((d, idx) => {
      const x = xOff + padL + idx * (barW + gap);
      const bh = d.value > 0 ? Math.max(4, (d.value / maxV) * plotH) : 0;
      const y = yOff + padT + plotH - bh;
      const isPeak = idx === maxIdx;
      const tickLabel = d.shortLabel ?? (d.label.length > 14 ? `${d.label.slice(0, 13)}…` : d.label);
      return `
        ${bh > 0 ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="5" fill="${isPeak ? p.primary : p.tertiary}" />` : ''}
        <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(yOff + padT - 6, y - 7).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="11" font-weight="${isPeak ? '600' : '400'}" fill="${isPeak ? p.fg : p.axis}">${escXml(formatIndianNumber(d.value))}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${yOff + h - 16}" text-anchor="middle" font-family="${font}" font-size="11" fill="${p.axis}">${escXml(tickLabel)}</text>
      `;
    })
    .join('');

  return { bodySvg: grid + bars, bodyH: h };
}

export function buildStandaloneChartSvg(
  chart: ChartSpec,
  options: { dark: boolean; takeaway?: string }
): { svg: string; width: number; height: number } {
  const palette = options.dark ? DARK_PALETTE : LIGHT_PALETTE;
  const width = 900;
  const padX = 48;
  const bodyW = width - padX * 2;
  const fontSans = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
  const fontSerif = "'Playfair Display', Georgia, 'Times New Roman', serif";

  const kickerY = 44;
  const titleY = 82;
  const subLines = wrapTextLines(chart.subtitle, 82, 2);
  const subStartY = 108;
  const chartStartY = subStartY + subLines.length * 20 + 18;

  const { bodySvg, bodyH } = renderChartBodySvg(chart, palette, options.dark, padX, chartStartY, bodyW);

  const takeawayText = options.takeaway ?? buildChartTakeaway(chart);
  const takeawayLines = wrapTextLines(takeawayText, 82, 2);
  const dividerY = chartStartY + bodyH + 22;
  const takeawayStartY = dividerY + 26;
  const footerY = takeawayStartY + takeawayLines.length * 21 + 18;
  const height = footerY + 28;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect x="0" y="0" width="${width}" height="${height}" fill="${palette.bg}" />
    <text x="${padX}" y="${kickerY}" font-family="${fontSans}" font-size="11" font-weight="600" letter-spacing="1.4" fill="${palette.muted}">${escXml(CHART_KIND_LABELS[chart.kind])}</text>
    <text x="${padX}" y="${titleY}" font-family="${fontSerif}" font-size="30" fill="${palette.fg}">${escXml(chart.title)}</text>
    ${subLines
      .map(
        (line, i) =>
          `<text x="${padX}" y="${subStartY + i * 20}" font-family="${fontSans}" font-size="14" fill="${palette.secondary}">${escXml(line)}</text>`
      )
      .join('')}
    ${bodySvg}
    <line x1="${padX}" y1="${dividerY}" x2="${width - padX}" y2="${dividerY}" stroke="${palette.border}" stroke-width="1" />
    ${takeawayLines
      .map(
        (line, i) =>
          `<text x="${padX}" y="${takeawayStartY + i * 21}" font-family="${fontSans}" font-size="14" font-weight="500" fill="${palette.fg}">${escXml(line)}</text>`
      )
      .join('')}
    <text x="${padX}" y="${footerY}" font-family="${fontSans}" font-size="11.5" fill="${palette.muted}">${escXml(chart.basis)}</text>
    <text x="${width - padX}" y="${footerY}" text-anchor="end" font-family="${fontSans}" font-size="11.5" fill="${palette.muted}">Made with AutoAnalyst — autooanalyst.vercel.app</text>
  </svg>`;

  return { svg, width, height };
}

/**
 * Renders any AutoAnalyst chart to a crisp 2x resolution PNG with the active theme's background,
 * chart title, graphic, takeaway, and footer, then triggers a browser file download.
 */
export async function downloadChartAsPng(
  chart: ChartSpec,
  options: { dark: boolean; takeaway?: string }
): Promise<string> {
  const filename = slugifyChartTitle(chart.title);
  const { svg, width, height } = buildStandaloneChartSvg(chart, options);

  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not rasterise chart image.'));
      el.src = svgUrl;
    });

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.fillStyle = options.dark ? DARK_PALETTE.bg : LIGHT_PALETTE.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    );

    if (!pngBlob) {
      throw new Error('Could not encode PNG blob.');
    }

    triggerDownload(pngBlob, filename);
    return filename;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
