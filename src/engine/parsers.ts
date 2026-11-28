import type { ParsedDataset, RawRow, SamplingInfo } from './types';
import {
  FriendlyFileError,
  MAX_ANALYSIS_ROWS,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
} from './uploadLimits';

export { FriendlyFileError, MAX_ANALYSIS_ROWS, MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB };

/**
 * Deterministically select up to `maxRows` evenly spaced items across the full dataset
 * so first/last dates, totals proportions, and distributions remain representative.
 */
export function sampleRowsDeterministically<T>(
  items: T[],
  maxRows = MAX_ANALYSIS_ROWS
): { rows: T[]; samplingInfo?: SamplingInfo } {
  if (items.length <= maxRows) {
    return { rows: items };
  }
  const sampled: T[] = new Array(maxRows);
  const lastIdx = items.length - 1;
  const denom = Math.max(1, maxRows - 1);
  for (let i = 0; i < maxRows; i++) {
    const pick = Math.min(lastIdx, Math.floor((i * lastIdx) / denom));
    sampled[i] = items[pick];
  }
  return {
    rows: sampled,
    samplingInfo: {
      totalRows: items.length,
      sampledRows: sampled.length,
    },
  };
}

/**
 * RFC-4180 aware CSV/TSV/semicolon parser that handles quoted fields, escaped quotes, and CRLF.
 */
export function parseCsvText(
  text: string,
  fileName = 'data.csv',
  forcedDelimiter?: string
): ParsedDataset {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new FriendlyFileError(
      'This file looks empty. Please upload a CSV with a header row and at least two data rows.'
    );
  }

  // Detect delimiter from first non-empty line unless caller supplied one
  const firstLineEnd = cleaned.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? cleaned : cleaned.slice(0, firstLineEnd);
  const delimiter = forcedDelimiter ?? detectDelimiter(firstLine);

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        if (row.some((v) => v !== '')) matrix.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        if (row.some((v) => v !== '')) matrix.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== '')) matrix.push(row);

  if (matrix.length < 2) {
    throw new FriendlyFileError(
      'We found headers, but not enough data rows to analyse. Add at least two rows of data and try again.'
    );
  }

  const rawHeaders = matrix[0];
  const headers = deduplicateHeaders(rawHeaders);

  if (headers.length === 0) {
    throw new FriendlyFileError(
      'We could not find column names in the first row. Make sure the first line lists your column headers.'
    );
  }

  // Collect non-empty data row indices before allocating RawRow objects so 200k+ row CSVs stay fast & lean
  const nonEmptyDataIndices: number[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const values = matrix[r];
    if (values.some((v) => v !== '')) {
      nonEmptyDataIndices.push(r);
    }
  }

  if (nonEmptyDataIndices.length < 2) {
    throw new FriendlyFileError(
      'Your file needs at least two rows of data to calculate summaries and charts.'
    );
  }

  const { rows: chosenIndices, samplingInfo } = sampleRowsDeterministically(
    nonEmptyDataIndices,
    MAX_ANALYSIS_ROWS
  );

  const rows: RawRow[] = new Array(chosenIndices.length);
  for (let i = 0; i < chosenIndices.length; i++) {
    const values = matrix[chosenIndices[i]];
    const obj: RawRow = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[c] !== undefined ? values[c] : '';
    }
    rows[i] = obj;
  }

  return {
    fileName,
    fileFormat: 'CSV',
    columns: headers,
    rows,
    samplingInfo,
  };
}

function countDelimInLine(line: string, delim: string): number {
  let inQ = false;
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch === delim) count++;
  }
  return count;
}

