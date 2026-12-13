import { formatIndianNumber, formatMeasure, formatPercent } from './formatters';
import type { AnalysisReport, ChartSpec } from './types';

export type DashboardStyle = 'executive' | 'analyst' | 'visual' | 'present' | 'compact';

export type DashboardSectionKey =
  | 'insights'
  | 'questions'
  | 'alerts'
  | 'charts'
  | 'correlations'
  | 'health'
  | 'columnExplorer'
  | 'dataPreview'
  | 'topProducts';

export type DashboardSectionVisibility = Record<DashboardSectionKey, boolean>;

export interface DashboardPreferences {
  style: DashboardStyle;
  sections: DashboardSectionVisibility;
}

export const DASHBOARD_PREFS_STORAGE_KEY = 'autoanalyst-dashboard-prefs';

export const DASHBOARD_STYLES: {
  id: DashboardStyle;
  label: string;
  description: string;
}[] = [
  {
    id: 'executive',
    label: 'Executive',
    description: 'KPIs first, headline finding, Top 3 insights, and 2 key charts.',
  },
  {
    id: 'analyst',
    label: 'Analyst',
    description: 'Full detailed workspace with all charts, signals, health, and tables.',
  },
  {
    id: 'visual',
    label: 'Visual',
    description: 'Large chart-first showcase with one-line takeaways under every visual.',
  },
  {
    id: 'present',
    label: 'Present',
    description: 'Full-screen dark slide deck with arrow and keyboard navigation.',
  },
  {
    id: 'compact',
    label: 'Compact',
    description: 'Dense spreadsheet-style tables and numeric grids on minimal space.',
  },
];

export const DASHBOARD_SECTION_ITEMS: {
  key: DashboardSectionKey;
  label: string;
}[] = [
  { key: 'insights', label: 'Key Insights' },
  { key: 'questions', label: 'Manager Questions' },
  { key: 'alerts', label: 'Anomaly Alerts' },
  { key: 'charts', label: 'Charts' },
  { key: 'correlations', label: 'Correlations' },
  { key: 'health', label: 'Data Health & Cleaning Summary' },
  { key: 'columnExplorer', label: 'Column Explorer' },
  { key: 'dataPreview', label: 'Data Preview' },
  { key: 'topProducts', label: 'Top Products' },
];

export const DEFAULT_SECTION_VISIBILITY: DashboardSectionVisibility = {
  insights: true,
  questions: true,
  alerts: true,
  charts: true,
  correlations: true,
  health: true,
  columnExplorer: true,
  dataPreview: true,
  topProducts: true,
};

export const DEFAULT_DASHBOARD_PREFERENCES: DashboardPreferences = {
  style: 'executive',
  sections: { ...DEFAULT_SECTION_VISIBILITY },
};

const VALID_STYLE_IDS = new Set<DashboardStyle>(DASHBOARD_STYLES.map((s) => s.id));

export function loadDashboardPreferences(): DashboardPreferences {
  if (typeof window === 'undefined') {
    return {
      style: DEFAULT_DASHBOARD_PREFERENCES.style,
      sections: { ...DEFAULT_SECTION_VISIBILITY },
    };
  }
  try {
    const raw = window.localStorage.getItem(DASHBOARD_PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        style: DEFAULT_DASHBOARD_PREFERENCES.style,
        sections: { ...DEFAULT_SECTION_VISIBILITY },
      };
    }
    const parsed = JSON.parse(raw) as Partial<DashboardPreferences>;
    const style: DashboardStyle =
      parsed.style && VALID_STYLE_IDS.has(parsed.style)
        ? parsed.style
        : DEFAULT_DASHBOARD_PREFERENCES.style;

    const sections: DashboardSectionVisibility = { ...DEFAULT_SECTION_VISIBILITY };
    if (parsed.sections && typeof parsed.sections === 'object') {
      for (const item of DASHBOARD_SECTION_ITEMS) {
        if (typeof parsed.sections[item.key] === 'boolean') {
          sections[item.key] = parsed.sections[item.key];
        }
      }
    }

    return { style, sections };
  } catch {
    return {
      style: DEFAULT_DASHBOARD_PREFERENCES.style,
      sections: { ...DEFAULT_SECTION_VISIBILITY },
    };
  }
}

