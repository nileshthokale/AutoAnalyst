/**
 * Indian number formatting and plain-language label utilities.
 * Uses ₹ symbol and Lakh (L) / Crore (Cr) notation where suitable.
 */

export function formatIndianNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '—';
  const isNeg = value < 0;
  const abs = Math.abs(value);
  const fixed = abs.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');

  let formattedInt = intPart;
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const rest = intPart.slice(0, -3);
    const restGrouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formattedInt = `${restGrouped},${lastThree}`;
  }

  return `${isNeg ? '-' : ''}${formattedInt}${decPart ? `.${decPart}` : ''}`;
}

export function formatIndianCompact(value: number, isCurrency = false): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const prefix = isCurrency ? '₹' : '';

  if (abs >= 1_00_00_000) {
    const cr = abs / 1_00_00_000;
    const dec = cr >= 100 ? 0 : cr >= 10 ? 1 : 2;
    return `${sign}${prefix}${cr.toFixed(dec).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')} Cr`;
  }
  if (abs >= 1_00_000) {
    const lakh = abs / 1_00_000;
    const dec = lakh >= 100 ? 0 : lakh >= 10 ? 1 : 2;
    return `${sign}${prefix}${lakh.toFixed(dec).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')} L`;
  }
  if (abs >= 10_000 && isCurrency) {
    return `${sign}${prefix}${formatIndianNumber(Math.round(abs), 0)}`;
  }
  if (abs >= 1000) {
    return `${sign}${prefix}${formatIndianNumber(Math.round(abs), 0)}`;
  }
  if (Number.isInteger(abs)) {
    return `${sign}${prefix}${abs}`;
  }
  return `${sign}${prefix}${abs.toFixed(abs < 10 ? 2 : 1).replace(/\.00$/, '')}`;
}

export function formatIndianCurrency(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '—';
  if (compact && Math.abs(value) >= 1_00_000) {
    return formatIndianCompact(value, true);
  }
  const decimals = Math.abs(value) < 100 && !Number.isInteger(value) ? 2 : 0;
  return `${value < 0 ? '-' : ''}₹${formatIndianNumber(Math.abs(value), decimals)}`;
}

/**
 * Compact, comma-free axis formatter ideal for chart ticks and histogram bin labels.
 * Examples: ₹0, ₹500, ₹10K, ₹2.5K, ₹4L, ₹1.25L, ₹2Cr
 */
export function formatAxisCompact(value: number, isCurrency = false): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const prefix = isCurrency ? '₹' : '';

  const trimDecimals = (num: number, maxDec: number) =>
    num.toFixed(maxDec).replace(/\.0+$/, '').replace(/(\.\d*?[1-9])0+$/, '$1');

  if (abs === 0) return `${prefix}0`;
  if (abs >= 1_00_00_000) {
    const cr = abs / 1_00_00_000;
    return `${sign}${prefix}${trimDecimals(cr, cr >= 10 ? 1 : 2)}Cr`;
  }
  if (abs >= 1_00_000) {
    const lakh = abs / 1_00_000;
    return `${sign}${prefix}${trimDecimals(lakh, lakh >= 10 ? 1 : 2)}L`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    return `${sign}${prefix}${trimDecimals(k, k >= 10 ? 1 : 1)}K`;
  }
  if (Number.isInteger(abs)) {
    return `${sign}${prefix}${abs}`;
  }
  return `${sign}${prefix}${trimDecimals(abs, abs < 10 ? 1 : 0)}`;
}

/**
 * Snap a positive raw interval to a clean human-friendly 1 / 2 / 2.5 / 5 × 10^n step.
 */
export function computeNiceStep(rawStep: number): number {
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
  const exponent = Math.floor(Math.log10(rawStep));
  const magnitude = 10 ** exponent;
  const normalized = rawStep / magnitude;

  let niceFactor = 1;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 5) niceFactor = 5;
  else niceFactor = 10;

  return niceFactor * magnitude;
}

/**
 * Compute clean round axis bounds and evenly spaced round ticks.
 */
