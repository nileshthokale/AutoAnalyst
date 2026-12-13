export type ColumnType =
  | 'Discrete'
  | 'Continuous'
  | 'Nominal'
  | 'Ordinal'
  | 'Date/Time'
  | 'ID'
  | 'Boolean'
  | 'Free Text';

export const ALL_COLUMN_TYPES: ColumnType[] = [
  'Continuous',
  'Discrete',
  'Nominal',
  'Ordinal',
  'Date/Time',
  'ID',
  'Boolean',
  'Free Text',
];

export type IndustryType =
  | 'E-Commerce'
  | 'Food Delivery'
  | 'Banking'
  | 'Weather'
  | 'Education'
  | 'HR & People'
  | 'Healthcare'
  | 'Marketing'
  | 'General Business';

export type RawRow = Record<string, unknown>;
export type CleanedCell = string | number | boolean | null;
export type CleanedRow = Record<string, CleanedCell>;

export interface DetailSamplingInfo {
  totalRows: number;
  sampledRows: number;
  device: 'mobile';
}

export interface AnalysisProgress {
  stageIndex: number; // 0..5
  phase: string;
  processedRows: number;
  totalRows?: number;
  percent: number; // 0..100
}

export interface Layer1CategoryTotal {
  value: string;
  count: number;
  pct: number;
  totalsByMeasure?: Record<string, number>;
}

export interface Layer1ColumnStats {
  name: string;
  validCount: number;
  missingCount: number;
  missingPct: number;
  numericCount: number;
  sum?: number;
  mean?: number;
  min?: number;
  max?: number;
  stdDev?: number;
  minDate?: string;
  maxDate?: string;
  uniqueCount?: number;
  topCategories?: Layer1CategoryTotal[];
}

export interface Layer1Summary {
  rawRowCount: number;
  cleanRowCount: number;
  summaryRowsRemoved: number;
  duplicateRowsRemoved: number;
  brokenValuesFixed: number;
  missingCellsTotal: number;
  totalCells: number;
  columns: Record<string, Layer1ColumnStats>;
}

export interface ParsedDataset {
  fileName: string;
  fileFormat: 'CSV' | 'Excel' | 'JSON' | 'XML' | 'Sample';
  columns: string[];
  rows: RawRow[];
}

export interface ColumnProfile {
  name: string;
  label: string;
  type: ColumnType;
  confidence: number; // 0 to 100
  skipped: boolean;
  skipReason?: string;
  overridden?: boolean;
  isCurrency: boolean;
  isPercentage: boolean;
  isYearOrCode: boolean;
  ordinalOrder?: string[];
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  validCount: number;
  outlierCount: number;
  outlierIndices: number[];
  // Numeric stats (for Continuous, Discrete, or numeric Ordinal)
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  sum?: number;
  stdDev?: number;
  q1?: number;
  q3?: number;
  // Categorical stats
  topValues?: { value: string; count: number; pct: number }[];
  // Date stats
  minDate?: string; // YYYY-MM-DD
  maxDate?: string; // YYYY-MM-DD
  dateRangeLabel?: string;
}

export interface CleaningAction {
  id: string;
  category:
    | 'sampling'
    | 'duplicates'
    | 'summary_rows'
    | 'numbers'
    | 'dates'
    | 'missing'
    | 'outliers'
    | 'columns';
  summary: string;
  detail: string;
  count: number;
}

export interface HealthIssue {
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
}

export interface HealthScoreBreakdownItem {
  key: 'missing' | 'duplicates' | 'broken' | 'outliers' | 'skipped';
  label: string;
  /** Points deducted (0–35), rounded to 1 decimal. */
  penalty: number;
  /** Plain-words explanation built from the file's real numbers. */
  detail: string;
}

export interface HealthScore {
  score: number; // 0-100
  label: 'Excellent' | 'Good' | 'Fair' | 'Needs Attention';
  completenessPct: number;
  duplicateRowsRemoved: number;
  brokenValuesFixed: number;
  outlierValuesFlagged: number;
  issues: HealthIssue[];
  /** One row per penalty in the score formula; always 5 items when present. */
  breakdown: HealthScoreBreakdownItem[];
  /** True when the 18-point floor lifted the score above the raw total. */
  floorApplied: boolean;
}

export interface TopProductItem {
  /** Group name (product, restaurant, category…). */
  name: string;
  /** Money sum for the group, or row count when there is no money column. */
  value: number;
  /** Rows in this group. */
  count: number;
  /** Share of the metric total, in percent. */
  sharePct: number;
}

export interface TopProductsRanking {
  /** e.g. "Top Products", "Top Restaurants", "Top Categories". */
  title: string;
  /** Label of the grouped column, e.g. "Product". */
  columnLabel: string;
  /** Label of the ranked metric, e.g. "Total Price (₹)" or "Orders". */
  metricLabel: string;
  /** True when value is money; false when it is a row count. */
  isCurrency: boolean;
  /** Grand total of the metric across all groups. */
  total: number;
  /** How many distinct groups exist (items shows at most 10). */
  groupCount: number;
  /** Top 10 groups, highest first. */
  items: TopProductItem[];
}