function detectDelimiter(headerLine: string): string {
  const candidates = ['\t', ',', ';', '|'];
  let best = ',';
  let bestCount = 0;

  for (const delim of candidates) {
    const count = countDelimInLine(headerLine, delim);
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function detectPastedDelimiter(lines: string[]): string | null {
  const sampleLines = lines.slice(0, Math.min(6, lines.length));
  const candidates = ['\t', ',', ';', '|'];
  let best: string | null = null;
  let bestScore = 0;

  for (const delim of candidates) {
    const counts = sampleLines.map((l) => countDelimInLine(l, delim));
    const headerCount = counts[0] ?? 0;
    if (headerCount < 1) continue;
    // Reward consistent column separators across sample rows, with slight priority for tab (Excel/Sheets copy-paste)
    const matchingRows = counts.filter((c) => c === headerCount).length;
    const positiveRows = counts.filter((c) => c >= 1).length;
    const consistency = matchingRows / sampleLines.length;
    const tabBonus = delim === '\t' ? 1.15 : 1;
    const score = (headerCount + positiveRows * 2) * (0.5 + consistency) * tabBonus;
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return best;
}

/**
 * Parse raw table text pasted from Excel, Google Sheets, or any delimited CSV/TSV/semicolon/pipe text.
 * Always labels the resulting dataset as "pasted-data" and throws clear FriendlyFileError messages on invalid input.
 */
export function parsePastedTableText(text: string): ParsedDataset {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new FriendlyFileError(
      'Paste a table copied from Excel, Google Sheets, or any CSV text — include a header row and at least two rows of data.'
    );
  }

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) {
    throw new FriendlyFileError(
      'Please paste at least a header row plus two rows of data (copied from Excel, Google Sheets, or CSV text).'
    );
  }

  const delimiter = detectPastedDelimiter(rawLines);
  if (!delimiter) {
    throw new FriendlyFileError(
      'We could not detect separate columns in your pasted text. Copy a table with at least two columns separated by tabs, commas, semicolons, or pipes.'
    );
  }

  const parsed = parseCsvText(cleaned, 'pasted-data', delimiter);
  if (parsed.columns.length < 2) {
    throw new FriendlyFileError(
      'We found only one column in the pasted text. Include at least two columns separated by tabs, commas, semicolons, or pipes.'
    );
  }
  return parsed;
}

function deduplicateHeaders(raw: string[]): string[] {
  const seen = new Map<string, number>();
  return raw.map((h, idx) => {
    const base = h.trim() || `column_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

/**
 * Parse JSON file content — supports array of objects or wrapper object containing an array (e.g. { data: [...] }).
 */
export function parseJsonText(text: string, fileName = 'data.json'): ParsedDataset {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new FriendlyFileError(
      'This JSON file is empty. Please upload a JSON file containing a list of records.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new FriendlyFileError(
      'This JSON file has a formatting error (like a missing comma or bracket). Fix the JSON syntax and drop it again.'
    );
  }

  let records: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    records = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const values = Object.values(parsed as Record<string, unknown>);
    const firstArray = values.find((v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object');
    if (Array.isArray(firstArray)) {
      records = firstArray;
    }
  }

  if (!records || records.length < 2) {
    throw new FriendlyFileError(
      'We could not find a table of records in this JSON file. Make sure it contains a list of at least two items.'
    );
  }

  const validObjects = records.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === 'object' && !Array.isArray(item)
  );
  if (validObjects.length < 2) {
    throw new FriendlyFileError(
      'The JSON list does not contain structured objects with fields. Check that each entry has named properties.'
    );
  }

  const { rows: chosenObjects, samplingInfo } = sampleRowsDeterministically(
    validObjects,
    MAX_ANALYSIS_ROWS
  );

  const colSet = new Set<string>();
  const flatRows: RawRow[] = [];

  for (const item of chosenObjects) {
    const flat = flattenRecord(item);
    Object.keys(flat).forEach((k) => colSet.add(k));
    flatRows.push(flat);
  }

  const columns = Array.from(colSet);
  if (columns.length === 0 || flatRows.length < 2) {
    throw new FriendlyFileError(
      'The JSON list does not contain structured objects with fields. Check that each entry has named properties.'
    );
  }

  const normalizedRows = flatRows.map((row) => {
    const out: RawRow = {};
    for (const col of columns) {
      out[col] = row[col] !== undefined ? row[col] : '';
    }
    return out;
  });

  return {
    fileName,
    fileFormat: 'JSON',
    columns,
    rows: normalizedRows,
    samplingInfo,
  };
}

function flattenRecord(obj: Record<string, unknown>, prefix = ''): RawRow {
  const result: RawRow = {};
  for (const [key, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}_${key}` : key;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(result, flattenRecord(val as Record<string, unknown>, fullKey));
    } else if (Array.isArray(val)) {
      result[fullKey] = val.join(', ');
    } else {
      result[fullKey] = val ?? '';
    }
  }
  return result;
}

/**
 * Parse XML file content into tabular rows. Works in both browser (DOMParser) and Node (regex fallback).
 */
export function parseXmlText(text: string, fileName = 'data.xml'): ParsedDataset {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new FriendlyFileError(
      'This XML file is empty. Please upload an XML file with repeating record tags.'
    );
  }

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(cleaned, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new FriendlyFileError(
        'This XML file appears to be broken or incomplete. Check that all XML tags are properly closed.'
      );
    }

    const root = doc.documentElement;
    if (!root) {
      throw new FriendlyFileError('This XML file does not contain a root element.');
    }

    // Find repeating child elements (either direct children of root or grandchildren)
    let recordNodes = Array.from(root.children);
    if (recordNodes.length === 1 && recordNodes[0].children.length > 1) {
      recordNodes = Array.from(recordNodes[0].children);
    }

    if (recordNodes.length < 2) {
      throw new FriendlyFileError(
        'We need at least two repeating XML record elements (like <order> or <row>) to build a table.'
      );
    }

    const { rows: chosenNodes, samplingInfo } = sampleRowsDeterministically(
      recordNodes,
      MAX_ANALYSIS_ROWS
    );

    const colSet = new Set<string>();
    const rawRows: RawRow[] = [];

    for (const node of chosenNodes) {
      const row: RawRow = {};
      // Capture attributes too
      for (const attr of Array.from(node.attributes)) {
        colSet.add(attr.name);
        row[attr.name] = attr.value;
      }
      // Capture child elements
      for (const child of Array.from(node.children)) {
        colSet.add(child.tagName);
        row[child.tagName] = (child.textContent ?? '').trim();
      }
      if (Object.keys(row).length > 0) {
        rawRows.push(row);
      }
    }

    const columns = Array.from(colSet);
    if (columns.length === 0 || rawRows.length < 2) {
      throw new FriendlyFileError(
        'Each XML record needs child fields or attributes so we can convert it into columns.'
      );
    }

    return {
      fileName,
      fileFormat: 'XML',
      columns,
      rows: rawRows.map((r) => {
        const out: RawRow = {};
        for (const c of columns) out[c] = r[c] ?? '';
        return out;
      }),
      samplingInfo,
    };
  }

  // Lightweight fallback XML parser for Node test environments without DOMParser
  const stripped = cleaned.replace(/<\?xml[\s\S]*?\?>/gi, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const rootMatch = stripped.match(/^<([a-zA-Z0-9_:-]+)[^>]*>([\s\S]*)<\/\1>$/);
  if (!rootMatch) {
    throw new FriendlyFileError(
      'This XML file appears to be broken or incomplete. Check that all XML tags are properly closed.'
    );
  }
  const inner = rootMatch[2].trim();
  const recordMatches = [...inner.matchAll(/<([a-zA-Z0-9_:-]+)[^>]*>([\s\S]*?)<\/\1>/g)];
  if (recordMatches.length < 2) {
    throw new FriendlyFileError(
      'We need at least two repeating XML record elements to build a table.'
    );
  }

  const { rows: chosenMatches, samplingInfo } = sampleRowsDeterministically(
    recordMatches,
    MAX_ANALYSIS_ROWS
  );

  const colSet = new Set<string>();
  const rawRows: RawRow[] = [];
  for (const m of chosenMatches) {
    const body = m[2];
    const fields = [...body.matchAll(/<([a-zA-Z0-9_:-]+)[^>]*>([\s\S]*?)<\/\1>/g)];
    const row: RawRow = {};
    for (const f of fields) {
      colSet.add(f[1]);
      row[f[1]] = decodeXmlEntities(f[2].trim());
    }
    if (Object.keys(row).length > 0) rawRows.push(row);
  }

  const columns = Array.from(colSet);
  if (columns.length === 0 || rawRows.length < 2) {
    throw new FriendlyFileError(
      'Each XML record needs child tags so we can convert it into columns.'
    );
  }

  return {
    fileName,
    fileFormat: 'XML',
    columns,
    rows: rawRows.map((r) => {
      const out: RawRow = {};
      for (const c of columns) out[c] = r[c] ?? '';
      return out;
    }),
    samplingInfo,
  };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Parse Excel (.xlsx / .xls) ArrayBuffer using SheetJS (lazy-loaded on demand).
 */
export async function parseExcelBuffer(
  buffer: ArrayBuffer,
  fileName = 'data.xlsx'
): Promise<ParsedDataset> {
  const XLSX = await import('xlsx');
  let workbook: import('xlsx').WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  } catch {
    throw new FriendlyFileError(
      'We could not open this Excel file. Make sure it is a valid, unencrypted .xlsx spreadsheet and try again.'
    );
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new FriendlyFileError('This Excel workbook has no sheets. Add a sheet with your data and try again.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
  const nonEmpty = matrix.filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));

  if (nonEmpty.length < 2) {
    throw new FriendlyFileError(
      'The first sheet needs a header row and at least two rows of data to run the analysis.'
    );
  }

  const headers = deduplicateHeaders(nonEmpty[0].map((v) => String(v ?? '').trim()));
  const dataRows = nonEmpty.slice(1);
  if (dataRows.length < 2) {
    throw new FriendlyFileError(
      'The first sheet needs a header row and at least two rows of data to run the analysis.'
    );
  }

  const { rows: chosenRows, samplingInfo } = sampleRowsDeterministically(
    dataRows,
    MAX_ANALYSIS_ROWS
  );
  const rows: RawRow[] = new Array(chosenRows.length);

  for (let i = 0; i < chosenRows.length; i++) {
    const rowArr = chosenRows[i];
    const obj: RawRow = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rowArr[c] !== undefined ? String(rowArr[c]).trim() : '';
    }
    rows[i] = obj;
  }

  return {
    fileName,
    fileFormat: 'Excel',
    columns: headers,
    rows,
    samplingInfo,
  };
}

/**
 * Main browser File entrypoint — auto-detects CSV, Excel, JSON, or XML.
 */
export async function parseUploadedFile(file: File): Promise<ParsedDataset> {
  if (!file || file.size === 0) {
    throw new FriendlyFileError(
      'This file is empty (0 bytes). Please drop a CSV, Excel (.xlsx), JSON, or XML file with data inside.'
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new FriendlyFileError(
      `This file is ${sizeMb} MB, which exceeds the ${MAX_FILE_SIZE_MB} MB browser limit. Split it into a smaller file under ${MAX_FILE_SIZE_MB} MB and try again.`
    );
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    return parseExcelBuffer(buffer, file.name);
  }
  if (lower.endsWith('.json')) {
    const text = await file.text();
    return parseJsonText(text, file.name);
  }
  if (lower.endsWith('.xml')) {
    const text = await file.text();
    return parseXmlText(text, file.name);
  }
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    return parseCsvText(text, file.name);
  }

  throw new FriendlyFileError(
    `Format not supported: "${file.name}". Please upload a CSV, Excel (.xlsx), JSON, or XML file.`
  );
}
