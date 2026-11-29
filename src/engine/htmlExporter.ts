import {
  buildChartTakeaway,
  DEFAULT_SECTION_VISIBILITY,
  getSeriousAnomalyAlerts,
  selectExecutiveCharts,
} from './dashboardPrefs';
import type { DashboardPreferences, DashboardStyle } from './dashboardPrefs';
import { computeNiceTicks, formatAxisCompact, formatIndianNumber, formatMeasure } from './formatters';
import type { AnalysisReport, ChartSpec } from './types';
import { formatMobileSamplingNotice } from './uploadLimits';

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCleanedCsv(report: AnalysisReport): string {
  const headers = report.columns.map((c) => c.name);
  const colCount = headers.length;
  const rows = report.cleanedRows;
  const lines = new Array<string>(rows.length + 1);
  lines[0] = headers.map(escapeCsvCell).join(',');
  const cells = new Array<string>(colCount);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (let c = 0; c < colCount; c++) {
      cells[c] = escapeCsvCell(row[headers[c]]);
    }
    lines[i + 1] = cells.join(',');
  }
  return lines.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMiniSvgChartLight(chart: ChartSpec, maxWidth = 540): string {
  const w = 540;
  const h = 200;
  const padL = 56;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  if (chart.data.length === 0) return '';

  if (chart.kind === 'line_trend') {
    const vals = chart.data.map((d) => d.value);
    const nice = computeNiceTicks(Math.min(...vals), Math.max(...vals, 1), 3, true);
    const minV = nice.min;
    const maxV = nice.max;
    const range = maxV - minV || 1;
    const pts = chart.data.map((d, idx) => {
      const x = padL + (chart.data.length === 1 ? plotW / 2 : (idx / (chart.data.length - 1)) * plotW);
      const y = padT + plotH - ((d.value - minV) / range) * plotH;
      return { x, y, label: d.label, val: d.value };
    });
    const grid = nice.ticks
      .map((tickVal, i) => {
        const y = padT + plotH - ((tickVal - minV) / range) * plotH;
        const tickLabel = formatAxisCompact(tickVal, chart.isCurrencyY);
        return (
          `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="#DFDFDF" ${i === 0 ? '' : 'stroke-dasharray="2 4"'} />` +
          `<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#595959">${escapeHtml(tickLabel)}</text>`
        );
      })
      .join('');
    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const dots = pts
      .map(
        (p) =>
          `<rect x="${(p.x - 3.5).toFixed(1)}" y="${(p.y - 3.5).toFixed(1)}" width="7" height="7" fill="#FEFEFE" stroke="#111111" stroke-width="2" />` +
          `<text x="${p.x.toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="#595959">${escapeHtml(p.label)}</text>`
      )
      .join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${maxWidth}px;height:auto;display:block;">
      ${grid}
      <polyline fill="none" stroke="#111111" stroke-width="2" points="${polyline}" />
      ${dots}
    </svg>`;
  }

  if (chart.kind === 'ranked_bar') {
    const maxV = Math.max(...chart.data.map((d) => d.value), 1);
    const rowH = 26;
    const svgH = Math.max(120, chart.data.length * rowH + 20);
    const bars = chart.data
      .map((d, idx) => {
        const y = 10 + idx * rowH;
        const barW = Math.max(4, (d.value / maxV) * 280);
        const valStr = formatMeasure(d.value, { isCurrency: chart.isCurrencyY, compact: true });
        return `<text x="132" y="${y + 15}" text-anchor="end" font-size="11" fill="#525252">${escapeHtml(d.label.slice(0, 18))}</text>
          <rect x="142" y="${y + 4}" width="${barW.toFixed(1)}" height="14" rx="0" fill="${idx === 0 ? '#111111' : '#737373'}" />
          <text x="${(148 + barW).toFixed(1)}" y="${y + 15}" font-size="11" fill="#111111">${escapeHtml(valStr)}</text>`;
      })
      .join('');
    return `<svg viewBox="0 0 ${w} ${svgH}" width="100%" style="max-width:${maxWidth}px;height:auto;display:block;">${bars}</svg>`;
  }

  if (chart.kind === 'box_plot' && chart.boxPlot) {
    const bp = chart.boxPlot;
    const bpH = 165;
    const bpPadL = 24;
    const bpPadR = 24;
    const bpPlotW = w - bpPadL - bpPadR;
    const minAll = Math.min(bp.min, bp.whiskerLow);
    const maxAll = Math.max(bp.max, bp.whiskerHigh);
    const nice = computeNiceTicks(minAll, maxAll, 4, minAll >= 0);
    const lo = nice.min;
    const hi = nice.max > lo ? nice.max : lo + 1;
    const sx = (v: number) => bpPadL + ((v - lo) / (hi - lo)) * bpPlotW;
    const cy = 72;
    const boxH = 38;
    const xWL = sx(bp.whiskerLow);
    const xQ1 = sx(bp.q1);
    const xMed = sx(bp.median);
    const xQ3 = sx(bp.q3);
    const xWH = sx(bp.whiskerHigh);
    const axisY = 128;
    const isCurr = chart.isCurrencyY ?? chart.isCurrencyX;

    const ticks = nice.ticks
      .map((tv) => {
        const tx = sx(tv);
        return (
          `<line x1="${tx.toFixed(1)}" y1="20" x2="${tx.toFixed(1)}" y2="${axisY}" stroke="#E4E4E7" stroke-dasharray="2 4" />` +
          `<text x="${tx.toFixed(1)}" y="${axisY + 16}" text-anchor="middle" font-size="9.5" fill="#595959">${escapeHtml(formatAxisCompact(tv, isCurr))}</text>`
        );
      })
      .join('');
    const dots = bp.outliers
      .map((ov, idx) => {
        const ox = sx(ov);
        const jitter = ((idx % 5) - 2) * 3.5;
        return `<circle cx="${ox.toFixed(1)}" cy="${(cy + jitter).toFixed(1)}" r="3.2" fill="#C26C95" fill-opacity="0.85" />`;
      })
      .join('');
    const medStr = formatMeasure(bp.median, {
      isCurrency: isCurr,
      isPercentage: chart.isPercentageY,
      compact: true,
    });
    return `<svg viewBox="0 0 ${w} ${bpH}" width="100%" style="max-width:${maxWidth}px;height:auto;display:block;">
      ${ticks}
      <line x1="${bpPadL}" y1="${axisY}" x2="${w - bpPadR}" y2="${axisY}" stroke="#D4D4D8" />
      <line x1="${xWL.toFixed(1)}" y1="${cy}" x2="${xWH.toFixed(1)}" y2="${cy}" stroke="#2D8CA0" stroke-width="2" />
      <line x1="${xWL.toFixed(1)}" y1="${cy - 12}" x2="${xWL.toFixed(1)}" y2="${cy + 12}" stroke="#2D8CA0" stroke-width="2" />
      <line x1="${xWH.toFixed(1)}" y1="${cy - 12}" x2="${xWH.toFixed(1)}" y2="${cy + 12}" stroke="#2D8CA0" stroke-width="2" />
      <rect x="${xQ1.toFixed(1)}" y="${cy - boxH / 2}" width="${Math.max(4, xQ3 - xQ1).toFixed(1)}" height="${boxH}" rx="4" fill="rgba(45,140,160,0.22)" stroke="#2D8CA0" stroke-width="2" />
      <line x1="${xMed.toFixed(1)}" y1="${cy - boxH / 2}" x2="${xMed.toFixed(1)}" y2="${cy + boxH / 2}" stroke="#111111" stroke-width="2.5" />
      ${dots}
      <text x="${xMed.toFixed(1)}" y="${cy - boxH / 2 - 8}" text-anchor="middle" font-size="10" font-weight="600" fill="#111111">Median ${escapeHtml(medStr)}</text>
    </svg>`;
  }

  if (chart.kind === 'correlation_heatmap' && chart.heatmap) {
    const hm = chart.heatmap;
    const n = hm.labels.length;
    const labelW = 104;
    const topH = 34;
    const gap = 3;
    const cell = Math.min(54, Math.floor((w - labelW - 12 - gap * (n - 1)) / n));
    const gridW = n * cell + (n - 1) * gap;
    const svgH = topH + gridW + 14;

    const colHeaders = hm.shortLabels
      .map((lbl, j) => {
        const cx = labelW + j * (cell + gap) + cell / 2;
        return `<text x="${cx.toFixed(1)}" y="${topH - 8}" text-anchor="middle" font-size="9.5" fill="#595959">${escapeHtml(lbl)}</text>`;
      })
      .join('');

    const cellsSvg = hm.matrix
      .map((row, i) => {
        const cy = topH + i * (cell + gap);
        const rLabel = `<text x="${labelW - 8}" y="${(cy + cell / 2 + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#525252">${escapeHtml(hm.shortLabels[i])}</text>`;
        const cols = row
          .map((val, j) => {
            const cx = labelW + j * (cell + gap);
            const isDiag = i === j;
            const absR = Math.abs(val);
            const alpha = isDiag ? 1 : 0.12 + absR * 0.72;
            const fill = isDiag
              ? '#EAEAEF'
              : val >= 0
                ? `rgba(45,140,160,${alpha.toFixed(2)})`
                : `rgba(194,108,149,${alpha.toFixed(2)})`;
            const fg = isDiag ? '#71717A' : absR >= 0.56 ? '#FFFFFF' : '#111114';
            const txt = isDiag ? '1.00' : `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
            return (
              `<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cell}" height="${cell}" rx="4" fill="${fill}" />` +
              `<text x="${(cx + cell / 2).toFixed(1)}" y="${(cy + cell / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="${fg}">${txt}</text>`
            );
          })
          .join('');
        return rLabel + cols;
      })
      .join('');

    return `<svg viewBox="0 0 ${w} ${svgH}" width="100%" style="max-width:${maxWidth}px;height:auto;display:block;">${colHeaders}${cellsSvg}</svg>`;
  }

  if (chart.kind === 'donut' && chart.data.length > 0) {
    const donutH = 196;
    const total = chart.donutTotal ?? chart.data.reduce((s, d) => s + d.value, 0);
    const cx = 104;
    const cy = 98;
    const r = 68;
    const sw = 22;
    const circ = 2 * Math.PI * r;
    const colors = ['#2D8CA0', '#7E72B8', '#C26C95', '#C59B42', '#4F9E84', '#6E7F91'];
    let offset = 0;
    const arcs = chart.data
      .map((d, idx) => {
        const frac = total > 0 ? d.value / total : 0;
        const dash = frac * circ;
        const gap = Math.max(0, circ - dash);
        const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${colors[idx % colors.length]}" stroke-width="${sw}" stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
        offset += dash;
        return seg;
      })
      .join('');
    const legendStartY = Math.max(18, (donutH - chart.data.length * 26) / 2);
    const legend = chart.data
      .map((d, idx) => {
        const ly = legendStartY + idx * 26;
        const pct = total > 0 ? ((d.value / total) * 100).toFixed(1) : '0.0';
        return (
          `<rect x="218" y="${ly}" width="10" height="10" rx="2" fill="${colors[idx % colors.length]}" />` +
          `<text x="234" y="${ly + 9}" font-size="11" fill="#111111">${escapeHtml(d.label.slice(0, 22))}</text>` +
          `<text x="${w - 10}" y="${ly + 9}" text-anchor="end" font-size="11" fill="#525252">${pct}% (${escapeHtml(formatIndianNumber(d.value))})</text>`
        );
      })
      .join('');
    return `<svg viewBox="0 0 ${w} ${donutH}" width="100%" style="max-width:${maxWidth}px;height:auto;display:block;">
      ${arcs}
      <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="18" font-weight="600" fill="#111111">${escapeHtml(formatIndianNumber(total))}</text>
      <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="9.5" fill="#666666">${escapeHtml(chart.entityNoun ?? 'total')}</text>
      ${legend}
    </svg>`;
  }

  if (chart.kind === 'scatter') {
    const xs = chart.data.map((d) => d.x ?? 0);
    const ys = chart.data.map((d) => d.y ?? 0);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const rx = maxX - minX || 1;
    const ry = maxY - minY || 1;
    const dots = chart.data
      .map((d) => {
        const cx = padL + (((d.x ?? 0) - minX) / rx) * plotW;
        const cy = padT + plotH - (((d.y ?? 0) - minY) / ry) * plotH;
        return `<rect x="${(cx - 3).toFixed(1)}" y="${(cy - 3).toFixed(1)}" width="6" height="6" fill="#111111" fill-opacity="0.55" />`;
      })
      .join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${maxWidth}px;height:auto;display:block;">
      <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#DFDFDF" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#DFDFDF" />
      ${dots}
      <text x="${padL + plotW / 2}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#595959">${escapeHtml(chart.xLabel)}</text>
    </svg>`;
  }

  const nice = computeNiceTicks(0, Math.max(...chart.data.map((d) => d.value), 1), 3, true);
  const maxV = nice.max || 1;
  const barGap = 10;
  const barW = Math.max(16, (plotW - barGap * (chart.data.length - 1)) / chart.data.length);
  const maxIdx = chart.data.reduce(
    (best, d, i) => (d.value > chart.data[best].value ? i : best),
    0
  );
  const bars = chart.data
    .map((d, idx) => {
      const x = padL + idx * (barW + barGap);
      const bh = Math.max(2, (d.value / maxV) * plotH);
      const y = padT + plotH - bh;
      const tickLabel = d.shortLabel ?? (d.label.length > 13 ? `${d.label.slice(0, 12)}…` : d.label);
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="0" fill="${idx === maxIdx ? '#111111' : '#666666'}" />
        <text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="9.5" fill="#595959">${escapeHtml(tickLabel)}</text>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${maxWidth}px;height:auto;display:block;">
    <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#DFDFDF" />
    ${bars}
  </svg>`;
}

