import { computeNumericStats, parseDateText, parseNumericText } from './cleaner';
import type { CleaningResult } from './cleaner';
import { formatDateRange, humanizeColumnName } from './formatters';
import type { CleanedRow, ColumnProfile, ColumnType } from './types';

/**
 * Known ordered scales (lowest -> highest) so Ordinal columns are NEVER sorted alphabetically.
 */
const KNOWN_ORDINAL_SCALES: { steps: string[]; singleLetterGuard?: boolean }[] = [
  { steps: ['very low', 'low', 'medium', 'high', 'very high', 'excellent'] },
  { steps: ['f', 'e', 'd-', 'd', 'd+', 'c-', 'c', 'c+', 'b-', 'b', 'b+', 'a-', 'a', 'a+', 'o'], singleLetterGuard: true },
  { steps: ['fail', 'pass', 'merit', 'distinction'] },
  { steps: ['poor', 'below average', 'fair', 'average', 'good', 'very good', 'excellent', 'outstanding'] },
  { steps: ['needs improvement', 'below expectations', 'meets expectations', 'exceeds expectations', 'outstanding'] },
  { steps: ['terrible', 'bad', 'okay', 'good', 'great'] },
  { steps: ['very dissatisfied', 'dissatisfied', 'neutral', 'satisfied', 'very satisfied'] },
  { steps: ['strongly disagree', 'disagree', 'neutral', 'agree', 'strongly agree'] },
  { steps: ['basic', 'standard', 'pro', 'enterprise'] },
  { steps: ['free', 'basic', 'pro', 'enterprise'] },
  { steps: ['free', 'starter', 'growth', 'pro', 'enterprise'] },
  { steps: ['regular', 'plus', 'pro', 'black'] },
  { steps: ['bronze', 'silver', 'gold', 'platinum', 'diamond'] },
  { steps: ['tier 1', 'tier 2', 'tier 3', 'tier 4'] },
  { steps: ['none', 'mild', 'moderate', 'severe', 'critical'] },
  { steps: ['small', 'medium', 'large', 'extra large'] },
  { steps: ['xs', 's', 'm', 'l', 'xl', 'xxl'], singleLetterGuard: true },
  { steps: ['beginner', 'intermediate', 'advanced', 'expert'] },
  { steps: ['junior', 'mid', 'senior', 'lead', 'principal'] },
  { steps: ['cold', 'warm', 'hot'] },
  { steps: ['1 star', '2 stars', '3 stars', '4 stars', '5 stars'] },
];

/**
 * Strict two-state boolean pairs (sorted alphabetically so row order never matters).
 */
const BOOLEAN_PAIRS = new Set(
  [
    ['yes', 'no'],
    ['true', 'false'],
    ['y', 'n'],
    ['0', '1'],
    ['t', 'f'],
    ['on', 'off'],
    ['active', 'inactive'],
    ['enabled', 'disabled'],
    ['open', 'closed'],
    ['pass', 'fail'],
    ['paid', 'unpaid'],
    ['returned', 'kept'],
  ].map(([a, b]) => [a, b].sort().join('|'))
);

const CORE_BOOLEAN_PAIRS = new Set(['no|yes', 'false|true', '0|1', 'active|inactive']);

function detectOrdinalScale(distinctStrings: string[], colName = ''): string[] | null {
  if (distinctStrings.length < 2 || distinctStrings.length > 15) return null;
  const lowerMap = new Map<string, string>();
  for (const val of distinctStrings) {
    lowerMap.set(val.trim().toLowerCase(), val.trim());
  }

  const looksLikeRankedCol = /(?:grade|tier|rating|rank|band|level|size|perf|score|class)/i.test(
    colName
  );

  for (const scale of KNOWN_ORDINAL_SCALES) {
    if (scale.singleLetterGuard && distinctStrings.length < 3 && !looksLikeRankedCol) {
      continue;
    }
    const matched = scale.steps.filter((step) => lowerMap.has(step));
    if (matched.length === distinctStrings.length && matched.length >= 2) {
      return matched.map((step) => lowerMap.get(step)!);
    }
  }

  return null;
}