export function saveDashboardPreferences(prefs: DashboardPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DASHBOARD_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Picks the 2 most important charts for Executive view:
 * prefers a Time Trend + Ranked Comparison pair when available, otherwise top 2 in order.
 */
export function selectExecutiveCharts(charts: ChartSpec[]): ChartSpec[] {
  if (charts.length <= 2) return charts;
  const picked: ChartSpec[] = [];
  const preferredOrder: ChartSpec['kind'][] = [
    'line_trend',
    'ranked_bar',
    'donut',
    'ordered_bar',
    'box_plot',
    'correlation_heatmap',
    'bar',
    'scatter',
    'histogram',
  ];

  for (const kind of preferredOrder) {
    const found = charts.find((c) => c.kind === kind && !picked.includes(c));
    if (found) {
      picked.push(found);
      if (picked.length === 2) return picked;
    }
  }

  for (const c of charts) {
    if (!picked.includes(c)) {
      picked.push(c);
      if (picked.length === 2) break;
    }
  }
  return picked;
}

/**
 * Generates a concise one-line takeaway for a chart based strictly on its parsed data points.
 */
export function buildChartTakeaway(chart: ChartSpec): string {
  if (chart.kind === 'box_plot' && chart.boxPlot) {
    const bp = chart.boxPlot;
    const medianStr = formatMeasure(bp.median, {
      isCurrency: chart.isCurrencyY ?? chart.isCurrencyX,
      isPercentage: chart.isPercentageY,
      compact: false,
    });
    if (bp.outlierCount === 0) {
      return `Median ${chart.xLabel} is ${medianStr} with 0 outliers outside the typical range.`;
    }
    return `Median ${chart.xLabel} is ${medianStr} with ${formatIndianNumber(bp.outlierCount)} ${bp.outlierCount === 1 ? 'outlier' : 'outliers'} flagged outside the typical range.`;
  }

  if (chart.kind === 'correlation_heatmap' && chart.heatmap) {
    const sp = chart.heatmap.strongestPair;
    if (sp) {
      const sign = sp.r >= 0 ? '+' : '−';
      const absStr = Math.abs(sp.r).toFixed(2);
      const direction =
        sp.r >= 0.25
          ? 'move together'
          : sp.r <= -0.25
            ? 'move in opposite directions'
            : 'show the clearest link';
      return `Strongest pair: ${sp.labelA} and ${sp.labelB} ${direction} (r = ${sign}${absStr}).`;
    }
    return chart.subtitle;
  }

  if (chart.kind === 'donut' && chart.data.length > 0) {
    const total = chart.donutTotal ?? chart.data.reduce((s, d) => s + d.value, 0);
    const peak = chart.data.reduce((b, d) => (d.value > b.value ? d : b), chart.data[0]);
    const sharePct = total > 0 ? (peak.value / total) * 100 : 0;
    const noun = chart.entityNoun ?? 'records';
    return `${peak.label} is the largest share at ${formatPercent(sharePct)} of ${formatIndianNumber(total)} ${noun}.`;
  }

  if (chart.data.length === 0) return chart.subtitle;

  if (chart.kind === 'line_trend' && chart.data.length >= 2) {
    const first = chart.data[0];
    const last = chart.data[chart.data.length - 1];
    const peak = chart.data.reduce((b, d) => (d.value > b.value ? d : b), chart.data[0]);
    const dir =
      last.value > first.value
        ? 'trended upward'
        : last.value < first.value
          ? 'eased downward'
          : 'stayed flat';
    return `${chart.yLabel} ${dir} from ${first.label} to ${last.label}, peaking in ${peak.label}.`;
  }

  if (chart.kind === 'ranked_bar' || chart.kind === 'bar' || chart.kind === 'ordered_bar') {
    const peak = chart.data.reduce((b, d) => (d.value > b.value ? d : b), chart.data[0]);
    const total = chart.data.reduce((sum, d) => sum + (d.value > 0 ? d.value : 0), 0);
    if (total > 0 && chart.data.length >= 2) {
      const share = Math.round((peak.value / total) * 100);
      return `${peak.label} leads all ${chart.data.length} groups at ${share}% of the plotted total.`;
    }
    return `${peak.label} stands out as the highest group across ${chart.xLabel}.`;
  }

  if (chart.kind === 'histogram') {
    const peak = chart.data.reduce((b, d) => (d.value > b.value ? d : b), chart.data[0]);
    return `Most entries cluster in the ${peak.label} range (${peak.value} records).`;
  }

  return chart.subtitle;
}

/**
 * Serious anomaly alerts surfaced in Executive red-flag strip.
 */
export function getSeriousAnomalyAlerts(report: AnalysisReport) {
  return report.anomalyAlerts.filter((a) => a.count > 0);
}

/**
 * Guests on live mode may create share links for built-in Sample reports without signing in;
 * non-sample reports remain sign-in gated for guests.
 */
export function shouldRequireSignInForShare(
  isGuestMode: boolean,
  fileFormat: AnalysisReport['fileFormat']
): boolean {
  return Boolean(isGuestMode && fileFormat !== 'Sample');
}
