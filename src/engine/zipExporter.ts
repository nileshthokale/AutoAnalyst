import JSZip from 'jszip';
import { formatIndianNumber } from './formatters';
import { buildCleanedCsv, buildPrintableHtmlReport, triggerDownload } from './htmlExporter';
import type { AnalysisReport } from './types';
import { formatMobileSamplingNotice } from './uploadLimits';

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
    ...(report.detailSampling
      ? [
          `${formatMobileSamplingNotice(report.detailSampling.totalRows, report.detailSampling.sampledRows)} Cleaned CSV export contains the ${formatIndianNumber(report.detailSampling.sampledRows)} sampled detail rows.`,
        ]
      : []),
    '',
    '--- MANAGER QUESTIONS ---',
    ...report.managerQuestions.map((q) => `Q: ${q.question}\nA: ${q.answer}\n(${q.basis})\n`),
    '--- KEY INSIGHTS ---',
    ...report.insights.map(
      (i) => `- ${i.headline}\n  ${i.explanation}\n  ${i.basis} | ${i.calculation}\n`
    ),
    '--- CLEANING LOG ---',
    ...report.cleaningLog.map((c) => `- ${c.summary}: ${c.detail}`),
  ].join('\n');

  zip.file(`${baseName}_executive_summary.txt`, plainSummary);

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, filename);
  return filename;
}
