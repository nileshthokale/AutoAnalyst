import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { computeNiceTicks, formatAxisCompact, formatIndianNumber, formatMeasure } from './formatters';
import type { AnalysisReport, ChartSpec } from './types';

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
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of report.cleanedRows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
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

function renderMiniSvgChartLight(chart: ChartSpec): string {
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
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="#DFDFDF" ${i === 0 ? '' : 'stroke-dasharray="2 4"'} />` +
          `<text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#595959">${escapeHtml(tickLabel)}</text>`;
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
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:540px;height:auto;display:block;">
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
    return `<svg viewBox="0 0 ${w} ${svgH}" width="100%" style="max-width:540px;height:auto;display:block;">${bars}</svg>`;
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
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:540px;height:auto;display:block;">
      <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#DFDFDF" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#DFDFDF" />
      ${dots}
      <text x="${padL + plotW / 2}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#595959">${escapeHtml(chart.xLabel)}</text>
    </svg>`;
  }

  // Bar / Ordered Bar / Histogram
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

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:540px;height:auto;display:block;">
    <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#DFDFDF" />
    ${bars}
  </svg>`;
}

/**
 * Generate a clean, standalone, light-theme Swiss monochrome printable HTML report.
 */
export function buildPrintableHtmlReport(report: AnalysisReport): string {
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

  const insightsHtml = report.insights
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

  const chartsHtml = report.charts
    .map(
      (ch) => `
      <div class="chart-card">
        <div class="chart-title">${escapeHtml(ch.title)}</div>
        <div class="chart-sub">${escapeHtml(ch.subtitle)}</div>
        ${renderMiniSvgChartLight(ch)}
        <div class="meta">${escapeHtml(ch.basis)}</div>
      </div>`
    )
    .join('');

  const cleaningHtml = report.cleaningLog
    .map(
      (c) =>
        `<li>${escapeHtml(c.summary)} — ${escapeHtml(c.detail)}</li>`
    )
    .join('');

  const samplingBannerHtml = report.samplingInfo
    ? `<div class="sample-note">Large file — analysed a sample of ${formatIndianNumber(report.samplingInfo.sampledRows)} of ${formatIndianNumber(report.samplingInfo.totalRows)} rows (evenly sampled across full file).</div>`
    : '';

  const moneySummaryHtml =
    report.moneySummary.length > 0
      ? `<h2>Money Summary</h2>
    <div class="grid">${report.moneySummary
      .map(
        (m) => `
      <div class="qa-card">
        <div class="qa-q">${escapeHtml(m.label)}${m.isPrimary ? ' · Primary' : ''}</div>
        <div class="qa-a">${escapeHtml(m.formattedTotal)}</div>
        <div class="meta">Average ${escapeHtml(m.formattedMean)}</div>
      </div>`
      )
      .join('')}</div>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>AutoAnalyst Report — ${escapeHtml(report.fileName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
      font-weight: 400;
      background: #FEFEFE;
      color: #111111;
      margin: 0;
      padding: 48px 32px;
      line-height: 1.5;
      font-variant-numeric: tabular-nums;
    }
    .container { max-width: 960px; margin: 0 auto; }
    header { padding-bottom: 36px; margin-bottom: 32px; display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; }
    .brand { font-size: 32px; font-weight: 400; letter-spacing: -0.02em; line-height: 1.05; color: #111111; }
    .sub { font-size: 12px; letter-spacing: 0.05em; color: #666666; margin-top: 8px; }
    .sample-note { background: #1C1C1C; color: #FEFEFE; padding: 14px 20px; font-size: 14px; margin-bottom: 24px; }
    h2 { font-size: 28px; font-weight: 400; letter-spacing: -0.02em; line-height: 1.08; margin: 48px 0 18px; color: #111111; }
    .health-box { display: flex; gap: 32px; align-items: flex-start; padding: 28px; background: #F2F2F2; }
    .score-num { font-size: 48px; font-weight: 400; letter-spacing: -0.02em; color: #111111; line-height: 1; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
    .qa-card, .insight-card, .chart-card { padding: 24px; break-inside: avoid; background: #F2F2F2; }
    .qa-q { font-size: 12px; letter-spacing: 0.05em; color: #666666; margin-bottom: 10px; }
    .qa-a { font-size: 17px; color: #111111; margin-bottom: 12px; }
    .kicker { font-size: 12px; letter-spacing: 0.05em; color: #666666; margin-bottom: 8px; }
    .ins-title { font-size: 20px; letter-spacing: -0.015em; line-height: 1.25; margin-bottom: 10px; color: #111111; }
    .insight-card p { font-size: 15px; color: #525252; margin: 0 0 14px; }
    .chart-title { font-size: 18px; letter-spacing: -0.015em; color: #111111; }
    .chart-sub { font-size: 13px; color: #525252; margin: 4px 0 16px; }
    .meta { font-size: 12px; letter-spacing: 0.04em; color: #666666; margin-top: 12px; }
    ul { padding-left: 18px; color: #525252; font-size: 14px; margin: 0; }
    li { margin-bottom: 6px; }
    @media print {
      body { padding: 12px; }
      .grid { grid-template-columns: 1fr 1fr; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <div class="brand">AutoAnalyst Executive Report</div>
        <div class="sub">${escapeHtml(report.fileName)} · ${escapeHtml(report.industry)} · ${formatIndianNumber(report.rowCountClean)} clean ${escapeHtml(report.entityNoun)}${report.dateRangeLabel ? ` · ${escapeHtml(report.dateRangeLabel)}` : ''}</div>
      </div>
      <div class="sub">Generated ${escapeHtml(report.generatedAt)}</div>
    </header>

    ${samplingBannerHtml}
    ${moneySummaryHtml}

    <h2>01. Data Health Score</h2>
    <div class="health-box">
      <div>
        <div class="score-num">${report.health.score}/100</div>
        <div class="sub">${escapeHtml(report.health.label)} · ${report.health.completenessPct}% complete</div>
      </div>
      <div>
        <ul>${cleaningHtml || '<li>No cleaning adjustments were required.</li>'}</ul>
      </div>
    </div>

    <h2>02. Manager Questions</h2>
    <div class="grid">${questionsHtml}</div>

    <h2>03. Key Insights</h2>
    <div class="grid">${insightsHtml}</div>

    <h2>04. Visual Charts</h2>
    <div class="grid">${chartsHtml}</div>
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

export function buildCleanedExcelBuffer(report: AnalysisReport): ArrayBuffer {
  const headers = report.columns.map((c) => c.name);
  const aoa: (string | number | boolean | null)[][] = [
    headers,
    ...report.cleanedRows.map((row) =>
      headers.map((h) => {
        const v = row[h];
        return v === undefined ? null : v;
      })
    ),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Cleaned Data');
  return XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

export function downloadCleanedExcel(report: AnalysisReport): string {
  const buffer = buildCleanedExcelBuffer(report);
  const baseName = report.fileName.replace(/\.[^.]+$/, '');
  const filename = `${baseName}_cleaned_powerbi.xlsx`;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename);
  return filename;
}

export function downloadCleanedCsv(report: AnalysisReport): string {
  const csv = buildCleanedCsv(report);
  const baseName = report.fileName.replace(/\.[^.]+$/, '');
  const filename = `${baseName}_cleaned.csv`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
  return filename;
}

export function downloadHtmlReport(report: AnalysisReport): string {
  const html = buildPrintableHtmlReport(report);
  const baseName = report.fileName.replace(/\.[^.]+$/, '');
  const filename = `${baseName}_autoanalyst_report.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  triggerDownload(blob, filename);
  return filename;
}

