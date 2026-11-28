import * as XLSX from 'xlsx';
import { triggerDownload } from './htmlExporter';
import type { AnalysisReport } from './types';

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
