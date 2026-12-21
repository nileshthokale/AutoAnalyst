import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCustomHistogramChart,
  buildPairedScatterChart,
  buildStandaloneBoxPlotChart,
  buildStdDevSteps,
  computeCorrelation,
  computeDescriptiveStatistics,
  computeLinearRegression,
  computeMeanMedianMode,
  extractNumericColumnsFromDataset,
  formatCorrelationAsText,
  formatDescriptiveStatsAsText,
  formatMeanMedianModeAsText,
  formatRegressionAsText,
  formatStatNumber,
  formatStdDevAsText,
  parseMiniToolInput,
} from '../engine/miniTools';
import type { MiniToolDataset } from '../engine/miniTools';
import type { GuideSlug, MiniToolId } from '../engine/routes';
import { FriendlyFileError } from '../engine/uploadLimits';
import { InteractiveChartCard } from './InteractiveChartsSection';
import { HeroBlock, HeroLines, ScrollReveal } from './MotionPrimitives';
import { StatisticalTestWorkbench } from './StatisticalTestWorkbench';

interface MiniToolsPageProps {
  toolId: MiniToolId;
  onNavigatePath: (path: string) => void;
  onAnalyzeFullFile: () => void;
  onExploreSamples: () => void;
}

interface ToolFaq {
  question: string;
  answer: string;
}

interface ToolConfig {
  id: MiniToolId;
  navLabel: string;
  kicker: string;
  h1Lines: string[];
  intro: string;
  exampleLabel: string;
  exampleText: string;
  steps: { num: string; title: string; body: string }[];
  faqs: ToolFaq[];
  relatedGuide: {
    slug: GuideSlug;
    title: string;
    blurb: string;
  };
}