export async function downloadAllBundle(report: AnalysisReport): Promise<string> {
  const zip = new JSZip();
  const baseName = report.fileName.replace(/\.[^.]+$/, '');
  const filename = `${baseName}_autoanalyst_bundle.zip`;

  zip.file(`${baseName}_cleaned.csv`, buildCleanedCsv(report));
  zip.file(`${baseName}_report.html`, buildPrintableHtmlReport(report));

  const plainSummary = [
    `AutoAnalyst Summary — ${report.fileName}`,
    `Industry: ${report.industry} | Health Score: ${report.health.score}/100 (${report.health.label})`,
    `Clean rows: ${formatIndianNumber(report.rowCountClean)} | Columns: ${report.columnCount}`,
    '',
    '--- MANAGER QUESTIONS ---',
    ...report.managerQuestions.map((q) => `Q: ${q.question}\nA: ${q.answer}\n(${q.basis})\n`),
    '--- KEY INSIGHTS ---',
    ...report.insights.map((i) => `- ${i.headline}\n  ${i.explanation}\n  ${i.basis} | ${i.calculation}\n`),
    '--- CLEANING LOG ---',
    ...report.cleaningLog.map((c) => `- ${c.summary}: ${c.detail}`),
  ].join('\n');

  zip.file(`${baseName}_executive_summary.txt`, plainSummary);

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, filename);
  return filename;
}
