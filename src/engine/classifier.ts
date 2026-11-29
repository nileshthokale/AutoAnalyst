import {
  computeNumericStats,
  extractFastIsoDate,
  parseDateText,
  parseNumericText,
} from './cleaner';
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
 * - Uses Layer 2 detail rows for distribution/quartiles/outliers & classification heuristics.
 * - Overlays exact Layer 1 full-file aggregates (row counts, missing counts, sum/mean/min/max/stdDev,
 *   date range, top category counts) so headline totals are ALWAYS exact across the full file on every device.
 * - Respects user manual overrides when provided.
 */
export function classifyColumns(
  columns: string[],
  cleaningResult: CleaningResult,
  overrides: Record<string, ColumnType | 'SKIP'> = {}
): ColumnProfile[] {
  const { cleanedRows, columnMeta, layer1, detailSampling } = cleaningResult;
  const rowCount = cleanedRows.length;

  return columns.map((colName) => {
    const meta = columnMeta[colName];
    const l1Col = layer1?.columns?.[colName];
    const override = overrides[colName];

    // Single pass over detail rows for this column
    const numEntries: { rowIdx: number; val: number }[] = [];
    const freqMap = new Map<string, number>();
    let validCount = 0;
    let dateCount = 0;
    let allIntegers = true;
    let minNum = Infinity;
    let maxNum = -Infinity;
    let minIsoDate: string | null = null;
    let maxIsoDate: string | null = null;
    let totalStrLen = 0;
    let totalWords = 0;
    let gibberishCount = 0;

    const isNumberMode = meta.mode === 'number' && !meta.isCodePhoneOrYear;
    const isDateMode = meta.mode === 'date' && !meta.isCodePhoneOrYear;

    for (let i = 0; i < rowCount; i++) {
      const v = cleanedRows[i][colName];
      if (v === null || v === undefined) continue;

      if (typeof v === 'number') {
        if (!Number.isFinite(v)) continue;
        validCount++;
        const s = String(v);
        freqMap.set(s, (freqMap.get(s) ?? 0) + 1);
        if (!meta.isCodePhoneOrYear) {
          numEntries.push({ rowIdx: i, val: v });
          if (v < minNum) minNum = v;
          if (v > maxNum) maxNum = v;
          if (allIntegers && !Number.isInteger(v)) allIntegers = false;
        }
        continue;
      }

      const s = typeof v === 'string' ? v.trim() : String(v).trim();
      if (s === '') continue;
      validCount++;
      freqMap.set(s, (freqMap.get(s) ?? 0) + 1);

      if (isDateMode) {
        const iso = extractFastIsoDate(s) ?? parseDateText(s, true)?.isoDate ?? null;
        if (iso) {
          dateCount++;
          if (minIsoDate === null || iso < minIsoDate) minIsoDate = iso;
          if (maxIsoDate === null || iso > maxIsoDate) maxIsoDate = iso;
        }
        continue;
      }

      if (!isNumberMode) {
        // Fast check for dates only when string looks remotely date-like (contains digit)
        if (s.length >= 6 && s.length <= 40 && /\d/.test(s)) {
          const iso = extractFastIsoDate(s) ?? parseDateText(s, true)?.isoDate ?? null;
          if (iso) {
            dateCount++;
            if (minIsoDate === null || iso < minIsoDate) minIsoDate = iso;
            if (maxIsoDate === null || iso > maxIsoDate) maxIsoDate = iso;
          }
        }
      }

      if (!meta.isCodePhoneOrYear) {
        const p = parseNumericText(s);
        if (p) {
          numEntries.push({ rowIdx: i, val: p.value });
          if (p.value < minNum) minNum = p.value;
          if (p.value > maxNum) maxNum = p.value;
          if (allIntegers && !Number.isInteger(p.value)) allIntegers = false;
        }
      }

      totalStrLen += s.length;
      // Count words cheaply without allocating split arrays on huge columns
      let words = 1;
      let inSpace = false;
      for (let k = 0; k < s.length; k++) {
        const ch = s.charCodeAt(k);
        const isWs = ch === 32 || ch === 9 || ch === 10 || ch === 13;
        if (isWs) {
          if (!inSpace) {
            words++;
            inSpace = true;
          }
        } else {
          inSpace = false;
        }
      }
      totalWords += words;
      if (/^[^a-zA-Z0-9\s]+$/.test(s) || /^[a-z0-9]{12,}$/i.test(s)) {
        gibberishCount++;
      }
    }

    const detailMissingCount = rowCount - validCount;
    const detailMissingPct = rowCount > 0 ? (detailMissingCount / rowCount) * 100 : 0;

    // Layer 1 full-file exact counts (identical to detail on desktop; exact full-file on mobile)
    const fullValidCount = l1Col ? l1Col.validCount : validCount;
    const fullMissingCount = l1Col ? l1Col.missingCount : detailMissingCount;
    const fullMissingPct = l1Col ? l1Col.missingPct : detailMissingPct;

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
      const dateRatio = dateCount / validCount;
      const numRatio = numEntries.length / validCount;

      // Check Boolean (ONLY true two-state values — never text category columns like UPI/Card)
      const sortedLowerPair =
        uniqueCount === 2
          ? uniqueValues
              .map((v) => v.toLowerCase())
              .sort()
              .join('|')
          : '';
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

      // Check rating stored as 1-5 numbers
      const isOneToFiveRating =
        numEntries.length === validCount &&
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
        const hasDecimals = !allIntegers;
        if (meta.hasCurrency || meta.hasPercent || hasDecimals || uniqueCount > 25) {
          detectedType = 'Continuous';
          confidence = meta.hasCurrency || meta.hasPercent ? 97 : 92;
        } else {
          detectedType = 'Discrete';
          confidence = 90;
        }
      } else {
        // Textual columns: Nominal vs Free Text vs Ambiguous/Low-confidence
        const avgLen = totalStrLen / Math.max(1, validCount);
        const avgWords = totalWords / Math.max(1, validCount);

        const mixedTypesScore = numRatio > 0.25 && numRatio < 0.75;
        const genericColName = /^(?:col|column|field|var|attr|unknown|misc|x|f)_?\d*$/i.test(
          colName.trim()
        );
        const gibberishRatio = gibberishCount / validCount;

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
      missingCount: fullMissingCount,
      missingPct: fullMissingPct,
      uniqueCount:
        detailSampling && l1Col?.uniqueCount !== undefined ? l1Col.uniqueCount : uniqueCount,
      validCount: fullValidCount,
      outlierCount: 0,
      outlierIndices: [],
    };

    // Numeric stats for Continuous, Discrete, and numeric Ordinal (like 1–5 ratings)
    if (
      finalType === 'Continuous' ||
      finalType === 'Discrete' ||
      finalType === 'Ordinal'
    ) {
      // If meta.isCodePhoneOrYear was true (so numEntries wasn't populated) and user overrode to numeric, parse now
      let nums = numEntries;
      if (meta.isCodePhoneOrYear) {
        nums = [];
        for (let i = 0; i < rowCount; i++) {
          const v = cleanedRows[i][colName];
          if (typeof v === 'number' && Number.isFinite(v)) {
            nums.push({ rowIdx: i, val: v });
          } else if (v !== null && v !== undefined) {
            const p = parseNumericText(v);
            if (p) nums.push({ rowIdx: i, val: p.value });
          }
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

      // Layer 1 exact full-file headline numeric totals (always exact on every device, including mobile >30k)
      if (l1Col && l1Col.numericCount > 0 && l1Col.sum !== undefined) {
        profile.sum = l1Col.sum;
        profile.mean = l1Col.mean;
        profile.min = l1Col.min;
        profile.max = l1Col.max;
        if (l1Col.stdDev !== undefined) {
          profile.stdDev = l1Col.stdDev;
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
      if (detailSampling && l1Col?.topCategories && l1Col.topCategories.length > 0) {
        const entries = l1Col.topCategories.map((c) => ({
          value: c.value,
          count: c.count,
          pct: c.pct,
        }));
        if (finalType === 'Ordinal' && ordinalOrder) {
          entries.sort((a, b) => {
            const ia = ordinalOrder!.indexOf(a.value);
            const ib = ordinalOrder!.indexOf(b.value);
            return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
          });
        }
        profile.topValues = entries.slice(0, 12);
      } else {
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
    }

    // Date bounds for Date/Time (exact full-file Layer 1 date range)
    if (finalType === 'Date/Time') {
      const finalMin = l1Col?.minDate ?? minIsoDate;
      const finalMax = l1Col?.maxDate ?? maxIsoDate;
      if (finalMin && finalMax) {
        profile.minDate = finalMin;
        profile.maxDate = finalMax;
        profile.dateRangeLabel = formatDateRange(finalMin, finalMax) ?? undefined;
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
