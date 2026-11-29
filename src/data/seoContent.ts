export interface SeoStepItem {
  num: string;
  title: string;
  detail: string;
}

export interface SeoUseCaseItem {
  num: string;
  audience: string;
  title: string;
  detail: string;
}

export interface SeoFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface SeoComparisonRow {
  criterion: string;
  autoAnalyst: string;
  manualExcel: string;
  aiChat: string;
}

export const SEO_WHAT_IS_PARAGRAPHS = [
  'AutoAnalyst is a free online data analysis tool built for anyone who wants clear answers from a spreadsheet without writing formulas, SQL, or Python. Whether you need to analyze CSV online or run Excel data analysis online, drop your file and AutoAnalyst runs automated data analysis with no coding — turning raw rows into automatic data cleaning, interactive charts, plain-language insights, and a manager-ready dashboard in seconds.',
  'Unlike AI chat wrappers that send your spreadsheets to external models and guess totals, AutoAnalyst computes every number with fixed, transparent rules right inside your browser. That means reliable data analysis without AI guessing, exact Indian and standard number formatting, and full privacy because your files are never uploaded to a server or stored anywhere outside your device.',
];

export const SEO_HOW_TO_STEPS: SeoStepItem[] = [
  {
    num: '01',
    title: 'Upload CSV, Excel, JSON, or XML',
    detail:
      'Drop any .csv, .xlsx, .xls, .json, or .xml spreadsheet from your computer — or click a built-in sample dataset to preview the full workflow immediately.',
  },
  {
    num: '02',
    title: 'Automatic data cleaning',
    detail:
      'AutoAnalyst detects column types, standardises mixed date formats and currency text, removes duplicate and summary rows, and computes a clear Data Health score.',
  },
  {
    num: '03',
    title: 'Explore your dashboard and insights',
    detail:
      'Switch instantly between Executive, Analyst, Visual, Present, and Compact dashboard views with Manager Questions, Key Insights, anomaly alerts, and interactive charts.',
  },
  {
    num: '04',
    title: 'Download reports or open in Power BI',
    detail:
      'Export a standalone HTML report, save a printable PDF, download your cleaned CSV or ZIP bundle, or export a cleaned Excel (.xlsx) file ready for Microsoft Power BI.',
  },
];

export const SEO_USE_CASES: SeoUseCaseItem[] = [
  {
    num: '01',
    audience: 'Commercial & Growth Teams',
    title: 'Sales data analysis',
    detail:
      'Spot top-performing regions, products, and periods automatically, compare month-over-month trends without partial-month distortion, and flag outlier invoices before your weekly review.',
  },
  {
    num: '02',
    audience: 'People Operations',
    title: 'HR data analysis',
    detail:
      'Summarise headcount by department, review salary bands and performance tiers in their natural order, and check missing records cleanly without exposing employee files to outside servers.',
  },
  {
    num: '03',
    audience: 'Finance & Treasury',
    title: 'Banking & finance data',
    detail:
      'Handle Indian lakh and crore balances, interest rates, credit tiers, and net totals accurately — and download the local offline version for highly sensitive bank statements or payroll files.',
  },
  {
    num: '04',
    audience: 'Operations & Retail',
    title: 'Food delivery & e-commerce data',
    detail:
      'Track order value, return rates, city shares, 1–5 star ratings, and delivery-time relationships automatically from marketplace or dispatch CSV exports.',
  },
  {
    num: '05',
    audience: 'Universities & Analysts',
    title: 'Student & research data analysis (EDA)',
    detail:
      'Run structured exploratory data analysis (EDA) in seconds — inspect distributions, missing values, category shares, correlations, and column types with transparent calculations you can verify.',
  },
];