const STYLE_REPORT_TITLES: Record<DashboardStyle, string> = {
  executive: 'AutoAnalyst Executive Report',
  analyst: 'AutoAnalyst Full Analyst Report',
  visual: 'AutoAnalyst Visual Report',
  present: 'AutoAnalyst Presentation Deck',
  compact: 'AutoAnalyst Compact Data Report',
};

export function buildPrintableHtmlReport(
  report: AnalysisReport,
  prefs?: DashboardPreferences
): string {
  const style: DashboardStyle = prefs?.style ?? 'analyst';
  const sections = prefs?.sections ?? DEFAULT_SECTION_VISIBILITY;

  const isExecutive = style === 'executive';
  const isVisual = style === 'visual';
  const isCompact = style === 'compact';
  const isPresent = style === 'present';

  const seriousAlerts = getSeriousAnomalyAlerts(report);
  const visibleInsights = isExecutive ? report.insights.slice(0, 3) : report.insights;
  const visibleCharts = isExecutive ? selectExecutiveCharts(report.charts) : report.charts;
  const leadInsight = report.insights[0] ?? null;

  let sectionCounter = 0;
  const nextSectionTitle = (title: string) => {
    sectionCounter += 1;
    const prefix = sectionCounter < 10 ? `0${sectionCounter}` : `${sectionCounter}`;
    return `${prefix}. ${title}`;
  };

  const blocks: string[] = [];

  if (isExecutive && seriousAlerts.length > 0 && sections.alerts) {
    const count = seriousAlerts.length;
    const names = seriousAlerts.map((a) => escapeHtml(a.columnLabel)).join(', ');
    blocks.push(`
      <div class="attention-strip">
        <strong>${count} ${count === 1 ? 'thing needs' : 'things need'} attention:</strong>
        Unusual extreme entries detected in ${names}.
      </div>`);
  }

  if (report.detailSampling) {
    blocks.push(
      `<div class="sample-note">${escapeHtml(
        formatMobileSamplingNotice(report.detailSampling.totalRows, report.detailSampling.sampledRows)
      )} Exported detail rows contain this representative sample.</div>`
    );
  }

  blocks.push(`
    <section class="slide-block">
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kicker">${escapeHtml(report.primaryMetric ? report.primaryMetric.label : 'Primary Measure')}</div>
          <div class="kpi-val">${escapeHtml(report.primaryMetric ? report.primaryMetric.formattedValue : '—')}</div>
          <div class="meta">${escapeHtml(
            report.primaryMetric
              ? report.primaryMetric.formattedExactValue &&
                report.primaryMetric.formattedExactValue !== report.primaryMetric.formattedValue
                ? `Exact ${report.primaryMetric.formattedExactValue} · ${report.primaryMetric.sublabel}`
                : report.primaryMetric.sublabel
              : 'No numeric total column parsed'
          )}</div>
        </div>
        <div class="kpi-card">
          <div class="kicker">Data Health Score</div>
          <div class="kpi-val">${report.health.score}<span class="kpi-unit">/100</span></div>
          <div class="meta">${escapeHtml(report.health.label)} · ${report.health.completenessPct}% complete</div>
        </div>
        <div class="kpi-card">
          <div class="kicker">Clean Rows</div>
          <div class="kpi-val">${formatIndianNumber(report.rowCountClean)}</div>
          <div class="meta">${report.columnCount} columns · ${report.charts.length} charts</div>
        </div>
        <div class="kpi-card">
          <div class="kicker">Period / Domain</div>
          <div class="kpi-val kpi-val-sm">${escapeHtml(report.industry)}</div>
          <div class="meta">${escapeHtml(report.dateRangeLabel ?? 'No date range column')}</div>
        </div>
      </div>
      ${
        leadInsight
          ? `<div class="headline-box">
              <div class="kicker">Headline Finding · ${escapeHtml(leadInsight.categoryLabel)}</div>
              <div class="headline-title">${escapeHtml(leadInsight.headline)}</div>
              <p>${escapeHtml(leadInsight.explanation)}</p>
              <div class="meta">${escapeHtml(leadInsight.basis)}</div>
            </div>`
          : ''
      }
    </section>`);

  const renderChartsBlock = () => {
    if (!sections.charts || visibleCharts.length === 0) return '';
    if (isCompact) {
      const tables = visibleCharts
        .map(
          (ch) => `
          <div class="compact-card">
            <div class="chart-title">${escapeHtml(ch.title)}</div>
            <div class="meta">${escapeHtml(ch.basis)}</div>
            <table class="data-table">
              <thead><tr><th>${escapeHtml(ch.xLabel)}</th><th class="num">${escapeHtml(ch.yLabel)}</th></tr></thead>
              <tbody>
                ${ch.data
                  .slice(0, 10)
                  .map(
                    (d) =>
                      `<tr><td>${escapeHtml(d.label)}</td><td class="num">${escapeHtml(
                        formatMeasure(d.value, { isCurrency: ch.isCurrencyY, compact: false })
                      )}</td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
        )
        .join('');
      return `<section class="slide-block"><h2>${nextSectionTitle('Chart Summaries')}</h2><div class="grid">${tables}</div></section>`;
    }

    const cards = visibleCharts
      .map(
        (ch) => `
        <div class="chart-card">
          <div class="chart-title">${escapeHtml(ch.title)}</div>
          <div class="chart-sub">${escapeHtml(ch.subtitle)}</div>
          ${renderMiniSvgChartLight(ch, isVisual || isPresent ? 760 : 540)}
          <div class="takeaway">${escapeHtml(buildChartTakeaway(ch))}</div>
          <div class="meta">${escapeHtml(ch.basis)}</div>
        </div>`
      )
      .join('');
    const gridClass = isVisual || isPresent ? 'stack' : 'grid';
    return `<section class="slide-block"><h2>${nextSectionTitle(isExecutive ? 'Key Visuals' : 'Visual Charts')}</h2><div class="${gridClass}">${cards}</div></section>`;
  };

  const renderQuestionsBlock = () => {
    if (!sections.questions || report.managerQuestions.length === 0) return '';
    if (isCompact) {
      const rows = report.managerQuestions
        .map(
          (q) =>
            `<tr><td><strong>${escapeHtml(q.question)}</strong></td><td>${escapeHtml(q.answer)}<div class="meta">${escapeHtml(q.basis)}</div></td><td class="num"><strong>${escapeHtml(q.highlightValue)}</strong></td></tr>`
        )
        .join('');
      return `<section class="slide-block"><h2>${nextSectionTitle('Manager Questions')}</h2><table class="data-table"><thead><tr><th>Question</th><th>Answer</th><th class="num">Highlight</th></tr></thead><tbody>${rows}</tbody></table></section>`;
    }
    const questionsHtml = report.managerQuestions
      .map(
        (q) => `
        <div class="qa-card">
          <div class="qa-q">${escapeHtml(q.question)}</div>
          <div class="qa-a">${escapeHtml(q.answer)}</div>
          <div class="meta">${escapeHtml(q.basis)}</div>
        </div>`
      )
      .join('');
    return `<section class="slide-block"><h2>${nextSectionTitle('Manager Questions')}</h2><div class="grid">${questionsHtml}</div></section>`;
  };

  const renderInsightsBlock = () => {
    if (!sections.insights || visibleInsights.length === 0) return '';
    if (isCompact) {
      const rows = visibleInsights
        .map(
          (ins) =>
            `<tr><td>${escapeHtml(ins.categoryLabel)}</td><td><strong>${escapeHtml(ins.headline)}</strong><br/>${escapeHtml(ins.explanation)}</td><td>${escapeHtml(ins.basis)}</td></tr>`
        )
        .join('');
      return `<section class="slide-block"><h2>${nextSectionTitle('Key Insights')}</h2><table class="data-table"><thead><tr><th>Category</th><th>Finding</th><th>Basis</th></tr></thead><tbody>${rows}</tbody></table></section>`;
    }
    const insightsHtml = visibleInsights
      .map(
        (ins) => `
        <div class="insight-card">
          <div class="kicker">${escapeHtml(ins.categoryLabel)}</div>
          <div class="ins-title">${escapeHtml(ins.headline)}</div>
          <p>${escapeHtml(ins.explanation)}</p>
          <div class="meta">${escapeHtml(ins.basis)} · ${escapeHtml(ins.calculation)}</div>
        </div>`
      )
      .join('');
    return `<section class="slide-block"><h2>${nextSectionTitle(isExecutive ? 'Top Insights' : 'Key Insights')}</h2><div class="grid">${insightsHtml}</div></section>`;
  };

  const renderAlertsBlock = () => {
    if (!sections.alerts || report.anomalyAlerts.length === 0) return '';
    const cards = report.anomalyAlerts
      .map(
        (a) => `
        <div class="qa-card">
          <div class="qa-q">${escapeHtml(a.columnLabel)} · ${formatIndianNumber(a.count)} ${a.count === 1 ? 'alert' : 'alerts'}</div>
          <div class="qa-a">${escapeHtml(a.summary)}</div>
          <div class="meta">Typical: ${escapeHtml(a.typicalRange)} · Highest: ${escapeHtml(a.highestValue)}</div>
        </div>`
      )
      .join('');
    return `<section class="slide-block"><h2>${nextSectionTitle('Anomaly Alerts')}</h2><div class="grid">${cards}</div></section>`;
  };

  const renderCorrelationsBlock = () => {
    if (isExecutive || !sections.correlations || report.topCorrelations.length === 0) return '';
    const cards = report.topCorrelations
      .map(
        (c) => `
        <div class="qa-card">
          <div class="qa-q">${escapeHtml(c.colALabel)} ↔ ${escapeHtml(c.colBLabel)} · ${escapeHtml(c.strengthLabel)}</div>
          <div class="qa-a">${escapeHtml(c.summary)}</div>
          <div class="meta">${escapeHtml(c.basis)}</div>
        </div>`
      )
      .join('');
    return `<section class="slide-block"><h2>${nextSectionTitle('Correlations')}</h2><div class="grid">${cards}</div></section>`;
  };

  const renderHealthBlock = () => {
    if (isExecutive || !sections.health) return '';
    const cleaningHtml = report.cleaningLog
      .map((c) => `<li>${escapeHtml(c.summary)} — ${escapeHtml(c.detail)}</li>`)
      .join('');
    return `<section class="slide-block">
      <h2>${nextSectionTitle('Data Health & Cleaning Summary')}</h2>
      <div class="health-box">
        <div>
          <div class="score-num">${report.health.score}/100</div>
          <div class="sub">${escapeHtml(report.health.label)} · ${report.health.completenessPct}% complete</div>
        </div>
        <div>
          <ul>${cleaningHtml || '<li>No cleaning adjustments were required.</li>'}</ul>
        </div>
      </div>
    </section>`;
  };

  const renderColumnExplorerBlock = () => {
    if (isExecutive || isVisual || !sections.columnExplorer) return '';
    const rows = report.columns
      .map(
        (c) =>
          `<tr><td><strong>${escapeHtml(c.name)}</strong></td><td>${escapeHtml(c.label)}</td><td>${escapeHtml(c.skipped ? 'Skipped' : c.type)}</td><td class="num">${c.confidence}%</td><td class="num">${formatIndianNumber(c.missingCount)}</td></tr>`
      )
      .join('');
    return `<section class="slide-block"><h2>${nextSectionTitle('Column Explorer')}</h2><table class="data-table"><thead><tr><th>Column</th><th>Label</th><th>Type</th><th class="num">Confidence</th><th class="num">Missing</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  };

  const renderDataPreviewBlock = () => {
    if (isExecutive || isVisual || !sections.dataPreview || report.cleanedRows.length === 0) return '';
    const previewCols = report.columns.slice(0, 8);
    const previewRows = report.cleanedRows.slice(0, 15);
    const headerCells = previewCols.map((c) => `<th>${escapeHtml(c.name)}</th>`).join('');
    const bodyRows = previewRows
      .map(
        (row) =>
          `<tr>${previewCols
            .map((c) => {
              const v = row[c.name];
              const str = v === null || v === undefined ? 'blank' : String(v);
              const cls = typeof v === 'number' ? ' class="num"' : '';
              return `<td${cls}>${escapeHtml(str.slice(0, 42))}</td>`;
            })
            .join('')}</tr>`
      )
      .join('');
    const previewMeta = report.detailSampling
      ? `Showing first ${previewRows.length} of ${formatIndianNumber(report.cleanedRows.length)} sampled mobile rows (from ${formatIndianNumber(report.rowCountClean)} total rows · ${previewCols.length} of ${report.columns.length} columns)`
      : `Showing first ${previewRows.length} of ${formatIndianNumber(report.rowCountClean)} clean rows (${previewCols.length} of ${report.columns.length} columns)`;
    return `<section class="slide-block"><h2>${nextSectionTitle('Data Preview')}</h2><div class="meta" style="margin-bottom:10px;">${previewMeta}</div><table class="data-table"><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></section>`;
  };

  if (isVisual) {
    blocks.push(
      renderChartsBlock(),
      renderInsightsBlock(),
      renderQuestionsBlock(),
      renderAlertsBlock(),
      renderCorrelationsBlock(),
      renderHealthBlock()
    );
  } else if (isExecutive) {
    blocks.push(
      renderInsightsBlock(),
      renderQuestionsBlock(),
      renderAlertsBlock(),
      renderChartsBlock()
    );
  } else if (isCompact) {
    blocks.push(
      renderQuestionsBlock(),
      renderInsightsBlock(),
      renderAlertsBlock(),
      renderCorrelationsBlock(),
      renderChartsBlock(),
      renderHealthBlock(),
      renderColumnExplorerBlock(),
      renderDataPreviewBlock()
    );
  } else {
    blocks.push(
      renderQuestionsBlock(),
      renderInsightsBlock(),
      renderAlertsBlock(),
      renderCorrelationsBlock(),
      renderChartsBlock(),
      renderHealthBlock(),
      renderColumnExplorerBlock(),
      renderDataPreviewBlock()
    );
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(STYLE_REPORT_TITLES[style])} — ${escapeHtml(report.fileName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
      font-weight: 400;
      background: ${isPresent ? '#111114' : '#FEFEFE'};
      color: ${isPresent ? '#F7F3EA' : '#111111'};
      margin: 0;
      padding: ${isCompact ? '24px 20px' : '44px 32px'};
      line-height: ${isCompact ? '1.4' : '1.52'};
      font-variant-numeric: tabular-nums;
      font-size: ${isCompact ? '13px' : '15px'};
    }
    .container { max-width: ${isCompact ? '1120px' : '960px'}; margin: 0 auto; }
    header { padding-bottom: ${isCompact ? '16px' : '28px'}; margin-bottom: ${isCompact ? '18px' : '24px'}; border-bottom: 1px solid ${isPresent ? 'rgba(247,243,234,0.16)' : '#E4E4E7'}; display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; flex-wrap: wrap; }
    .brand { font-size: ${isCompact ? '22px' : '30px'}; font-weight: 400; letter-spacing: -0.02em; line-height: 1.08; }
    .sub { font-size: 12px; letter-spacing: 0.04em; color: ${isPresent ? '#B8B3A8' : '#666666'}; margin-top: 6px; }
    .attention-strip { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; padding: 14px 18px; border-radius: 10px; margin-bottom: 20px; font-size: 14px; }
    .sample-note { background: #1C1C1C; color: #FEFEFE; padding: 12px 18px; border-radius: 10px; font-size: 13px; margin-bottom: 20px; }
    h2 { font-size: ${isCompact ? '17px' : '24px'}; font-weight: 500; letter-spacing: -0.02em; line-height: 1.15; margin: ${isCompact ? '24px 0 10px' : '38px 0 16px'}; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: ${isCompact ? '10px' : '14px'}; margin-bottom: ${isCompact ? '16px' : '22px'}; }
    .kpi-card { padding: ${isCompact ? '12px 14px' : '18px 20px'}; border-radius: 12px; background: ${isPresent ? '#1B1B21' : '#F4F4F6'}; border: 1px solid ${isPresent ? 'rgba(247,243,234,0.12)' : '#E4E4E7'}; }
    .kpi-val { font-size: ${isCompact ? '20px' : '28px'}; font-weight: 400; letter-spacing: -0.02em; margin: 6px 0; line-height: 1.1; }
    .kpi-val-sm { font-size: ${isCompact ? '16px' : '20px'}; }
    .kpi-unit { font-size: 13px; opacity: 0.65; margin-left: 2px; }
    .headline-box { padding: ${isCompact ? '16px' : '24px 28px'}; border-radius: 14px; background: #121216; color: #F7F3EA; }
    .headline-title { font-size: ${isCompact ? '18px' : '24px'}; line-height: 1.2; margin: 8px 0 10px; }
    .headline-box p { margin: 0 0 12px; color: #C5C0B5; font-size: 14px; }
    .headline-box .kicker, .headline-box .meta { color: #9E9990; }
    .health-box { display: flex; gap: 28px; align-items: flex-start; padding: 22px; border-radius: 12px; background: ${isPresent ? '#1B1B21' : '#F4F4F6'}; }
    .score-num { font-size: 40px; font-weight: 400; letter-spacing: -0.02em; line-height: 1; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: ${isCompact ? '12px' : '16px'}; }
    .stack { display: flex; flex-direction: column; gap: 20px; }
    .qa-card, .insight-card, .chart-card, .compact-card { padding: ${isCompact ? '14px' : '22px'}; border-radius: 12px; break-inside: avoid; background: ${isPresent ? '#1B1B21' : '#F4F4F6'}; border: 1px solid ${isPresent ? 'rgba(247,243,234,0.12)' : '#E4E4E7'}; }
    .qa-q, .kicker { font-size: 11px; letter-spacing: 0.05em; text-transform: uppercase; color: ${isPresent ? '#A4A096' : '#666666'}; margin-bottom: 6px; }
    .qa-a { font-size: 16px; margin-bottom: 10px; }
    .ins-title { font-size: 19px; letter-spacing: -0.015em; line-height: 1.25; margin-bottom: 8px; }
    .insight-card p { font-size: 14px; color: ${isPresent ? '#C5C0B5' : '#525252'}; margin: 0 0 12px; }
    .chart-title { font-size: 18px; letter-spacing: -0.015em; }
    .chart-sub { font-size: 13px; color: ${isPresent ? '#B8B3A8' : '#525252'}; margin: 4px 0 14px; }
    .takeaway { margin-top: 12px; font-size: 14px; font-weight: 500; }
    .meta { font-size: 11.5px; color: ${isPresent ? '#9E9990' : '#666666'}; margin-top: 8px; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 6px; }
    .data-table th, .data-table td { text-align: left; padding: 7px 10px; border-bottom: 1px solid ${isPresent ? 'rgba(247,243,234,0.12)' : '#E4E4E7'}; vertical-align: top; }
    .data-table th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: ${isPresent ? '#A4A096' : '#666666'}; }
    .data-table .num { text-align: right; white-space: nowrap; }
    ul { padding-left: 18px; color: ${isPresent ? '#C5C0B5' : '#525252'}; font-size: 13.5px; margin: 0; }
    li { margin-bottom: 6px; }
    ${isPresent ? '.slide-block { page-break-after: always; }' : ''}
    @media print {
      body { padding: 12px; background: #FEFEFE; color: #111111; }
      .kpi-grid { grid-template-columns: repeat(4, 1fr); }
      .grid { grid-template-columns: 1fr 1fr; }
    }
  </style>
</head>
<body data-dashboard-style="${escapeHtml(style)}">
  <div class="container">
    <header>
      <div>
        <div class="brand">${escapeHtml(STYLE_REPORT_TITLES[style])}</div>
        <div class="sub">${escapeHtml(report.fileName)} · ${escapeHtml(report.industry)} · ${formatIndianNumber(report.rowCountClean)} clean ${escapeHtml(report.entityNoun)} · Health ${report.health.score}/100${report.dateRangeLabel ? ` · ${escapeHtml(report.dateRangeLabel)}` : ''}</div>
      </div>
      <div class="sub">Style: ${escapeHtml(style.charAt(0).toUpperCase() + style.slice(1))} · Generated ${escapeHtml(report.generatedAt)}</div>
    </header>
    ${blocks.filter(Boolean).join('\n')}
  </div>
</body>
</html>`;
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadCleanedCsv(report: AnalysisReport): string {
  const csv = buildCleanedCsv(report);
  const baseName = report.fileName.replace(/\.[^.]+$/, '');
  const filename = `${baseName}_cleaned.csv`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
  return filename;
}

export function downloadHtmlReport(
  report: AnalysisReport,
  prefs?: DashboardPreferences
): string {
  const html = buildPrintableHtmlReport(report, prefs);
  const baseName = report.fileName.replace(/\.[^.]+$/, '');
  const styleSuffix = prefs ? `_${prefs.style}` : '';
  const filename = `${baseName}${styleSuffix}_report.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  triggerDownload(blob, filename);
  return filename;
}