export interface PeriodComparison {
  metricLabel: string;
  dateColumnLabel: string;
  latestPeriodLabel: string;
  previousPeriodLabel: string;
  latestValue: number;
  previousValue: number;
  changePct: number;
  direction: 'up' | 'down' | 'flat';
  isCurrency: boolean;
  aggregation?: 'sum' | 'avg';
  isPartialPeriod?: boolean;
  latestDaysCovered?: number;
  previousDaysCovered?: number;
  unitSuffix?: string;
  summarySentence: string;
  basis: string;
}

export interface ManagerQuestion {
  id: string;
  question: string;
  answer: string;
  highlightValue: string;
  trendDirection?: 'up' | 'down' | 'neutral';
  basis: string;
}

export type InsightKind =
  | 'dominance'
  | 'trend'
  | 'group_gap'
  | 'relationship'
  | 'anomaly_day'
  | 'outlier';

export interface KeyInsight {
  id: string;
  kind: InsightKind;
  categoryLabel: string;
  headline: string;
  explanation: string;
  impactTone: 'positive' | 'warning' | 'neutral';
  basis: string;
  calculation: string;
}

export type ChartKind =
  | 'histogram'
  | 'bar'
  | 'ordered_bar'
  | 'line_trend'
  | 'ranked_bar'
  | 'scatter'
  | 'box_plot'
  | 'correlation_heatmap'
  | 'donut';

export interface BoxPlotSpec {
  min: number;
  whiskerLow: number;
  q1: number;
  median: number;
  q3: number;
  whiskerHigh: number;
  max: number;
  iqr: number;
  outliers: number[];
  outlierCount: number;
  count: number;
}

export interface CorrelationHeatmapSpec {
  labels: string[];
  shortLabels: string[];
  matrix: number[][];
  strongestPair?: {
    labelA: string;
    labelB: string;
    r: number;
  };
}

export interface ChartDataPoint {
  label: string;
  shortLabel?: string;
  value: number;
  secondaryValue?: number;
  count?: number;
  x?: number;
  y?: number;
  meta?: string;
}

export interface ChartSpec {
  id: string;
  kind: ChartKind;
  title: string;
  subtitle: string;
  xLabel: string;
  yLabel: string;
  isCurrencyY?: boolean;
  isCurrencyX?: boolean;
  isPercentageY?: boolean;
  data: ChartDataPoint[];
  basis: string;
  highlightIndex?: number;
  trendSlope?: number;
  boxPlot?: BoxPlotSpec;
  heatmap?: CorrelationHeatmapSpec;
  donutTotal?: number;
  entityNoun?: string;
}

export interface PrimaryMetricSummary {
  label: string;
  formattedValue: string;
  exactValue?: number;
  formattedExactValue?: string;
  sublabel: string;
}

export interface MoneyColumnTotal {
  columnName: string;
  label: string;
  total: number;
  formattedTotal: string;
  formattedExactTotal: string;
  mean: number;
  formattedMean: string;
  validCount: number;
  isPrimary: boolean;
}

export interface AnomalyAlert {
  id: string;
  columnName: string;
  columnLabel: string;
  count: number;
  highestValue: string;
  typicalRange: string;
  summary: string;
}

export interface CorrelationPair {
  id: string;
  colALabel: string;
  colBLabel: string;
  direction: 'same' | 'opposite';
  strengthLabel: 'Very strong' | 'Strong' | 'Moderate';
  strengthPct: number;
  summary: string;
  basis: string;
}

export interface AnalysisReport {
  id: string;
  generatedAt: string;
  fileName: string;
  fileFormat: ParsedDataset['fileFormat'];
  industry: IndustryType;
  industryConfidence: number;
  rowCountRaw: number;
  rowCountClean: number;
  detailRowCount?: number;
  detailSampling?: DetailSamplingInfo;
  layer1?: Layer1Summary;
  columnCount: number;
  dateRangeLabel: string | null;
  entityNoun: string; // e.g., "orders", "transactions", "records"
  primaryMetric: PrimaryMetricSummary | null;
  moneySummary: MoneyColumnTotal[];
  health: HealthScore;
  cleaningLog: CleaningAction[];
  skippedColumns: { name: string; reason: string; confidence: number }[];
  columns: ColumnProfile[];
  cleanedRows: CleanedRow[];
  periodComparison: PeriodComparison | null;
  periodComparisonNote?: string | null;
  managerQuestions: ManagerQuestion[];
  insights: KeyInsight[];
  anomalyAlerts: AnomalyAlert[];
  topCorrelations: CorrelationPair[];
  charts: ChartSpec[];
  /** Ranked top-10 products/restaurants/categories, or null when no product-like column exists. */
  topProducts: TopProductsRanking | null;
}

export interface UserProfile {
  mode: 'live' | 'local';
  name: string;
  email: string;
  role: 'Student' | 'Data Analyst' | 'Business';
  photo?: string;
  authProvider?: 'google' | 'email' | 'form';
  sessionToken?: string;
}