export const SEO_COMPARISON_ROWS: SeoComparisonRow[] = [
  {
    criterion: 'Data cleaning',
    autoAnalyst: 'Automatic — fixes dates, currency text, duplicates, and summary rows in one pass.',
    manualExcel: 'Manual — requires VLOOKUP, Text-to-Columns, Remove Duplicates, and cleanup formulas.',
    aiChat: 'Unpredictable — may silently drop rows or alter formatting differently on each prompt.',
  },
  {
    criterion: 'Number accuracy',
    autoAnalyst: '100% computed by fixed deterministic rules with clear row-count footnotes.',
    manualExcel: 'Accurate when built carefully, but easy to break with a wrong cell range or filter.',
    aiChat: 'Risk of AI-guessed numbers, hallucinated percentages, or approximate summaries.',
  },
  {
    criterion: 'Privacy & file handling',
    autoAnalyst: 'Runs inside your browser — files never leave your device or touch a third-party server.',
    manualExcel: 'Stays local on your computer unless synced to a cloud drive.',
    aiChat: 'Requires uploading your spreadsheet to external cloud AI servers.',
  },
  {
    criterion: 'Speed to dashboard',
    autoAnalyst: 'Seconds — instant charts, Manager Questions, and 5 switchable dashboard styles.',
    manualExcel: 'Hours of building pivot tables, formatting charts, and writing summary slides.',
    aiChat: 'Fast initial reply, but requires repeated prompting and manual fact-checking.',
  },
];

/**
 * Exact 8 FAQs — mirrored word-for-word in index.html FAQPage JSON-LD structured data.
 */
export const SEO_FAQ_ITEMS: SeoFaqItem[] = [
  {
    id: 'faq-csv-free',
    question: 'How do I analyze a CSV file online for free?',
    answer:
      'Drop your CSV file onto the AutoAnalyst upload panel or pick it from your device. AutoAnalyst automatically cleans the columns, detects numbers, dates, and categories, and generates an interactive dashboard with charts and plain-language insights in seconds. There is no fee, no coding, and no software installation required.',
  },
  {
    id: 'faq-excel-no-formulas',
    question: 'How can I analyze Excel data without formulas or coding?',
    answer:
      'Upload your .xlsx or .xls workbook directly into AutoAnalyst and let the built-in analysis engine read the first sheet automatically. You do not need pivot tables, VLOOKUP formulas, or Python scripts — totals, comparisons, trends, anomaly alerts, and charts are computed automatically and explained in plain English.',
  },
  {
    id: 'faq-eda',
    question: 'What is exploratory data analysis (EDA)?',
    answer:
      'Exploratory data analysis (EDA) is the first step of examining a dataset to understand its structure, data quality, averages, distributions, outliers, and relationships before building models or presentations. AutoAnalyst automates EDA by profiling every column, scoring data health, highlighting unusual entries, and plotting the right chart for each variable type.',
  },
  {
    id: 'faq-clean-messy',
    question: 'How do I clean messy data — duplicates, blanks and mixed date formats?',
    answer:
      'When you upload a file, AutoAnalyst automatically strips exact duplicate rows and subtotal or grand-total lines, converts mixed Indian and ISO date formats, parses text-formatted currency values into real numbers, and counts missing cells per column. Every single change is logged in the Cleaning Summary, and you can download the cleaned dataset immediately as CSV or Excel.',
  },
  {
    id: 'faq-spreadsheet-dashboard',
    question: 'How do I turn a spreadsheet into a dashboard?',
    answer:
      'Upload your CSV or Excel file to AutoAnalyst and your spreadsheet is turned into a complete interactive dashboard automatically. You can switch instantly between Executive, Analyst, Visual, Present, and Compact views, hide or show individual sections, and export your chosen layout as a standalone HTML report or printable PDF.',
  },
  {
    id: 'faq-privacy-server',
    question: 'Is my data uploaded to a server?',
    answer:
      'No — your file is processed right inside your browser on your own device. AutoAnalyst never uploads your spreadsheet to our servers, never stores your rows, and never sends your data to any AI service. For highly sensitive records such as bank statements or payroll data, you can also run the open-source local version completely offline.',
  },
  {
    id: 'faq-formats',
    question: 'Which file formats are supported?',
    answer:
      'AutoAnalyst supports CSV (.csv and .tsv), Microsoft Excel (.xlsx and .xls), JSON (.json), and XML (.xml) files directly in your browser. On computers, every headline total, chart, correlation, anomaly, and export is calculated from all rows in your file. On mobile devices, headline totals always come from the full file while charts and detail use all rows up to 30,000 and an evenly spread sample above that.',
  },
  {
    id: 'faq-powerbi',
    question: 'Can I open the results in Power BI?',
    answer:
      'Yes — click Open in Power BI in the Download Centre to export a cleanly typed Excel (.xlsx) file with standardized dates, parsed numeric columns, and duplicate rows removed. In Microsoft Power BI, simply choose Get Data, select the downloaded workbook, and start building custom visuals immediately.',
  },
];