function isLikelyIdColumnName(name: string): boolean {
  return /(?:^id$|_id$|id$|^txn|^order_?no|^invoice|^customer_?id|^user_?id|^sku$|^ref_?no|^code$)/i.test(
    name.trim()
  );
}

function isLikelyRatingColumnName(name: string): boolean {
  return /(?:rating|stars?|satisfaction|nps|score|review_?score|grade|csat)/i.test(name.trim());
}

/**
 * Automatically classify all columns in a cleaned dataset.
 * Respects user manual overrides when provided.
 */
export function classifyColumns(
  columns: string[],
  cleaningResult: CleaningResult,
  overrides: Record<string, ColumnType | 'SKIP'> = {}
): ColumnProfile[] {
  const { cleanedRows, columnMeta } = cleaningResult;
  const rowCount = cleanedRows.length;

  return columns.map((colName) => {
    const meta = columnMeta[colName];
    const override = overrides[colName];

    const nonNullValues: { rowIdx: number; raw: string | number | boolean }[] = [];
    for (let i = 0; i < rowCount; i++) {
      const v = cleanedRows[i][colName];
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        nonNullValues.push({ rowIdx: i, raw: v });
      }
    }

    const validCount = nonNullValues.length;
    const missingCount = rowCount - validCount;
    const missingPct = rowCount > 0 ? (missingCount / rowCount) * 100 : 0;

    const strValues = nonNullValues.map((x) => String(x.raw).trim());
    const freqMap = new Map<string, number>();
    for (const s of strValues) {
      freqMap.set(s, (freqMap.get(s) ?? 0) + 1);
    }
    const uniqueValues = Array.from(freqMap.keys());
    const uniqueCount = uniqueValues.length;
    const uniquenessRatio = validCount > 0 ? uniqueCount / validCount : 0;

    let detectedType: ColumnType = 'Nominal';
    let confidence = 75;
    let ordinalOrder: string[] | undefined;
    let skipped = false;
    let skipReason: string | undefined;

    if (validCount === 0) {
      detectedType = 'Free Text';
      confidence = 20;
      skipped = true;
      skipReason = `Skipped ${colName} — column is completely blank`;
    } else {
      // Check Date/Time
      const dateVals = strValues.filter((s) => parseDateText(s, true) !== null);
      const dateRatio = dateVals.length / validCount;

      // Check Numbers
      const numEntries: { rowIdx: number; val: number }[] = [];
      for (const item of nonNullValues) {
        if (typeof item.raw === 'number' && Number.isFinite(item.raw)) {
          numEntries.push({ rowIdx: item.rowIdx, val: item.raw });
        } else if (!meta.isCodePhoneOrYear) {
          const p = parseNumericText(item.raw);
          if (p) numEntries.push({ rowIdx: item.rowIdx, val: p.value });
        }
      }
      const numRatio = numEntries.length / validCount;

      // Check Boolean (ONLY true two-state values — never text category columns like UPI/Card)
      const sortedLowerPair = uniqueValues
        .map((v) => v.toLowerCase())
        .sort()
        .join('|');
      const isCategoryNamedCol =
        /(?:payment|mode|method|channel|category|city|region|branch|dept|department|gender|sex|diet|cuisine|brand|source|medium|type)$/i.test(
          colName.trim()
        );
      const isKnownBoolPair =
        uniqueCount === 2 &&
        BOOLEAN_PAIRS.has(sortedLowerPair) &&
        (!isCategoryNamedCol || CORE_BOOLEAN_PAIRS.has(sortedLowerPair));

      // Check Ordinal known strings
      const matchedOrdinalScale = detectOrdinalScale(uniqueValues, colName);

      // Check rating stored as 1-5 numbers (use loop instead of spread to handle large datasets safely)
      const allIntegers =
        numEntries.length === validCount && numEntries.every((x) => Number.isInteger(x.val));
      let minNum = numEntries.length > 0 ? numEntries[0].val : 0;
      let maxNum = numEntries.length > 0 ? numEntries[0].val : 0;
      for (let idx = 1; idx < numEntries.length; idx++) {
        const v = numEntries[idx].val;
        if (v < minNum) minNum = v;
        if (v > maxNum) maxNum = v;
      }
      const isOneToFiveRating =
        allIntegers &&
        minNum >= 1 &&
        maxNum <= 5 &&
        uniqueCount >= 3 &&
        uniqueCount <= 5 &&
        (isLikelyRatingColumnName(colName) ||
          (!meta.hasCurrency && !/(?:qty|quantity|count|items|units|rooms|seats)/i.test(colName)));

      // Check PIN codes / Phone numbers / Years — NEVER Continuous!
      if (meta.isCodePhoneOrYear) {
        if (/(?:phone|mobile|contact|aadhaar|account_?no)/i.test(colName) && uniquenessRatio > 0.8) {
          detectedType = 'ID';
          confidence = 93;
        } else {
          detectedType = 'Nominal';
          confidence = 91;
        }
      } else if (dateRatio >= 0.85) {
        detectedType = 'Date/Time';
        confidence = Math.min(99, Math.round(85 + dateRatio * 14));
      } else if (
        (isLikelyIdColumnName(colName) && uniquenessRatio >= 0.85) ||
        (uniquenessRatio >= 0.98 && validCount >= 15 && !meta.hasCurrency && numRatio < 0.5)
      ) {
        detectedType = 'ID';
        confidence = isLikelyIdColumnName(colName) ? 98 : 88;
      } else if (isKnownBoolPair) {
        detectedType = 'Boolean';
        confidence = 97;
      } else if (isOneToFiveRating) {
        detectedType = 'Ordinal';
        ordinalOrder = ['1', '2', '3', '4', '5'].filter((v) => freqMap.has(v));
        confidence = isLikelyRatingColumnName(colName) ? 96 : 84;
      } else if (matchedOrdinalScale) {
        detectedType = 'Ordinal';
        ordinalOrder = matchedOrdinalScale;
        confidence = 94;
      } else if (numRatio >= 0.8 || (meta.hasCurrency && numRatio >= 0.65)) {
        const hasDecimals = numEntries.some((x) => !Number.isInteger(x.val));
        if (meta.hasCurrency || meta.hasPercent || hasDecimals || uniqueCount > 25) {
          detectedType = 'Continuous';
          confidence = meta.hasCurrency || meta.hasPercent ? 97 : 92;
        } else {
          detectedType = 'Discrete';
          confidence = 90;
        }
      } else {
        // Textual columns: Nominal vs Free Text vs Ambiguous/Low-confidence
        const avgLen =
          strValues.reduce((sum, s) => sum + s.length, 0) / Math.max(1, strValues.length);
        const avgWords =
          strValues.reduce((sum, s) => sum + s.split(/\s+/).length, 0) /
          Math.max(1, strValues.length);

        // Check for mixed chaotic/mystery column (e.g. col_7 with random numbers + text + symbols)
        const mixedTypesScore = numRatio > 0.25 && numRatio < 0.75;
        const genericColName = /^(?:col|column|field|var|attr|unknown|misc|x|f)_?\d*$/i.test(
          colName.trim()
        );
        const gibberishRatio =
          strValues.filter((s) => /^[^a-zA-Z0-9\s]+$/.test(s) || /^[a-z0-9]{12,}$/i.test(s)).length /
          validCount;

        if ((mixedTypesScore && genericColName) || mixedTypesScore || gibberishRatio > 0.45) {
          detectedType = 'Free Text';
          confidence = mixedTypesScore ? 42 : 48;
          skipped = true;
          skipReason = `Skipped ${colName} — not sure what it is`;
        } else if (avgLen > 45 || avgWords > 6 || (uniquenessRatio > 0.85 && validCount >= 15)) {
          detectedType = 'Free Text';
          confidence = 84;
        } else if (uniqueCount <= Math.max(30, rowCount * 0.4)) {
          detectedType = 'Nominal';
          confidence = uniqueCount <= 15 ? 94 : 85;
        } else {
          detectedType = 'Nominal';
          confidence = 54;
          skipped = true;
          skipReason = `Skipped ${colName} — not sure what it is`;
        }
      }
    }

    // Apply manual user override if present
    let finalType = detectedType;
    let overridden = false;
    if (override === 'SKIP') {
      skipped = true;
      skipReason = `Skipped ${colName} — hidden by you`;
      overridden = true;
    } else if (override) {
      finalType = override;
      confidence = 100;
      skipped = false;
      skipReason = undefined;
      overridden = true;
      if (finalType === 'Ordinal' && !ordinalOrder) {
        ordinalOrder =
          detectOrdinalScale(uniqueValues, colName) ??
          [...uniqueValues].sort((a, b) => {
            const na = Number(a);
            const nb = Number(b);
            if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
            return a.localeCompare(b);
          });
      }
    }

    // Compute profile statistics according to finalType
    const profile: ColumnProfile = {
      name: colName,
      label: humanizeColumnName(colName),
      type: finalType,
      confidence,
      skipped,
      skipReason,
      overridden,
      isCurrency:
        meta.hasCurrency &&
        !meta.hasPercent &&
        (finalType === 'Continuous' || finalType === 'Discrete'),
      isPercentage:
        meta.hasPercent &&
        !meta.hasCurrency &&
        (finalType === 'Continuous' || finalType === 'Discrete'),
      isYearOrCode: meta.isCodePhoneOrYear,
      ordinalOrder,
      missingCount,
      missingPct,
      uniqueCount,
      validCount,
      outlierCount: 0,
      outlierIndices: [],
    };

    // Numeric stats for Continuous, Discrete, and numeric Ordinal (like 1–5 ratings)
    if (
      finalType === 'Continuous' ||
      finalType === 'Discrete' ||
      finalType === 'Ordinal'
    ) {
      const nums: { rowIdx: number; val: number }[] = [];
      for (const item of nonNullValues) {
        if (typeof item.raw === 'number' && Number.isFinite(item.raw)) {
          nums.push({ rowIdx: item.rowIdx, val: item.raw });
        } else {
          const p = parseNumericText(item.raw);
          if (p) nums.push({ rowIdx: item.rowIdx, val: p.value });
        }
      }
      if (nums.length >= Math.max(2, validCount * 0.7)) {
        const stats = computeNumericStats(nums);
        if (stats) {
          profile.min = stats.min;
          profile.max = stats.max;
          profile.mean = stats.mean;
          profile.median = stats.median;
          profile.sum = stats.sum;
          profile.stdDev = stats.stdDev;
          profile.q1 = stats.q1;
          profile.q3 = stats.q3;
          if (finalType === 'Continuous' || finalType === 'Discrete') {
            profile.outlierCount = stats.outlierIndices.length;
            profile.outlierIndices = stats.outlierIndices;
          }
        }
      }
    }

    // Top values for categorical/ordinal/boolean/discrete
    if (
      finalType === 'Nominal' ||
      finalType === 'Ordinal' ||
      finalType === 'Boolean' ||
      finalType === 'Discrete'
    ) {
      const totalDenom = Math.max(1, rowCount);
      const entries = Array.from(freqMap.entries()).map(([value, count]) => ({
        value,
        count,
        pct: (count / totalDenom) * 100,
      }));
      if (finalType === 'Ordinal' && ordinalOrder) {
        entries.sort((a, b) => {
          const ia = ordinalOrder!.indexOf(a.value);
          const ib = ordinalOrder!.indexOf(b.value);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });
      } else {
        entries.sort((a, b) => b.count - a.count);
      }
      profile.topValues = entries.slice(0, 12);
    }

    // Date bounds for Date/Time
    if (finalType === 'Date/Time') {
      const isoDates = strValues
        .map((s) => parseDateText(s, true)?.isoDate)
        .filter((d): d is string => Boolean(d))
        .sort();
      if (isoDates.length > 0) {
        profile.minDate = isoDates[0];
        profile.maxDate = isoDates[isoDates.length - 1];
        profile.dateRangeLabel = formatDateRange(profile.minDate, profile.maxDate) ?? undefined;
      }
    }

    return profile;
  });
}

/**
 * Helper to fetch numeric value from a cleaned row safely.
 */
export function getRowNumber(row: CleanedRow, colName: string): number | null {
  const val = row[colName];
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const p = parseNumericText(val);
    if (p) return p.value;
  }
  return null;
}
