import type { ParsedDataset, RawRow } from './types';
import {
  FriendlyFileError,
  isMemoryError,
  MEMORY_SAFETY_ERROR_MESSAGE,
} from './uploadLimits';

export { FriendlyFileError };

/**
 * Deterministically select up to `maxRows` evenly spaced items across the full sequence
 * (always spanning from the first item to the last item — never a first-N slice).
 */
export function sampleSpreadEvenly<T>(items: T[], maxRows: number): T[] {
  if (items.length <= maxRows) {
    return items;
  }
  const sampled: T[] = new Array(maxRows);
  const lastIdx = items.length - 1;
  const denom = Math.max(1, maxRows - 1);
  for (let i = 0; i < maxRows; i++) {
    const pick = Math.min(lastIdx, Math.floor((i * lastIdx) / denom));
    sampled[i] = items[pick];
  }
  return sampled;
}

export function deduplicateHeaders(raw: string[]): string[] {
  const seen = new Map<string, number>();
  return raw.map((h, idx) => {
    const base = h.trim() || `column_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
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

export function detectDelimiter(headerLine: string): string {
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
 * Stateful RFC-4180 CSV chunk scanner that carries quote/cell/CR state cleanly across
 * arbitrary text chunks without ever copying or materializing the full file matrix.
 */
export class StreamingCsvParser {
  private delimiter: string;
  private row: string[] = [];
  private cell = '';
  private inQuotes = false;
  private pendingQuote = false;
  private pendingCR = false;

  constructor(delimiter: string) {
    this.delimiter = delimiter;
  }

  pushChunk(chunk: string, onRow: (values: string[]) => void): void {
    const delim = this.delimiter;
    let i = 0;
    const len = chunk.length;

    if (this.pendingCR) {
      this.pendingCR = false;
      if (len > 0 && chunk[0] === '\n') {
        i = 1;
      }
    }

    for (; i < len; i++) {
      const ch = chunk[i];

      if (this.pendingQuote) {
        this.pendingQuote = false;
        if (ch === '"') {
          this.cell += '"';
          continue;
        }
        // Previous quote closed the quoted field; fall through to process `ch` outside quotes
        this.inQuotes = false;
      }

      if (this.inQuotes) {
        if (ch === '"') {
          if (i + 1 < len) {
            if (chunk[i + 1] === '"') {
              this.cell += '"';
              i++;
            } else {
              this.inQuotes = false;
            }
          } else {
            // Quote sits on exact chunk boundary; resolve on next chunk or flush()
            this.pendingQuote = true;
          }
        } else {
          this.cell += ch;
        }
      } else {
        if (ch === '"' && this.cell.length === 0) {
          this.inQuotes = true;
        } else if (ch === delim) {
          this.row.push(this.cell.trim());
          this.cell = '';
        } else if (ch === '\r') {
          this.row.push(this.cell.trim());
          this.emitRow(onRow);
          this.row = [];
          this.cell = '';
          if (i + 1 < len) {
            if (chunk[i + 1] === '\n') i++;
          } else {
            this.pendingCR = true;
          }
        } else if (ch === '\n') {
          this.row.push(this.cell.trim());
          this.emitRow(onRow);
          this.row = [];
          this.cell = '';
        } else {
          this.cell += ch;
        }
      }
    }
  }

  flush(onRow: (values: string[]) => void): void {
    if (this.pendingQuote) {
      this.pendingQuote = false;
      this.inQuotes = false;
    }
    if (this.row.length > 0 || this.cell.length > 0) {
      this.row.push(this.cell.trim());
      this.emitRow(onRow);
      this.row = [];
      this.cell = '';
    }
  }

  private emitRow(onRow: (values: string[]) => void): void {
    for (let k = 0; k < this.row.length; k++) {
      if (this.row[k] !== '') {
        onRow(this.row);
        return;
      }
    }
  }
}

/**
 * Peek header row + delimiter + initial sniff rows from the beginning of a CSV File
 * without loading the full file into memory.
 */
export async function sniffCsvFile(
  file: File,
  maxSniffRows = 1200,
  forcedDelimiter?: string
): Promise<{ headers: string[]; delimiter: string; sniffRows: string[][] }> {
  const peekBytes = Math.min(file.size, 512 * 1024);
  const headText = (await file.slice(0, peekBytes).text()).replace(/^\uFEFF/, '');
  if (!headText.trim()) {
    throw new FriendlyFileError(
      'This file looks empty. Please upload a CSV with a header row and at least two data rows.'
    );
  }

  const firstLineEnd = headText.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? headText : headText.slice(0, firstLineEnd);
  const delimiter = forcedDelimiter ?? detectDelimiter(firstLine);

  const parser = new StreamingCsvParser(delimiter);
  let headers: string[] | null = null;
  const sniffRows: string[][] = [];

  const handleRow = (values: string[]) => {
    if (!headers) {
      headers = deduplicateHeaders(values);
      return;
    }
    if (sniffRows.length < maxSniffRows) {
      sniffRows.push(values);
    }
  };

  parser.pushChunk(headText, handleRow);
  if (peekBytes >= file.size) {
    parser.flush(handleRow);
  }

  if (!headers || (headers as string[]).length === 0) {
    throw new FriendlyFileError(
      'We could not find column names in the first row. Make sure the first line lists your column headers.'
    );
  }

  if (sniffRows.length < 2 && peekBytes >= file.size) {
    throw new FriendlyFileError(
      'We found headers, but not enough data rows to analyse. Add at least two rows of data and try again.'
    );
  }

  return { headers, delimiter, sniffRows };
}

/**
 * Stream every data row of a CSV File in 1 MB chunks with async yields between chunks.
 * Never loads the whole file string or builds a duplicate matrix.
 */
export async function streamCsvFileChunks(
  file: File,
  delimiter: string,
  onBatch: (rows: string[][], bytesRead: number, totalBytes: number) => void | Promise<void>,
  chunkBytes = 1024 * 1024
): Promise<void> {
  const totalBytes = file.size;
  const parser = new StreamingCsvParser(delimiter);
  let skippedHeader = false;
  let offset = 0;

  while (offset < totalBytes) {
    const end = Math.min(totalBytes, offset + chunkBytes);
    let text = await file.slice(offset, end).text();
    if (offset === 0) {
      text = text.replace(/^\uFEFF/, '');
    }
    offset = end;

    const batch: string[][] = [];
    parser.pushChunk(text, (values) => {
      if (!skippedHeader) {
        skippedHeader = true;
        return;
      }
      batch.push(values);
    });

    if (offset >= totalBytes) {
      parser.flush((values) => {
        if (!skippedHeader) {
          skippedHeader = true;
          return;
        }
        batch.push(values);
      });
    }

    if (batch.length > 0 || offset >= totalBytes) {
      await onBatch(batch, offset, totalBytes);
    }
  }
}

/**
 * RFC-4180 aware CSV/TSV/semicolon parser that returns ALL rows (no row cap)
 * in a single pass without building a redundant intermediate matrix.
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

  const firstLineEnd = cleaned.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? cleaned : cleaned.slice(0, firstLineEnd);
  const delimiter = forcedDelimiter ?? detectDelimiter(firstLine);

  const parser = new StreamingCsvParser(delimiter);
  let headers: string[] | null = null;
  const rows: RawRow[] = [];

  const handleRow = (values: string[]) => {
    if (!headers) {
      headers = deduplicateHeaders(values);
      return;
    }
    const obj: RawRow = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[c] !== undefined ? values[c] : '';
    }
    rows.push(obj);
  };

  try {
    parser.pushChunk(cleaned, handleRow);
    parser.flush(handleRow);
  } catch (err) {
    if (isMemoryError(err)) {
      throw new FriendlyFileError(MEMORY_SAFETY_ERROR_MESSAGE);
    }
    throw err;
  }

  if (!headers || (headers as string[]).length === 0) {
    throw new FriendlyFileError(
      'We could not find column names in the first row. Make sure the first line lists your column headers.'
    );
  }

  if (rows.length < 2) {
    throw new FriendlyFileError(
      'We found headers, but not enough data rows to analyse. Add at least two rows of data and try again.'
    );
  }

  return {
    fileName,
    fileFormat: 'CSV',
    columns: headers,
    rows,
  };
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

/**
 * Parse JSON file content — supports array of objects or wrapper object containing an array (e.g. { data: [...] }).
 * Returns ALL rows with zero sampling cap.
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
  } catch (err) {
    if (isMemoryError(err)) {
      throw new FriendlyFileError(MEMORY_SAFETY_ERROR_MESSAGE);
    }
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

  const colSet = new Set<string>();
  const flatRows: RawRow[] = new Array(validObjects.length);

  for (let i = 0; i < validObjects.length; i++) {
    const flat = flattenRecord(validObjects[i]);
    const keys = Object.keys(flat);
    for (let k = 0; k < keys.length; k++) colSet.add(keys[k]);
    flatRows[i] = flat;
  }

  const columns = Array.from(colSet);
  if (columns.length === 0 || flatRows.length < 2) {
    throw new FriendlyFileError(
      'The JSON list does not contain structured objects with fields. Check that each entry has named properties.'
    );
  }

  // Normalize missing keys in place to avoid allocating a second array of objects
  for (let i = 0; i < flatRows.length; i++) {
    const row = flatRows[i];
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      if (row[col] === undefined) row[col] = '';
    }
  }

  return {
    fileName,
    fileFormat: 'JSON',
    columns,
    rows: flatRows,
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
 * Parse XML file content into tabular rows (ALL rows, no cap).
 * Works in both browser (DOMParser) and Node (regex fallback).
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

    let recordNodes = Array.from(root.children);
    if (recordNodes.length === 1 && recordNodes[0].children.length > 1) {
      recordNodes = Array.from(recordNodes[0].children);
    }

    if (recordNodes.length < 2) {
      throw new FriendlyFileError(
        'We need at least two repeating XML record elements (like <order> or <row>) to build a table.'
      );
    }

    const colSet = new Set<string>();
    const rawRows: RawRow[] = [];

    for (const node of recordNodes) {
      const row: RawRow = {};
      for (const attr of Array.from(node.attributes)) {
        colSet.add(attr.name);
        row[attr.name] = attr.value;
      }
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

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      for (let c = 0; c < columns.length; c++) {
        const col = columns[c];
        if (r[col] === undefined) r[col] = '';
      }
    }

    return {
      fileName,
      fileFormat: 'XML',
      columns,
      rows: rawRows,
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

  const colSet = new Set<string>();
  const rawRows: RawRow[] = [];
  for (const m of recordMatches) {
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

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      if (r[col] === undefined) r[col] = '';
    }
  }

  return {
    fileName,
    fileFormat: 'XML',
    columns,
    rows: rawRows,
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
 * Parse Excel (.xlsx / .xls) ArrayBuffer using SheetJS (ALL rows, no cap).
 */
export async function parseExcelBuffer(
  buffer: ArrayBuffer,
  fileName = 'data.xlsx'
): Promise<ParsedDataset> {
  const XLSX = await import('xlsx');
  let workbook: import('xlsx').WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  } catch (err) {
    if (isMemoryError(err)) {
      throw new FriendlyFileError(MEMORY_SAFETY_ERROR_MESSAGE);
    }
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
  const dataCount = nonEmpty.length - 1;
  if (dataCount < 2) {
    throw new FriendlyFileError(
      'The first sheet needs a header row and at least two rows of data to run the analysis.'
    );
  }

  const rows: RawRow[] = new Array(dataCount);
  for (let i = 0; i < dataCount; i++) {
    const rowArr = nonEmpty[i + 1];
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
  };
}

/**
 * Main browser File entrypoint — auto-detects CSV, Excel, JSON, or XML.
 * No artificial file-size or row caps; genuine browser memory failures surface the honest safety message.
 */
export async function parseUploadedFile(file: File): Promise<ParsedDataset> {
  if (!file || file.size === 0) {
    throw new FriendlyFileError(
      'This file is empty (0 bytes). Please drop a CSV, Excel (.xlsx), JSON, or XML file with data inside.'
    );
  }

  const lower = file.name.toLowerCase();
  try {
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      const buffer = await file.arrayBuffer();
      return await parseExcelBuffer(buffer, file.name);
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
  } catch (err) {
    if (err instanceof FriendlyFileError) throw err;
    if (isMemoryError(err)) {
      throw new FriendlyFileError(MEMORY_SAFETY_ERROR_MESSAGE);
    }
    throw err;
  }

  throw new FriendlyFileError(
    `Format not supported: "${file.name}". Please upload a CSV, Excel (.xlsx), JSON, or XML file.`
  );
}