export function computeNiceTicks(
  minVal: number,
  maxVal: number,
  targetIntervals = 3,
  forceZero = false
): { min: number; max: number; step: number; ticks: number[] } {
  const safeMin = forceZero ? Math.min(0, minVal) : minVal;
  let safeMax = maxVal;
  if (!Number.isFinite(safeMin) || !Number.isFinite(safeMax)) {
    return { min: 0, max: 1, step: 1, ticks: [0, 1] };
  }
  if (safeMax <= safeMin) {
    safeMax = safeMin + (safeMin === 0 ? 1 : Math.abs(safeMin) * 0.2);
  }

  const intervals = Math.max(2, targetIntervals);
  const rawStep = (safeMax - safeMin) / intervals;
  const step = computeNiceStep(rawStep);

  let niceMin = forceZero ? 0 : Math.floor(safeMin / step) * step;
  if (!forceZero && safeMin >= 0 && niceMin < 0) niceMin = 0;
  let niceMax = Math.ceil(safeMax / step) * step;
  if (niceMax <= niceMin) niceMax = niceMin + step;

  const ticks: number[] = [];
  const count = Math.min(8, Math.round((niceMax - niceMin) / step));
  for (let i = 0; i <= count; i++) {
    const val = niceMin + i * step;
    // Eliminate floating point artifacts like 0.30000000000000004
    ticks.push(Number(val.toPrecision(10)));
  }

  return {
    min: ticks[0],
    max: ticks[ticks.length - 1],
    step,
    ticks,
  };
}

export function formatMeasure(
  value: number,
  options?: { isCurrency?: boolean; isPercentage?: boolean; compact?: boolean }
): string {
  if (!Number.isFinite(value)) return '—';
  if (options?.isCurrency) {
    return formatIndianCurrency(value, options.compact ?? Math.abs(value) >= 1_00_000);
  }
  if (options?.isPercentage) {
    return `${value.toFixed(1).replace(/\.0$/, '')}%`;
  }
  if (options?.compact && Math.abs(value) >= 1_00_000) {
    return formatIndianCompact(value, false);
  }
  const decimals = Number.isInteger(value) ? 0 : Math.abs(value) < 10 ? 2 : 1;
  return formatIndianNumber(value, decimals);
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0%';
  return `${value.toFixed(decimals).replace(/\.0$/, '')}%`;
}

export function humanizeColumnName(raw: string): string {
  const cleaned = raw
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Column';

  const replacements: Record<string, string> = {
    id: 'ID',
    pct: '%',
    km: 'km',
    inr: '(₹)',
    upi: 'UPI',
    pin: 'PIN',
    pincode: 'PIN Code',
    datetime: 'Date & Time',
    avg: 'Average',
    qty: 'Quantity',
    txn: 'Transaction',
    amt: 'Amount',
  };

  return cleaned
    .split(' ')
    .map((word) => {
      const lower = word.toLowerCase();
      if (replacements[lower]) return replacements[lower];
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonthYear(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return yearMonth;
  return `${MONTH_SHORT[m - 1]} ${y}`;
}

export function formatDateRange(minIso?: string, maxIso?: string): string | null {
  if (!minIso || !maxIso) return null;
  const [y1, m1] = minIso.split('-').map(Number);
  const [y2, m2] = maxIso.split('-').map(Number);
  if (!y1 || !m1 || !y2 || !m2) return null;
  if (y1 === y2 && m1 === m2) return `${MONTH_SHORT[m1 - 1]} ${y1}`;
  if (y1 === y2) return `${MONTH_SHORT[m1 - 1]}–${MONTH_SHORT[m2 - 1]} ${y1}`;
  return `${MONTH_SHORT[m1 - 1]} ${y1}–${MONTH_SHORT[m2 - 1]} ${y2}`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 3 || !parts[0] || !parts[1] || !parts[2]) return isoDate;
  return `${parts[2]} ${MONTH_SHORT[parts[1] - 1]} ${parts[0]}`;
}