const TOOL_CONFIGS: Record<MiniToolId, ToolConfig> = {
  'histogram-maker': {
    id: 'histogram-maker',
    navLabel: 'Histogram Maker',
    kicker: 'Free Tool · Histogram Generator',
    h1Lines: ['Histogram Maker', 'Free Online Histogram Generator'],
    intro:
      'Paste a list of numbers, copy a column from Excel or Google Sheets, or upload a small CSV/Excel file to generate a clean histogram in seconds. Adjust the bin count live and download a crisp 2x PNG — no sign-up, no coding, computed right inside your browser.',
    exampleLabel: '30 order values (₹)',
    exampleText:
      'Order Value\n420\n580\n640\n710\n790\n850\n920\n980\n1040\n1120\n1180\n1250\n1310\n1390\n1450\n1520\n1600\n1680\n1750\n1840\n1920\n2050\n2180\n2340\n2490\n2680\n2850\n3100\n3420\n3890',
    steps: [
      {
        num: '01',
        title: 'Paste numbers or upload a file',
        body: 'Paste comma-separated numbers, one value per line, a table copied from Excel or Google Sheets, or upload a CSV/Excel file.',
      },
      {
        num: '02',
        title: 'Pick your column & bin count',
        body: 'Choose any numeric column from your table and slide the bin count between 3 and 20 to inspect clusters and skew.',
      },
      {
        num: '03',
        title: 'Download your PNG chart',
        body: 'Click the PNG export button to save a high-resolution image matching your active light or dark theme.',
      },
    ],
    faqs: [
      {
        question: 'How many bins should I choose for a histogram?',
        answer:
          'For 20 to 100 values, 5 to 8 bins usually gives the clearest view of the shape without hiding peaks or creating noisy empty gaps. Use the bin slider to test a few values and watch where the bars settle.',
      },
      {
        question: 'Can I paste currency values like ₹1,200 or multi-column tables?',
        answer:
          'Yes. The parser automatically strips currency symbols (₹, Rs., $), commas, and trailing "/-" marks, and lets you select any numeric column when you paste a multi-column table from Excel or Google Sheets.',
      },
      {
        question: 'Is my data uploaded to a server when I make a histogram?',
        answer:
          'No. Every bin calculation and PNG image export happens locally inside your browser tab. Nothing is uploaded or stored on our servers.',
      },
    ],
    relatedGuide: {
      slug: 'how-to-analyze-csv-file-online',
      title: 'How to Analyze a CSV File Online (Free, No Coding)',
      blurb: 'Learn the complete 5-step process to clean, chart, and report on a full spreadsheet.',
    },
  },
  'box-plot-maker': {
    id: 'box-plot-maker',
    navLabel: 'Box Plot Maker',
    kicker: 'Free Tool · Box & Whisker Plot',
    h1Lines: ['Box Plot Maker', 'Free Online Box Plot Generator'],
    intro:
      'Turn any column of numbers into a Tukey box-and-whisker plot with exact median, Q1, Q3, interquartile range (IQR), and flagged outliers listed plainly underneath. Export the chart as a 2x PNG with no sign-up required.',
    exampleLabel: 'Delivery times with outliers (min)',
    exampleText:
      'Delivery Minutes\n18\n21\n22\n24\n25\n26\n27\n28\n28\n29\n30\n31\n32\n33\n34\n35\n37\n39\n41\n44\n78\n92',
    steps: [
      {
        num: '01',
        title: 'Paste or upload numeric data',
        body: 'Drop a plain list of numbers, paste rows from a spreadsheet, or upload a CSV or Excel file directly in your browser.',
      },
      {
        num: '02',
        title: 'Inspect quartiles & outliers',
        body: 'See the exact median, Q1, Q3, IQR, Tukey 1.5×IQR whisker bounds, and every flagged outlier value listed clearly.',
      },
      {
        num: '03',
        title: 'Export a crisp 2x PNG',
        body: 'Download the finished box plot as a ready-to-paste PNG graphic for slides, assignments, or manager reviews.',
      },
    ],
    faqs: [
      {
        question: 'How does the box plot detect outliers?',
        answer:
          'It uses the standard Tukey 1.5×IQR rule: any value below Q1 − 1.5×IQR or above Q3 + 1.5×IQR is plotted as an individual outlier dot and listed below the chart.',
      },
      {
        question: 'What do Q1, Median, Q3, and IQR mean?',
        answer:
          'Q1 is the 25th percentile, Median is the 50th percentile (middle value), and Q3 is the 75th percentile. IQR (Q3 minus Q1) shows the spread of the middle 50% of your data.',
      },
      {
        question: 'When should I use a box plot instead of a histogram?',
        answer:
          'Use a box plot whenever you want to highlight extreme outliers, compare median vs. spread quickly, or summarise skewed numbers like invoice amounts or delivery times in one clean horizontal graphic.',
      },
    ],
    relatedGuide: {
      slug: 'how-to-clean-messy-excel-data',
      title: 'How to Clean Messy Excel Data: Duplicates, Blanks, ₹ Amounts & Dates',
      blurb: 'See how outliers, currency text, and duplicate rows affect real Excel spreadsheets.',
    },
  },
  'descriptive-statistics-calculator': {
    id: 'descriptive-statistics-calculator',
    navLabel: 'Stats Calculator',
    kicker: 'Free Tool · Summary Statistics',
    h1Lines: ['Descriptive Statistics', 'Mean, Median & SD Online'],
    intro:
      'Calculate exact descriptive statistics in your browser: count, mean, median, mode, min, max, range, sample variance, sample standard deviation, Q1, Q3, IQR, and skewness. Every figure is computed directly by AutoAnalyst’s deterministic engine — never estimated.',
    exampleLabel: '5-number starter set',
    exampleText: '2, 4, 6, 8, 10',
    steps: [
      {
        num: '01',
        title: 'Enter numbers or paste a table',
        body: 'Type comma-separated numbers like "2, 4, 6, 8, 10", paste a spreadsheet table from Excel or Google Sheets, or upload a file.',
      },
      {
        num: '02',
        title: 'Choose the numeric column',
        body: 'All 13 statistics update automatically as you edit the values or switch columns — zero formulas required.',
      },
      {
        num: '03',
        title: 'Copy results in one click',
        body: 'Click Copy results to put the cleanly formatted summary table on your clipboard for Docs, Slack, email, or reports.',
      },
    ],
    faqs: [
      {
        question: 'Does this calculator use sample or population standard deviation?',
        answer:
          'It reports sample variance and sample standard deviation (dividing by n − 1), matching Microsoft Excel’s STDEV.S / VAR.S, Python pandas, and standard statistics courses.',
      },
      {
        question: 'What happens if no number repeats in my data?',
        answer:
          'When every value appears exactly once (for example, 2, 4, 6, 8, 10), there is no repeated mode and the table clearly shows "No repeated values" instead of picking an arbitrary number.',
      },
      {
        question: 'How is skewness calculated?',
        answer:
          'Skewness uses the adjusted Fisher-Pearson sample moment formula (the same formula as Excel’s SKEW function). Positive values indicate a right tail of high values; negative values indicate a left tail; 0 means symmetric.',
      },
    ],
    relatedGuide: {
      slug: 'what-is-exploratory-data-analysis',
      title: "What Is Exploratory Data Analysis (EDA)? A Beginner's Guide",
      blurb: 'Understand how mean, median, spread, and outliers fit into a complete EDA workflow.',
    },
  },
  'statistical-test-calculator': {
    id: 'statistical-test-calculator',
    navLabel: 'Statistical Tests',
    kicker: 'Free Tool · Hypothesis Testing',
    h1Lines: ['Statistical Test Calculator', 't-Test, Chi-Square & Correlation'],
    intro:
      'Test whether a difference or relationship in your data is real or could just be chance. Switch between one-sample t-test, Welch’s two-sample t-test, paired t-test, Chi-square test of independence, and Pearson correlation — everything runs locally, so your data never leaves your browser.',
    exampleLabel: 'Worked test example',
    exampleText: '31, 34, 29, 35, 32, 33, 36, 30, 34, 33',
    steps: [
      {
        num: '01',
        title: 'Pick the test that matches your question',
        body: 'Choose one-sample t-test, Welch two-sample t-test, paired t-test, Chi-square count table, or Pearson correlation.',
      },
      {
        num: '02',
        title: 'Paste values or upload a table',
        body: 'Paste comma-, space-, or tab-separated numbers (or upload a CSV/Excel file) — or click Try an example to test the worked sample.',
      },
      {
        num: '03',
        title: 'Read the plain-English verdict first',
        body: 'See immediately whether the result is statistically significant at α = 0.05 (two-tailed), alongside exact t / χ² / r, degrees of freedom, and p-value.',
      },
    ],
    faqs: [
      {
        question: 'What is a p-value in plain words?',
        answer:
          'The p-value is the probability of seeing a difference or pattern at least this extreme purely by random chance if there were actually no real effect. Smaller p-values mean stronger evidence against pure chance.',
      },
      {
        question: 'What does "statistically significant" mean?',
        answer:
          'Using the standard 0.05 (5%) threshold with a two-tailed test, p < 0.05 means a result this strong would happen less than 1 time in 20 by chance alone — so it is called statistically significant. It does not automatically mean the difference is large or practically important, nor does it prove cause and effect.',
      },
      {
        question: 'Is my data uploaded to a server when I run a statistical test?',
        answer:
          'No. Every statistical formula and p-value calculation runs inside your browser tab using deterministic TypeScript math — your data never leaves your browser.',
      },
      {
        question: 'When should I use a t-test vs. a Chi-square test?',
        answer:
          'Use a t-test when comparing averages of measured numbers (like revenue, delivery minutes, or test scores). Use a Chi-square test when comparing counts across categories in a table (like how many customers renewed vs. churned across two plans).',
      },
    ],
    relatedGuide: {
      slug: 'what-is-exploratory-data-analysis',
      title: "What Is Exploratory Data Analysis (EDA)? A Beginner's Guide",
      blurb: 'See how summary metrics, distributions, and hypothesis checks fit into everyday analysis.',
    },
  },
  'correlation-coefficient-calculator': {
    id: 'correlation-coefficient-calculator',
    navLabel: 'Correlation Calculator',
    kicker: 'Free Tool · Pearson Correlation',
    h1Lines: ['Correlation Coefficient', 'Calculator — Pearson r Online'],
    intro:
      'Paste two columns of numbers — or upload a CSV/Excel file — and get the Pearson correlation coefficient (r), R², a plain-English strength verdict, and a scatter plot instantly. No sign-up, no formulas, computed privately in your browser.',
    exampleLabel: 'Study hours vs marks',
    exampleText:
      'Study Hours\tMarks\n2\t55\n3\t62\n4\t68\n5\t74\n6\t79\n7\t85\n8\t90\n9\t94',
    steps: [
      {
        num: '01',
        title: 'Paste two columns or upload a file',
        body: 'Copy two numeric columns from Excel or Google Sheets (with headers), or upload a CSV/Excel file. Rows are paired in order.',
      },
      {
        num: '02',
        title: 'Pick your X and Y columns',
        body: 'Choose which column is X and which is Y. The correlation, verdict, and scatter plot update live as you switch.',
      },
      {
        num: '03',
        title: 'Read r and the verdict',
        body: 'r near +1 or −1 means a strong straight-line relationship; r near 0 means almost none. Copy the results in one click.',
      },
    ],
    faqs: [
      {
        question: 'What does the correlation coefficient (r) mean?',
        answer:
          'Pearson r measures how closely two columns follow a straight line, from −1 to +1. +1 is a perfect upward line, −1 is a perfect downward line, and 0 means no straight-line relationship. As a rule of thumb, |r| above 0.7 is strong, 0.5–0.7 is moderate, and below 0.3 is weak.',
      },
      {
        question: 'What is R² and how is it different from r?',
        answer:
          'R² is r squared. It tells you the share of variation in Y that the straight-line relationship with X explains. For example, r = 0.9 gives R² = 0.81, meaning about 81% of the variation in Y moves with X.',
      },
      {
        question: 'Does a high correlation prove cause and effect?',
        answer:
          'No. Two columns can move together because of a third factor, coincidence in a small sample, or reverse causation. Correlation tells you where to look closer — it does not prove that changing X will change Y.',
      },
      {
        question: 'Is my data uploaded to a server?',
        answer:
          'No. The correlation, scatter plot, and every number on this page are computed locally inside your browser tab. Nothing is uploaded or stored.',
      },
    ],
    relatedGuide: {
      slug: 'what-is-exploratory-data-analysis',
      title: "What Is Exploratory Data Analysis (EDA)? A Beginner's Guide",
      blurb: 'See how relationships between columns fit into a complete EDA workflow.',
    },
  },
  'linear-regression-calculator': {
    id: 'linear-regression-calculator',
    navLabel: 'Regression Calculator',
    kicker: 'Free Tool · Linear Regression',
    h1Lines: ['Linear Regression', 'Calculator — Equation & R²'],
    intro:
      'Fit a straight line through two columns of data and get the regression equation (ŷ = a + bx), slope, intercept, R², a scatter plot with trend line, and a prediction box — free, no sign-up, computed in your browser.',
    exampleLabel: 'Ad spend vs sales (₹ thousand)',
    exampleText:
      'Ad Spend\tSales\n10\t42\n15\t55\n20\t61\n25\t74\n30\t82\n35\t95\n40\t104',
    steps: [
      {
        num: '01',
        title: 'Paste X and Y columns',
        body: 'Copy two numeric columns from Excel or Google Sheets, or upload a CSV/Excel file. X is the input, Y is what you want to predict.',
      },
      {
        num: '02',
        title: 'Read the equation and R²',
        body: 'The slope tells you how much Y changes per 1-unit increase in X. R² tells you how much of Y the line explains.',
      },
      {
        num: '03',
        title: 'Predict a new value',
        body: 'Type any X value into the prediction box to see the estimated Y from your line, then copy the full results.',
      },
    ],
    faqs: [
      {
        question: 'What do slope and intercept mean in plain words?',
        answer:
          'The slope is how much Y changes, on average, when X increases by 1. The intercept is the predicted Y when X is 0 — useful for the equation, even if X = 0 never happens in real life.',
      },
      {
        question: 'How do I know if my regression line is trustworthy?',
        answer:
          'Look at R² and the scatter plot together. R² near 1 with points hugging the line means strong predictions inside your data range. Low R² or a curved pattern means a straight line is the wrong model. Avoid predicting far outside the X range you fitted.',
      },
      {
        question: 'Is linear regression the same as correlation?',
        answer:
          'They are related but different. Correlation (r) measures how tightly two columns follow a line. Regression gives you the actual line — an equation you can use to predict Y from a new X value.',
      },
      {
        question: 'Is my data uploaded to a server?',
        answer:
          'No. The regression line, R², scatter plot, and predictions are all computed locally inside your browser tab.',
      },
    ],
    relatedGuide: {
      slug: 'how-to-analyze-csv-file-online',
      title: 'How to Analyze a CSV File Online (Free, No Coding)',
      blurb: 'Learn the complete 5-step process to clean, chart, and report on a full spreadsheet.',
    },
  },
  'mean-median-mode-calculator': {
    id: 'mean-median-mode-calculator',
    navLabel: 'Mean Median Mode',
    kicker: 'Free Tool · Averages',
    h1Lines: ['Mean Median Mode', 'Calculator — With Working'],
    intro:
      'Find the mean (average), median (middle value), and mode (most frequent value) of any list of numbers, with the sorted list and step-by-step working shown. Paste numbers, a spreadsheet column, or ₹ amounts — free, no sign-up.',
    exampleLabel: '10 exam marks',
    exampleText: '72, 85, 90, 85, 78, 92, 85, 88, 76, 95',
    steps: [
      {
        num: '01',
        title: 'Enter your numbers',
        body: 'Type comma-separated numbers, paste a column from Excel or Google Sheets, or upload a CSV/Excel file.',
      },
      {
        num: '02',
        title: 'See all three averages',
        body: 'Mean, median, and mode update instantly, with the sorted list so you can see exactly where the middle value sits.',
      },
      {
        num: '03',
        title: 'Copy the working',
        body: 'Copy a clean summary — count, sum, mean, median, mode, range — for homework, reports, or messages.',
      },
    ],
    faqs: [
      {
        question: 'What is the difference between mean, median, and mode?',
        answer:
          'The mean is the arithmetic average (sum ÷ count). The median is the middle value after sorting. The mode is the value that appears most often. For skewed data like salaries, the median is usually the fairer "typical" value because a few huge numbers pull the mean up.',
      },
      {
        question: 'What if no number repeats, or two numbers tie for mode?',
        answer:
          'If every value appears once, there is no mode and the calculator says so plainly. If two or more values tie for the highest frequency, all of them are listed as modes (bimodal or multimodal data).',
      },
      {
        question: 'Can I paste ₹ amounts or a full spreadsheet table?',
        answer:
          'Yes. Currency symbols (₹, Rs., $), thousand commas, and trailing "/-" marks are stripped automatically, and multi-column tables let you pick any numeric column.',
      },
    ],
    relatedGuide: {
      slug: 'what-is-exploratory-data-analysis',
      title: "What Is Exploratory Data Analysis (EDA)? A Beginner's Guide",
      blurb: 'Understand how averages, spread, and outliers fit into a complete EDA workflow.',
    },
  },
  'standard-deviation-calculator': {
    id: 'standard-deviation-calculator',
    navLabel: 'Std Dev Calculator',
    kicker: 'Free Tool · Standard Deviation',
    h1Lines: ['Standard Deviation', 'Calculator — With Steps'],
    intro:
      'Calculate sample and population standard deviation and variance with full step-by-step working — every value, its distance from the mean, and that distance squared. Paste numbers or upload a file; everything runs in your browser.',
    exampleLabel: '5-number starter set',
    exampleText: '2, 4, 6, 8, 10',
    steps: [
      {
        num: '01',
        title: 'Enter your numbers',
        body: 'Type comma-separated numbers, paste a spreadsheet column, or upload a CSV/Excel file.',
      },
      {
        num: '02',
        title: 'Choose sample or population',
        body: 'Use sample (n − 1) when your numbers are a sample of a bigger group — Excel STDEV.S. Use population (n) when you have every value — Excel STDEV.P.',
      },
      {
        num: '03',
        title: 'Check the working table',
        body: 'See each value, its deviation from the mean, and the squared deviation, then copy the final result.',
      },
    ],
    faqs: [
      {
        question: 'Sample or population standard deviation — which one do I need?',
        answer:
          'If your numbers are the complete group (all students in one class, all 12 months of sales), use population SD (divide by n). If they are a sample used to estimate a bigger group (survey responses, quality checks), use sample SD (divide by n − 1). This matches Excel STDEV.P vs STDEV.S.',
      },
      {
        question: 'What does standard deviation tell me in plain words?',
        answer:
          'It is the typical distance of your values from the mean, in the same units as your data. Small SD means values cluster tightly around the average; large SD means they are spread out. For 2, 4, 6, 8, 10 the mean is 6 and sample SD is about 3.16.',
      },
      {
        question: 'How is variance related to standard deviation?',
        answer:
          'Variance is standard deviation squared. It is used in formulas because squared units are easier to work with mathematically, but standard deviation is easier to interpret because it is back in your original units.',
      },
    ],
    relatedGuide: {
      slug: 'how-to-clean-messy-excel-data',
      title: 'How to Clean Messy Excel Data: Duplicates, Blanks, ₹ Amounts & Dates',
      blurb: 'See how spread, outliers, and messy values affect real Excel spreadsheets.',
    },
  },
};

const ALL_TOOLS: MiniToolId[] = [
  'histogram-maker',
  'box-plot-maker',
  'descriptive-statistics-calculator',
  'statistical-test-calculator',
  'correlation-coefficient-calculator',
  'linear-regression-calculator',
  'mean-median-mode-calculator',
  'standard-deviation-calculator',
];

export function MiniToolsPage({
  toolId,
  onNavigatePath,
  onAnalyzeFullFile,
  onExploreSamples,
}: MiniToolsPageProps) {
  const config = TOOL_CONFIGS[toolId];

  const [inputMode, setInputMode] = useState<'paste' | 'upload'>('paste');
  const [rawText, setRawText] = useState<string>(config.exampleText);
  const [uploadedDataset, setUploadedDataset] = useState<MiniToolDataset | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedColName, setSelectedColName] = useState<string>('');
  const [binCount, setBinCount] = useState<number>(6);
  const [selectedYColName, setSelectedYColName] = useState<string>('');
  const [sdMode, setSdMode] = useState<'sample' | 'population'>('sample');
  const [predictX, setPredictX] = useState<string>('');
  const [copiedState, setCopiedState] = useState<'idle' | 'copied'>('idle');
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reset example text and column selection when switching between the 3 mini-tools
  useEffect(() => {
    setRawText(TOOL_CONFIGS[toolId].exampleText);
    setUploadedDataset(null);
    setUploadError(null);
    setInputMode('paste');
    setSelectedColName('');
    setSelectedYColName('');
    setSdMode('sample');
    setPredictX('');
    setBinCount(6);
    setCopiedState('idle');
    setOpenFaqIdx(0);
  }, [toolId]);

  const parsedResult = useMemo<{ dataset: MiniToolDataset | null; error: string | null }>(() => {
    if (inputMode === 'upload') {
      if (uploadError) return { dataset: null, error: uploadError };
      return { dataset: uploadedDataset, error: null };
    }
    try {
      const ds = parseMiniToolInput(rawText);
      return { dataset: ds, error: null };
    } catch (err) {
      if (err instanceof FriendlyFileError) {
        return { dataset: null, error: err.message };
      }
      return {
        dataset: null,
        error: 'Enter at least 2 numeric values or paste a table containing a numeric column.',
      };
    }
  }, [inputMode, rawText, uploadedDataset, uploadError]);

  const activeCol = useMemo(() => {
    const cols = parsedResult.dataset?.numericColumns ?? [];
    if (cols.length === 0) return null;
    return cols.find((c) => c.name === selectedColName) ?? cols[0];
  }, [parsedResult.dataset, selectedColName]);

  const histogramChart = useMemo(() => {
    if (toolId !== 'histogram-maker' || !activeCol) return null;
    try {
      return buildCustomHistogramChart(activeCol, binCount);
    } catch {
      return null;
    }
  }, [toolId, activeCol, binCount]);

  const boxPlotResult = useMemo(() => {
    if (toolId !== 'box-plot-maker' || !activeCol) return null;
    try {
      return buildStandaloneBoxPlotChart(activeCol);
    } catch {
      return null;
    }
  }, [toolId, activeCol]);

  const descriptiveStats = useMemo(() => {
    if (toolId !== 'descriptive-statistics-calculator' || !activeCol) return null;
    try {
      return computeDescriptiveStatistics(activeCol.values);
    } catch {
      return null;
    }
  }, [toolId, activeCol]);

  const isPairedTool =
    toolId === 'correlation-coefficient-calculator' || toolId === 'linear-regression-calculator';

  const yCol = useMemo(() => {
    const cols = parsedResult.dataset?.numericColumns ?? [];
    if (cols.length === 0) return null;
    return (
      cols.find((c) => c.name === selectedYColName) ??
      cols.find((c) => c.name !== activeCol?.name) ??
      cols[0]
    );
  }, [parsedResult.dataset, selectedYColName, activeCol]);

  const pairedError =
    isPairedTool && activeCol && yCol && activeCol.name === yCol.name
      ? 'Pick two different numeric columns — X and Y cannot be the same column. Paste a two-column table or upload a file with at least two numeric columns.'
      : null;

  const correlation = useMemo(() => {
    if (toolId !== 'correlation-coefficient-calculator' || !activeCol || !yCol || pairedError) {
      return { result: null, error: pairedError };
    }
    try {
      return {
        result: computeCorrelation(activeCol.values, yCol.values, activeCol.label, yCol.label),
        error: null,
      };
    } catch (err) {
      return {
        result: null,
        error: err instanceof FriendlyFileError ? err.message : 'Could not calculate correlation for these columns.',
      };
    }
  }, [toolId, activeCol, yCol, pairedError]);

  const regression = useMemo(() => {
    if (toolId !== 'linear-regression-calculator' || !activeCol || !yCol || pairedError) {
      return { result: null, error: pairedError };
    }
    try {
      return {
        result: computeLinearRegression(activeCol.values, yCol.values, activeCol.label, yCol.label),
        error: null,
      };
    } catch (err) {
      return {
        result: null,
        error: err instanceof FriendlyFileError ? err.message : 'Could not fit a regression line for these columns.',
      };
    }
  }, [toolId, activeCol, yCol, pairedError]);

  const correlationChart = useMemo(() => {
    if (!correlation.result || !activeCol || !yCol) return null;
    return buildPairedScatterChart(activeCol, yCol, {
      id: `mini-corr-${activeCol.name}-${yCol.name}`,
      title: `${activeCol.label} vs ${yCol.label}`,
      subtitle: `Pearson r = ${formatStatNumber(correlation.result.r, { maxDecimals: 3 })} — ${correlation.result.strength} ${correlation.result.direction} relationship`,
      trendSlope: correlation.result.r,
      basis: `Computed across ${correlation.result.pairs} paired values`,
    });
  }, [correlation.result, activeCol, yCol]);

  const regressionChart = useMemo(() => {
    if (!regression.result || !activeCol || !yCol) return null;
    return buildPairedScatterChart(activeCol, yCol, {
      id: `mini-reg-${activeCol.name}-${yCol.name}`,
      title: `${activeCol.label} vs ${yCol.label}`,
      subtitle: `Best-fit line: ${regression.result.equation} (R² = ${formatStatNumber(regression.result.rSquared, { maxDecimals: 3 })})`,
      trendSlope: regression.result.r,
      basis: `Computed across ${regression.result.pairs} paired values`,
    });
  }, [regression.result, activeCol, yCol]);

  const meanMedianMode = useMemo(() => {
    if (toolId !== 'mean-median-mode-calculator' || !activeCol) return null;
    try {
      return computeMeanMedianMode(activeCol.values);
    } catch {
      return null;
    }
  }, [toolId, activeCol]);

  const stdDevSteps = useMemo(() => {
    if (toolId !== 'standard-deviation-calculator' || !activeCol) return null;
    try {
      return buildStdDevSteps(activeCol.values);
    } catch {
      return null;
    }
  }, [toolId, activeCol]);

  const predictedY = useMemo(() => {
    if (!regression.result) return null;
    const x = Number(predictX.replace(/,/g, ''));
    if (predictX.trim() === '' || !Number.isFinite(x)) return null;
    return regression.result.intercept + regression.result.slope * x;
  }, [regression.result, predictX]);

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    try {
      const { parseUploadedFile } = await import('../engine/parsers');
      const parsed = await parseUploadedFile(file);
      const miniDs = extractNumericColumnsFromDataset(parsed);
      setUploadedDataset(miniDs);
      setSelectedColName(miniDs.numericColumns[0]?.name ?? '');
    } catch (err) {
      setUploadedDataset(null);
      if (err instanceof FriendlyFileError) {
        setUploadError(err.message);
      } else {
        setUploadError(
          'Could not read this file. Upload a valid CSV, Excel (.xlsx), JSON, or XML file containing numeric values.'
        );
      }
    }
  };

  const handleCopyStats = async () => {
    if (!activeCol || !descriptiveStats) return;
    const text = formatDescriptiveStatsAsText(activeCol.label, descriptiveStats, {
      isCurrency: activeCol.isCurrency,
      isPercentage: activeCol.isPercentage,
    });
    await copyTextToClipboard(text);
  };

  const copyTextToClipboard = async (text: string) => {
    const fallbackCopy = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    };

    try {
      let copied = false;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(text);
          copied = true;
        } catch {
          copied = fallbackCopy();
        }
      } else {
        copied = fallbackCopy();
      }
      if (copied) {
        setCopiedState('copied');
        window.setTimeout(() => setCopiedState('idle'), 2200);
      }
    } catch {
      setCopiedState('idle');
    }
  };

  const handleAnchorNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigatePath(path);
  };

  const faqJsonLd = useMemo(
    () =>
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: config.faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer,
          },
        })),
      }),
    [config.faqs]
  );

  const fmtVal = (v: number) =>
    formatStatNumber(v, {
      isCurrency: activeCol?.isCurrency,
      isPercentage: activeCol?.isPercentage,
      maxDecimals: 4,
    });

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />

      {/* Hero Band — Matching AutoAnalyst Aurora Panel */}
      <section className="band-primary pt-24 md:pt-32 xl:pt-36 pb-10 md:pb-14">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="aurora-panel rounded-[24px] p-6 md:p-10 lg:p-14 xl:p-16 border border-[var(--line-hairline)]">
            <HeroBlock delay={0.02} y={10}>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <p className="meta-key text-[#111114]/70 dark:text-[#F7F3EA]/75">
                  {config.kicker} · No Sign-Up Required
                </p>
                <nav aria-label="Free mini-tools" className="flex flex-wrap items-center gap-1.5">
                  {ALL_TOOLS.map((id) => {
                    const isCurrent = id === toolId;
                    return (
                      <a
                        key={id}
                        href={`/tools/${id}`}
                        onClick={(e) => handleAnchorNav(e, `/tools/${id}`)}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium inline-flex items-center transition-colors ${
                          isCurrent
                            ? 'bg-[#111114] text-[#F9F9FB] dark:bg-[#F3F2EE] dark:text-[#0E0E11]'
                            : 'bg-[#FFFFFF]/70 dark:bg-[#16161B]/65 text-[#111114] dark:text-[#F7F3EA] border border-[#111114]/12 dark:border-[#F7F3EA]/15 hover:opacity-85'
                        }`}
                      >
                        {TOOL_CONFIGS[id].navLabel}
                      </a>
                    );
                  })}
                </nav>
              </div>
            </HeroBlock>

            <HeroLines
              lines={config.h1Lines}
              className="type-section sm:type-mega text-[#111114] dark:text-[#F7F3EA]"
              baseDelay={0.05}
              stagger={0.07}
            />

            <HeroBlock delay={0.18} y={12}>
              <p className="mt-5 sm:mt-6 text-base sm:text-lg text-[#111114]/82 dark:text-[#F7F3EA]/84 max-w-[50rem] leading-relaxed">
                {config.intro}
              </p>
            </HeroBlock>
          </div>
        </div>
      </section>

      {/* Interactive Tool Workbench */}
      <section aria-label="Interactive calculator workspace" className="band-primary pb-16 md:pb-24">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          {toolId === 'statistical-test-calculator' ? (
            <StatisticalTestWorkbench />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Input Panel (Paste or Upload + Column Picker + Controls) */}
            <div className="lg:col-span-5 rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Choose data input method"
                  className="inline-flex items-center p-1 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'paste'}
                    onClick={() => setInputMode('paste')}
                    className={`min-h-[38px] px-4 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      inputMode === 'paste'
                        ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                        : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                    }`}
                  >
                    Paste data
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'upload'}
                    onClick={() => setInputMode('upload')}
                    className={`min-h-[38px] px-4 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      inputMode === 'upload'
                        ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                        : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                    }`}
                  >
                    Upload file
                  </button>
                </div>

                {inputMode === 'paste' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRawText(config.exampleText);
                        setSelectedColName('');
                      }}
                      className="text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] underline underline-offset-4 cursor-pointer"
                    >
                      Load example
                    </button>
                    <span aria-hidden="true" className="text-[var(--band-muted)]">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => setRawText('')}
                      className="text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] underline underline-offset-4 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {inputMode === 'paste' ? (
                <div>
                  <label
                    htmlFor="mini-tool-paste-input"
                    className="block text-xs font-medium text-[var(--band-secondary)] mb-2"
                  >
                    Numbers or pasted table (comma, space, newline, Excel or CSV)
                  </label>
                  <textarea
                    id="mini-tool-paste-input"
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={8}
                    spellCheck={false}
                    placeholder="Paste numbers (e.g. 2, 4, 6, 8, 10) or a table copied from Excel, Google Sheets, or CSV"
                    className="w-full rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] font-mono leading-relaxed focus:outline-none focus:border-[var(--band-fg)] resize-y"
                  />
                  <p className="mt-2 text-xs text-[var(--band-muted)]">
                    Tip: You can paste raw numbers, Indian ₹ currency values like ₹1,250/-, or a
                    full multi-column spreadsheet table.
                  </p>
                </div>
              ) : (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.tsv,.xlsx,.xls,.json,.xml"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f);
                      e.target.value = '';
                    }}
                  />
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleFileUpload(f);
                    }}
                    className={`rounded-[16px] border border-dashed p-7 text-center transition-colors cursor-pointer ${
                      isDragging
                        ? 'border-[var(--band-fg)] bg-[var(--band-hover)]'
                        : 'border-[var(--line-hairline)] bg-[var(--band-bg)] hover:border-[var(--band-secondary)]'
                    }`}
                  >
                    <p className="text-sm font-medium text-[var(--band-fg)]">
                      Drop a CSV, Excel (.xlsx), JSON, or XML file here
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--band-muted)]">
                      Or click to browse from your device · Processed locally in your browser
                    </p>
                    {uploadedDataset && (
                      <p className="mt-3 text-xs font-medium text-[var(--band-fg)]">
                        Loaded: {uploadedDataset.sourceLabel} ({uploadedDataset.totalRows} rows)
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Numeric Column Selector */}
              {parsedResult.dataset && parsedResult.dataset.numericColumns.length > 0 && (
                <div className="pt-3 border-t border-[var(--line-hairline)] space-y-4">
                  <div>
                    <label
                      htmlFor="mini-tool-column-select"
                      className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                    >
                      {isPairedTool
                        ? `X column (${parsedResult.dataset.numericColumns.length} detected)`
                        : `Numeric column (${parsedResult.dataset.numericColumns.length} detected)`}
                    </label>
                    <select
                      id="mini-tool-column-select"
                      value={activeCol?.name ?? ''}
                      onChange={(e) => setSelectedColName(e.target.value)}
                      className="w-full min-h-[44px] rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 text-sm text-[var(--band-fg)] focus:outline-none focus:border-[var(--band-fg)] cursor-pointer"
                    >
                      {parsedResult.dataset.numericColumns.map((col) => (
                        <option key={col.name} value={col.name}>
                          {col.label} ({col.values.length} values)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Y Column Selector for paired tools */}
                  {isPairedTool && (
                    <div>
                      <label
                        htmlFor="mini-tool-y-column-select"
                        className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                      >
                        Y column
                      </label>
                      <select
                        id="mini-tool-y-column-select"
                        value={yCol?.name ?? ''}
                        onChange={(e) => setSelectedYColName(e.target.value)}
                        className="w-full min-h-[44px] rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 text-sm text-[var(--band-fg)] focus:outline-none focus:border-[var(--band-fg)] cursor-pointer"
                      >
                        {parsedResult.dataset.numericColumns.map((col) => (
                          <option key={col.name} value={col.name}>
                            {col.label} ({col.values.length} values)
                          </option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-xs text-[var(--band-muted)]">
                        Rows are paired in order: row 1 of X with row 1 of Y, and so on.
                      </p>
                    </div>
                  )}

                  {/* Histogram-specific Bin Count Slider */}
                  {toolId === 'histogram-maker' && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          htmlFor="histogram-bin-slider"
                          className="text-xs font-medium text-[var(--band-secondary)]"
                        >
                          Number of bins
                        </label>
                        <span
                          data-testid="histogram-bin-count"
                          className="text-xs font-medium text-[var(--band-fg)] tabular-nums"
                        >
                          {binCount} bins
                        </span>
                      </div>
                      <input
                        id="histogram-bin-slider"
                        type="range"
                        min={3}
                        max={20}
                        step={1}
                        value={binCount}
                        onChange={(e) => setBinCount(Number(e.target.value))}
                        className="w-full accent-[var(--band-fg)] cursor-pointer"
                      />
                      <div className="mt-1 flex justify-between text-[11px] text-[var(--band-muted)] tabular-nums">
                        <span>3</span>
                        <span>10</span>
                        <span>20</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {parsedResult.error && (
                <div
                  role="alert"
                  className="rounded-[14px] border border-[#C26C95]/40 bg-[#C26C95]/10 px-4 py-3 text-xs sm:text-sm text-[var(--band-fg)]"
                >
                  {parsedResult.error}
                </div>
              )}
            </div>

            {/* Right Column: Live Output Panel */}
            <div className="lg:col-span-7 min-w-0 space-y-5">
              {!activeCol && (
                <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-8 sm:p-12 text-center">
                  <p className="font-serif-display text-2xl text-[var(--band-display)]">
                    Waiting for numeric values
                  </p>
                  <p className="mt-2 text-sm text-[var(--band-secondary)] max-w-[28rem] mx-auto">
                    Paste at least 2 numbers on the left or upload a CSV/Excel file to see instant
                    results right here.
                  </p>
                </div>
              )}

              {/* 1. HISTOGRAM MAKER OUTPUT */}
              {toolId === 'histogram-maker' && histogramChart && (
                <div className="space-y-4">
                  <InteractiveChartCard chart={histogramChart} index={0} large />
                  <p className="text-xs text-[var(--band-muted)] px-1">
                    Use the download icon in the top-right corner of the chart to save a crisp 2x
                    PNG matching your current light or dark theme — free with no sign-up.
                  </p>
                </div>
              )}

              {/* 2. BOX PLOT MAKER OUTPUT */}
              {toolId === 'box-plot-maker' && boxPlotResult && (
                <div className="space-y-5">
                  <InteractiveChartCard chart={boxPlotResult.chart} index={0} large />

                  {/* Quartiles & IQR Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      { label: 'Min', value: fmtVal(boxPlotResult.min) },
                      { label: 'Q1 (25%)', value: fmtVal(boxPlotResult.q1) },
                      { label: 'Median', value: fmtVal(boxPlotResult.median) },
                      { label: 'Q3 (75%)', value: fmtVal(boxPlotResult.q3) },
                      { label: 'Max', value: fmtVal(boxPlotResult.max) },
                      { label: 'IQR', value: fmtVal(boxPlotResult.iqr) },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-[14px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-3.5"
                      >
                        <div className="meta-key text-[10px]">{stat.label}</div>
                        <div className="mt-1 text-base font-medium text-[var(--band-display)] tabular-nums truncate">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Outliers List */}
                  <div className="rounded-[18px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-serif-display text-xl text-[var(--band-display)]">
                        Outliers ({boxPlotResult.outliers.length})
                      </h2>
                      <span className="text-xs text-[var(--band-muted)] tabular-nums">
                        Tukey 1.5×IQR fences: {fmtVal(boxPlotResult.lowerFence)} to{' '}
                        {fmtVal(boxPlotResult.upperFence)}
                      </span>
                    </div>
                    {boxPlotResult.outliers.length === 0 ? (
                      <p className="mt-2.5 text-sm text-[var(--band-secondary)]">
                        No outliers flagged beyond the 1.5×IQR whisker range.
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {boxPlotResult.outliers.slice(0, 40).map((val, idx) => (
                          <span
                            key={`${val}-${idx}`}
                            className="px-3 py-1 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)] text-xs font-medium text-[var(--band-fg)] tabular-nums"
                          >
                            {fmtVal(val)}
                          </span>
                        ))}
                        {boxPlotResult.outliers.length > 40 && (
                          <span className="px-3 py-1 text-xs text-[var(--band-muted)]">
                            +{boxPlotResult.outliers.length - 40} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. DESCRIPTIVE STATISTICS CALCULATOR OUTPUT */}
              {toolId === 'descriptive-statistics-calculator' && descriptiveStats && activeCol && (
                <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--line-hairline)]">
                    <div className="min-w-0">
                      <p className="meta-key">Computed Summary · {activeCol.label}</p>
                      <h2 className="mt-1 font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] break-words">
                        Descriptive Statistics
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyStats}
                      className="min-h-[42px] px-4 rounded-full nav-pill-solid text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <span>{copiedState === 'copied' ? 'Copied ✓' : 'Copy results'}</span>
                    </button>
                  </div>

                  {/* Quick Highlight Strip */}
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Mean</div>
                      <div
                        data-testid="stat-mean"
                        className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums"
                      >
                        {fmtVal(descriptiveStats.mean)}
                      </div>
                    </div>
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Median</div>
                      <div
                        data-testid="stat-median"
                        className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums"
                      >
                        {fmtVal(descriptiveStats.median)}
                      </div>
                    </div>
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Std Dev (s)</div>
                      <div
                        data-testid="stat-sd"
                        className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums"
                      >
                        {formatStatNumber(descriptiveStats.stdDev, { maxDecimals: 4 })}
                      </div>
                    </div>
                  </div>

                  {/* Full 13-metric Table */}
                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--line-hairline)]">
                          <th className="py-2.5 pr-4 text-xs font-medium uppercase tracking-[0.08em] text-[var(--band-muted)]">
                            Statistic
                          </th>
                          <th className="py-2.5 text-right text-xs font-medium uppercase tracking-[0.08em] text-[var(--band-muted)]">
                            Value
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line-hairline)] text-sm">
                        {[
                          { label: 'Count (n)', value: formatStatNumber(descriptiveStats.count), key: 'count' },
                          { label: 'Mean', value: fmtVal(descriptiveStats.mean), key: 'mean' },
                          { label: 'Median', value: fmtVal(descriptiveStats.median), key: 'median' },
                          {
                            label: 'Mode',
                            value:
                              descriptiveStats.mode.length === 0
                                ? 'No repeated values'
                                : `${descriptiveStats.mode
                                    .slice(0, 4)
                                    .map((m) => fmtVal(m))
                                    .join(', ')}${descriptiveStats.mode.length > 4 ? '…' : ''} (${descriptiveStats.modeFrequency}×)`,
                            key: 'mode',
                          },
                          { label: 'Minimum', value: fmtVal(descriptiveStats.min), key: 'min' },
                          { label: 'Maximum', value: fmtVal(descriptiveStats.max), key: 'max' },
                          { label: 'Range (Max − Min)', value: fmtVal(descriptiveStats.range), key: 'range' },
                          {
                            label: 'Variance (sample, n − 1)',
                            value: formatStatNumber(descriptiveStats.variance, { maxDecimals: 4 }),
                            key: 'variance',
                          },
                          {
                            label: 'Standard Deviation (sample, n − 1)',
                            value: formatStatNumber(descriptiveStats.stdDev, { maxDecimals: 4 }),
                            key: 'stddev',
                          },
                          { label: 'Q1 (25th percentile)', value: fmtVal(descriptiveStats.q1), key: 'q1' },
                          { label: 'Q3 (75th percentile)', value: fmtVal(descriptiveStats.q3), key: 'q3' },
                          { label: 'IQR (Q3 − Q1)', value: fmtVal(descriptiveStats.iqr), key: 'iqr' },
                          {
                            label: 'Skewness (Fisher-Pearson)',
                            value:
                              descriptiveStats.skewness === null
                                ? 'Needs at least 3 values'
                                : formatStatNumber(descriptiveStats.skewness, { maxDecimals: 4 }),
                            key: 'skewness',
                          },
                        ].map((row) => (
                          <tr key={row.key} data-stat-row={row.key}>
                            <th
                              scope="row"
                              className="py-3 pr-4 font-normal text-[var(--band-secondary)]"
                            >
                              {row.label}
                            </th>
                            <td className="py-3 text-right font-medium text-[var(--band-display)] tabular-nums">
                              {row.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. CORRELATION CALCULATOR OUTPUT */}
              {toolId === 'correlation-coefficient-calculator' && activeCol && yCol && (
                <div className="space-y-5">
                  {correlation.error && (
                    <div
                      role="alert"
                      className="rounded-[14px] border border-[#C26C95]/40 bg-[#C26C95]/10 px-4 py-3 text-xs sm:text-sm text-[var(--band-fg)]"
                    >
                      {correlation.error}
                    </div>
                  )}
                  {correlation.result && (
                    <>
                      <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--line-hairline)]">
                          <div className="min-w-0">
                            <p className="meta-key">
                              Pearson Correlation · {activeCol.label} vs {yCol.label}
                            </p>
                            <h2 className="mt-1 font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]">
                              r ={' '}
                              <span data-testid="corr-r">
                                {formatStatNumber(correlation.result.r, { maxDecimals: 4 })}
                              </span>
                            </h2>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void copyTextToClipboard(
                                formatCorrelationAsText(activeCol.label, yCol.label, correlation.result!)
                              )
                            }
                            className="min-h-[42px] px-4 rounded-full nav-pill-solid text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                          >
                            <span>{copiedState === 'copied' ? 'Copied ✓' : 'Copy results'}</span>
                          </button>
                        </div>
                        <p className="mt-4 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
                          {correlation.result.verdict}
                        </p>
                        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {[
                            {
                              label: 'R²',
                              value: formatStatNumber(correlation.result.rSquared, { maxDecimals: 4 }),
                            },
                            { label: 'Paired values (n)', value: String(correlation.result.pairs) },
                            {
                              label: 'Strength',
                              value: `${correlation.result.strength} ${correlation.result.direction}`,
                            },
                            {
                              label: 'Covariance',
                              value: formatStatNumber(correlation.result.covariance, { maxDecimals: 4 }),
                            },
                          ].map((stat) => (
                            <div
                              key={stat.label}
                              className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5"
                            >
                              <div className="meta-key text-[10px]">{stat.label}</div>
                              <div className="mt-1 text-base font-medium text-[var(--band-display)] tabular-nums break-words">
                                {stat.value}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      {correlationChart && (
                        <InteractiveChartCard chart={correlationChart} index={0} large />
                      )}
                    </>
                  )}
                </div>
              )}

              {/* 5. LINEAR REGRESSION CALCULATOR OUTPUT */}
              {toolId === 'linear-regression-calculator' && activeCol && yCol && (
                <div className="space-y-5">
                  {regression.error && (
                    <div
                      role="alert"
                      className="rounded-[14px] border border-[#C26C95]/40 bg-[#C26C95]/10 px-4 py-3 text-xs sm:text-sm text-[var(--band-fg)]"
                    >
                      {regression.error}
                    </div>
                  )}
                  {regression.result && (
                    <>
                      <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--line-hairline)]">
                          <div className="min-w-0">
                            <p className="meta-key">
                              Linear Regression · {yCol.label} from {activeCol.label}
                            </p>
                            <h2
                              data-testid="reg-equation"
                              className="mt-1 font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]"
                            >
                              {regression.result.equation}
                            </h2>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void copyTextToClipboard(
                                formatRegressionAsText(activeCol.label, yCol.label, regression.result!)
                              )
                            }
                            className="min-h-[42px] px-4 rounded-full nav-pill-solid text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                          >
                            <span>{copiedState === 'copied' ? 'Copied ✓' : 'Copy results'}</span>
                          </button>
                        </div>
                        <p className="mt-4 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
                          {regression.result.verdict}
                        </p>
                        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {[
                            {
                              label: 'Slope',
                              value: formatStatNumber(regression.result.slope, { maxDecimals: 4 }),
                            },
                            {
                              label: 'Intercept',
                              value: formatStatNumber(regression.result.intercept, { maxDecimals: 4 }),
                            },
                            {
                              label: 'R²',
                              value: formatStatNumber(regression.result.rSquared, { maxDecimals: 4 }),
                            },
                            { label: 'Paired values (n)', value: String(regression.result.pairs) },
                          ].map((stat) => (
                            <div
                              key={stat.label}
                              className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5"
                            >
                              <div className="meta-key text-[10px]">{stat.label}</div>
                              <div className="mt-1 text-base font-medium text-[var(--band-display)] tabular-nums break-words">
                                {stat.value}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="mt-5 pt-4 border-t border-[var(--line-hairline)]">
                          <label
                            htmlFor="regression-predict-x"
                            className="block text-xs font-medium text-[var(--band-secondary)] mb-1.5"
                          >
                            Predict {yCol.label} for a new {activeCol.label} value
                          </label>
                          <div className="flex flex-wrap items-center gap-3">
                            <input
                              id="regression-predict-x"
                              type="text"
                              inputMode="decimal"
                              value={predictX}
                              onChange={(e) => setPredictX(e.target.value)}
                              placeholder={`Enter ${activeCol.label}`}
                              className="min-h-[44px] w-44 rounded-[12px] bg-[var(--band-bg)] border border-[var(--line-hairline)] px-3.5 text-sm text-[var(--band-fg)] placeholder:text-[var(--band-muted)] focus:outline-none focus:border-[var(--band-fg)]"
                            />
                            {predictedY !== null && (
                              <p className="text-sm text-[var(--band-fg)]">
                                Predicted {yCol.label}:{' '}
                                <span data-testid="reg-prediction" className="font-medium tabular-nums">
                                  {yCol.isCurrency ? '₹' : ''}
                                  {formatStatNumber(predictedY, { maxDecimals: 2 })}
                                  {yCol.isPercentage ? '%' : ''}
                                </span>
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                      {regressionChart && (
                        <InteractiveChartCard chart={regressionChart} index={0} large />
                      )}
                    </>
                  )}
                </div>
              )}

              {/* 6. MEAN MEDIAN MODE CALCULATOR OUTPUT */}
              {toolId === 'mean-median-mode-calculator' && meanMedianMode && activeCol && (
                <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--line-hairline)]">
                    <div className="min-w-0">
                      <p className="meta-key">Computed Averages · {activeCol.label}</p>
                      <h2 className="mt-1 font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]">
                        Mean, Median &amp; Mode
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyTextToClipboard(
                          formatMeanMedianModeAsText(activeCol.label, meanMedianMode, {
                            isCurrency: activeCol.isCurrency,
                            isPercentage: activeCol.isPercentage,
                          })
                        )
                      }
                      className="min-h-[42px] px-4 rounded-full nav-pill-solid text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <span>{copiedState === 'copied' ? 'Copied ✓' : 'Copy results'}</span>
                    </button>
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Mean</div>
                      <div
                        data-testid="mmm-mean"
                        className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums"
                      >
                        {fmtVal(meanMedianMode.mean)}
                      </div>
                    </div>
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Median</div>
                      <div
                        data-testid="mmm-median"
                        className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums"
                      >
                        {fmtVal(meanMedianMode.median)}
                      </div>
                    </div>
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Mode</div>
                      <div
                        data-testid="mmm-mode"
                        className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums"
                      >
                        {meanMedianMode.mode.length === 0
                          ? 'None'
                          : meanMedianMode.mode.slice(0, 3).map((m) => fmtVal(m)).join(', ')}
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 space-y-2.5 text-sm text-[var(--band-secondary)] leading-relaxed">
                    <p>
                      <span className="font-medium text-[var(--band-fg)]">Mean working:</span> sum{' '}
                      {fmtVal(meanMedianMode.sum)} ÷ count {meanMedianMode.count} ={' '}
                      {fmtVal(meanMedianMode.mean)}
                    </p>
                    <p>
                      <span className="font-medium text-[var(--band-fg)]">Sorted values:</span>{' '}
                      <span className="tabular-nums">
                        {meanMedianMode.sorted.slice(0, 60).map((v) => fmtVal(v)).join(', ')}
                        {meanMedianMode.sorted.length > 60
                          ? ` … (+${meanMedianMode.sorted.length - 60} more)`
                          : ''}
                      </span>
                    </p>
                    <p>
                      <span className="font-medium text-[var(--band-fg)]">Mode working:</span>{' '}
                      {meanMedianMode.mode.length === 0
                        ? 'every value appears exactly once, so there is no mode.'
                        : `${meanMedianMode.mode.map((m) => fmtVal(m)).join(', ')} appears ${meanMedianMode.modeFrequency} times — more than any other value.`}
                    </p>
                    <p>
                      <span className="font-medium text-[var(--band-fg)]">Range:</span>{' '}
                      {fmtVal(meanMedianMode.max)} − {fmtVal(meanMedianMode.min)} ={' '}
                      {fmtVal(meanMedianMode.range)}
                    </p>
                  </div>
                </div>
              )}

              {/* 7. STANDARD DEVIATION CALCULATOR OUTPUT */}
              {toolId === 'standard-deviation-calculator' && stdDevSteps && activeCol && (
                <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--line-hairline)]">
                    <div className="min-w-0">
                      <p className="meta-key">Computed Spread · {activeCol.label}</p>
                      <h2 className="mt-1 font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]">
                        Standard Deviation
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyTextToClipboard(
                          formatStdDevAsText(activeCol.label, stdDevSteps, sdMode, {
                            isCurrency: activeCol.isCurrency,
                            isPercentage: activeCol.isPercentage,
                          })
                        )
                      }
                      className="min-h-[42px] px-4 rounded-full nav-pill-solid text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <span>{copiedState === 'copied' ? 'Copied ✓' : 'Copy results'}</span>
                    </button>
                  </div>
                  <div
                    role="tablist"
                    aria-label="Sample or population standard deviation"
                    className="mt-5 inline-flex items-center p-1 rounded-full bg-[var(--band-bg)] border border-[var(--line-hairline)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sdMode === 'sample'}
                      onClick={() => setSdMode('sample')}
                      className={`min-h-[38px] px-4 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        sdMode === 'sample'
                          ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                          : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                      }`}
                    >
                      Sample (n − 1)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sdMode === 'population'}
                      onClick={() => setSdMode('population')}
                      className={`min-h-[38px] px-4 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        sdMode === 'population'
                          ? 'bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)]'
                          : 'text-[var(--band-secondary)] hover:text-[var(--band-fg)]'
                      }`}
                    >
                      Population (n)
                    </button>
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Std Dev ({sdMode === 'sample' ? 's' : 'σ'})</div>
                      <div
                        data-testid="sd-value"
                        className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums"
                      >
                        {formatStatNumber(
                          sdMode === 'sample' ? stdDevSteps.sampleStdDev : stdDevSteps.populationStdDev,
                          { maxDecimals: 4 }
                        )}
                      </div>
                    </div>
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Variance</div>
                      <div className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums">
                        {formatStatNumber(
                          sdMode === 'sample' ? stdDevSteps.sampleVariance : stdDevSteps.populationVariance,
                          { maxDecimals: 4 }
                        )}
                      </div>
                    </div>
                    <div className="rounded-[14px] bg-[var(--band-bg)] border border-[var(--line-hairline)] p-3.5 sm:p-4">
                      <div className="meta-key text-[10px]">Mean</div>
                      <div className="mt-1 text-xl sm:text-2xl font-light text-[var(--band-display)] tabular-nums">
                        {fmtVal(stdDevSteps.mean)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--line-hairline)]">
                          <th className="py-2.5 pr-4 text-xs font-medium uppercase tracking-[0.08em] text-[var(--band-muted)]">
                            Value (x)
                          </th>
                          <th className="py-2.5 pr-4 text-right text-xs font-medium uppercase tracking-[0.08em] text-[var(--band-muted)]">
                            x − mean
                          </th>
                          <th className="py-2.5 text-right text-xs font-medium uppercase tracking-[0.08em] text-[var(--band-muted)]">
                            (x − mean)²
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line-hairline)] text-sm">
                        {stdDevSteps.rows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2.5 pr-4 tabular-nums text-[var(--band-fg)]">
                              {fmtVal(row.value)}
                            </td>
                            <td className="py-2.5 pr-4 text-right tabular-nums text-[var(--band-secondary)]">
                              {formatStatNumber(row.deviation, { maxDecimals: 4 })}
                            </td>
                            <td className="py-2.5 text-right tabular-nums text-[var(--band-display)]">
                              {formatStatNumber(row.squared, { maxDecimals: 4 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-4 text-sm text-[var(--band-secondary)] leading-relaxed">
                    Sum of squared differences ={' '}
                    {formatStatNumber(stdDevSteps.sumSqDiff, { maxDecimals: 4 })} · Variance ={' '}
                    {formatStatNumber(stdDevSteps.sumSqDiff, { maxDecimals: 4 })} ÷{' '}
                    {sdMode === 'sample' ? `(${stdDevSteps.count} − 1)` : stdDevSteps.count} ={' '}
                    {formatStatNumber(
                      sdMode === 'sample' ? stdDevSteps.sampleVariance : stdDevSteps.populationVariance,
                      { maxDecimals: 4 }
                    )}{' '}
                    · SD = √variance
                    {stdDevSteps.count > stdDevSteps.rows.length
                      ? ` · Table shows first ${stdDevSteps.rows.length} of ${stdDevSteps.count} values; totals use all values.`
                      : ''}
                  </p>
                </div>
              )}
            </div>
          </div>
          )}
        </div>
      </section>

      {/* How to Use — 3-Step Editorial Strip */}
      <section aria-labelledby="mini-tool-how-to-use" className="band-contrast py-16 md:py-24">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal>
            <p className="meta-key mb-3">How To Use</p>
            <h2 id="mini-tool-how-to-use" className="type-section text-[#F7F3EA]">
              Three quick steps, zero setup.
            </h2>
          </ScrollReveal>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {config.steps.map((step, idx) => (
              <ScrollReveal
                key={step.num}
                delay={idx * 0.06}
                className="pt-6 border-t border-[#F7F3EA]/16"
              >
                <span className="text-3xl font-light text-[#F7F3EA]/55 tabular-nums">{step.num}</span>
                <h3 className="mt-3 font-serif-display text-2xl text-[#F7F3EA]">{step.title}</h3>
                <p className="mt-2.5 text-sm sm:text-base text-[#C5C0B5] leading-relaxed">
                  {step.body}
                </p>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Upsell Banner into Full AutoAnalyst App + Related Links */}
      <section className="band-primary py-14 md:py-20">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 space-y-12">
          <ScrollReveal className="atmospheric-panel rounded-[24px] p-6 sm:p-10 lg:p-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
              <div className="lg:col-span-8">
                <p className="meta-key text-[#9E9990] mb-3">Full Spreadsheet Analysis</p>
                <h2 className="type-serif-statement text-[#F7F3EA]">
                  Need more than one column? Let AutoAnalyst clean and chart your whole file.
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#C5C0B5] max-w-[42rem] leading-relaxed">
                  Drop a complete CSV or Excel workbook to get automatic data cleaning, Data Health
                  scoring, Manager Questions, five dashboard styles, and Power BI-ready exports —
                  all computed privately in your browser.
                </p>
              </div>
              <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
                <button
                  type="button"
                  onClick={onAnalyzeFullFile}
                  className="min-h-[52px] px-6 rounded-full bg-[#F7F3EA] text-[#111114] text-sm font-medium hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>Analyse a full file free →</span>
                </button>
                <button
                  type="button"
                  onClick={onExploreSamples}
                  className="min-h-[44px] px-5 rounded-full border border-[#F7F3EA]/25 text-[#F7F3EA] text-xs font-medium hover:bg-[#F7F3EA]/10 transition-colors inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
                >
                  Or explore built-in sample datasets
                </button>
              </div>
            </div>
          </ScrollReveal>

          {/* Related Guide & Other Free Tools */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <a
              href={`/guides/${config.relatedGuide.slug}`}
              onClick={(e) => handleAnchorNav(e, `/guides/${config.relatedGuide.slug}`)}
              className="group rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 hover:border-[var(--band-fg)] transition-colors block"
            >
              <p className="meta-key">Recommended Guide</p>
              <h3 className="mt-2 font-serif-display text-2xl text-[var(--band-display)] group-hover:underline underline-offset-4">
                {config.relatedGuide.title}
              </h3>
              <p className="mt-2 text-sm text-[var(--band-secondary)]">{config.relatedGuide.blurb}</p>
            </a>

            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6">
              <p className="meta-key">More Free Browser Tools</p>
              <div className="mt-3 space-y-2.5">
                {ALL_TOOLS.filter((id) => id !== toolId).map((otherId) => (
                  <a
                    key={otherId}
                    href={`/tools/${otherId}`}
                    onClick={(e) => handleAnchorNav(e, `/tools/${otherId}`)}
                    className="flex items-center justify-between gap-3 py-2 border-b last:border-b-0 border-[var(--line-hairline)] text-sm font-medium text-[var(--band-display)] hover:opacity-75"
                  >
                    <span>{TOOL_CONFIGS[otherId].navLabel}</span>
                    <span aria-hidden="true">→</span>
                  </a>
                ))}
                <a
                  href="/guides"
                  onClick={(e) => handleAnchorNav(e, '/guides')}
                  className="flex items-center justify-between gap-3 pt-2 text-sm text-[var(--band-secondary)] hover:text-[var(--band-fg)]"
                >
                  <span>Browse all Data Analysis Guides</span>
                  <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 FAQs at Bottom */}
      <section aria-labelledby="mini-tool-faq" className="band-primary pt-4 pb-20 md:pb-28">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4">
              <p className="meta-key mb-3">Frequently Asked Questions</p>
              <h2 id="mini-tool-faq" className="type-section">
                Quick answers.
              </h2>
            </div>
            <div className="lg:col-span-8 border-t border-[var(--line-hairline)]">
              {config.faqs.map((faq, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={faq.question} className="border-b border-[var(--line-hairline)]">
                    <h3>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                        className="w-full py-5 text-left flex items-center justify-between gap-4 text-base sm:text-lg font-medium text-[var(--band-display)] cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <span aria-hidden="true" className="shrink-0 text-xl font-light text-[var(--band-muted)]">
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>
                    </h3>
                    {isOpen && (
                      <p className="pb-5 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed max-w-[44rem]">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
