import type { GuideSlug, MiniToolId } from '../engine/routes';
import type { SampleDatasetId } from '../engine/sampleCatalog';

export interface GuideTableBlock {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface GuideSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: GuideTableBlock;
  callout?: {
    label: string;
    text: string;
  };
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface GuideArticle {
  slug: GuideSlug;
  number: string;
  kicker: string;
  title: string;
  shortTitle: string;
  readTime: string;
  updatedLabel: string;
  summary: string;
  intro: string[];
  sections: GuideSection[];
  faqs: GuideFaq[];
  relatedTool: {
    toolId: MiniToolId;
    label: string;
    description: string;
  };
  relatedGuides: GuideSlug[];
  ctaSampleId: SampleDatasetId;
  ctaSampleLabel: string;
}

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    slug: 'how-to-analyze-csv-file-online',
    number: '01',
    kicker: 'Guide 01 · CSV Analysis',
    title: 'How to Analyze a CSV File Online (Free, No Coding)',
    shortTitle: 'How to Analyze a CSV File Online',
    readTime: '6 min read',
    updatedLabel: 'Updated November 2026',
    summary:
      'A practical five-step workflow for turning a raw CSV export into clean numbers, charts, and a manager-ready summary without writing formulas, SQL, or Python.',
    intro: [
      'Most business software — billing apps, e-commerce marketplaces, bank portals, CRMs, and school portals — hands you data as a CSV file. When you open that file on a Monday morning, you are usually looking at hundreds or thousands of rows and one simple question from your manager: what is actually happening here?',
      'You do not need Python, SQL, or complex Excel formulas to answer that question accurately. Below is the exact five-step process analysts follow when inspecting a fresh CSV file, the common traps that silently break totals, and how AutoAnalyst runs each step inside your browser.',
    ],
    sections: [
      {
        id: 'what-is-csv',
        heading: 'First, what is a CSV file?',
        paragraphs: [
          'CSV stands for Comma-Separated Values. Under the hood, it is a plain text file where each line is a row and each comma marks the boundary between columns. The first line normally holds the column headers — names like order_date, city, category, and price_inr — and every line underneath holds one record.',
          'Because CSV is plain text, it does not carry Excel cell formatting, column widths, or data types. A date might be stored as "14/03/2026", a rupee amount might be stored as "₹1,499/-", and a postal PIN code like "400001" looks identical to an ordinary integer. That simplicity is why CSV works everywhere, and also why raw CSV exports need a quick check before you trust a single sum or chart.',
        ],
      },
      {
        id: 'five-steps',
        heading: 'The 5 steps to analyze any CSV file',
        paragraphs: [
          'Whether you work in a spreadsheet or use a browser-based tool, reliable CSV analysis always follows the same five stages in order:',
        ],
        bullets: [
          'Step 1 — Open and verify structure: confirm the separator (comma, tab, or semicolon), verify that the first line is a real header row, and check total row and column counts.',
          'Step 2 — Clean the rows before calculating: remove exact duplicate exports, strip bottom "Total" or "Grand Total" rows, turn formatted currency strings into true numbers, and standardise mixed date formats.',
          'Step 3 — Understand each column type: separate identifiers (order IDs, PIN codes), dates, categories (city, payment mode), ordered scales (1–5 star ratings, Bronze/Silver/Gold tiers), and continuous measures (revenue, delivery minutes, balance).',
          'Step 4 — Plot the right charts for each type: time trends for dates plus money, ranked bars for categories, histograms or box plots for value spread, and scatter plots or correlation heatmaps when comparing numeric columns.',
          'Step 5 — Summarise and share a clear report: lead with the headline KPIs, answer the practical questions a manager asks (top category, recent trend, unusual spikes), and keep the cleaned CSV or Excel file ready for follow-up work.',
        ],
      },
      {
        id: 'common-mistakes',
        heading: 'Three mistakes that silently distort CSV numbers',
        paragraphs: [
          'Almost every broken spreadsheet report traces back to one of three everyday CSV quirks. Catching them takes seconds once you know what to look for:',
        ],
        table: {
          caption: 'Common raw CSV issues and what happens if they are skipped',
          headers: ['CSV issue', 'What it looks like in the file', 'What goes wrong if ignored'],
          rows: [
            [
              'Summary / Totals rows',
              'A final row labelled "Grand Total" or "Sub Total" exported from accounting software',
              'Doubles your total revenue and drags every average far above reality',
            ],
            [
              'Numbers stored as text',
              '"₹1,165/-", "Rs. 2,400", or numbers with stray spaces and commas',
              'Spreadsheet SUM ignores those cells or drops them silently from charts',
            ],
            [
              'Mixed date formats',
              '"05/03/2026" (dd/mm) mixed with "2026-03-14" or "14-Mar-26"',
              'Monthly trend lines split one month across wrong dates or sort alphabetically',
            ],
          ],
        },
        callout: {
          label: 'Also watch out for partial months',
          text: 'If your CSV covers January through May in full, plus only the first 6 days of June, comparing June’s total directly against May will look like an 80% crash. Always compare daily averages whenever the latest period is incomplete.',
        },
      },
      {
        id: 'how-autoanalyst-automates',
        heading: 'How AutoAnalyst automates all 5 steps in one run',
        paragraphs: [
          'AutoAnalyst was built to run those exact five steps automatically using fixed, deterministic rules — never AI guessing. When you drop a CSV, Excel (.xlsx), JSON, or XML file (or paste a table directly from Excel or Google Sheets), the engine parses the file right inside your browser tab.',
          'First, the cleaner strips exact duplicate rows and subtotal/grand-total lines, converts Indian and standard currency text into clean numeric values, normalises mixed dates, and records every single fix in a transparent Cleaning Summary. Next, the column classifier identifies IDs, dates, categories, ordered scales (like credit tiers or ratings), and numeric measures so PIN codes are never averaged and star ratings stay in 1★ to 5★ order.',
          'Finally, the dashboard presents your data in five switchable styles — Executive, Analyst, Visual, Present, and Compact — alongside plain-language Manager Questions, anomaly alerts, interactive charts, and one-click exports (Cleaned CSV, standalone HTML report, printable PDF, PNG charts, ZIP bundle, and a Power BI-ready Excel workbook). Every file stays on your device and disappears the moment you close the tab.',
        ],
      },
    ],
    faqs: [
      {
        question: 'How large a CSV file can I analyze online in AutoAnalyst?',
        answer:
          'On desktop and laptop browsers, AutoAnalyst analyses the full file with no row cap — computing exact totals, charts, correlations, anomalies, and cleaned exports from every row (limited only by your device memory). On phones and tablets, headline totals always come from the full file, while charts and detail use all rows up to 30,000 and a clearly labelled evenly spread sample above 30,000 rows.',
      },
      {
        question: 'Does AutoAnalyst upload my CSV file to a server or an AI model?',
        answer:
          'No. Your file is parsed, cleaned, and analysed locally inside your browser using coded rules. Nothing is sent to an AI service or stored on our servers.',
      },
      {
        question: 'Can I download the cleaned CSV after analysis?',
        answer:
          'Yes. Once you are signed in on the live site (or immediately in the local offline version), click Cleaned CSV in the Download Centre to save the deduplicated, cleanly typed spreadsheet to your device.',
      },
    ],
    relatedTool: {
      toolId: 'histogram-maker',
      label: 'Try the free Histogram Maker',
      description: 'Want to check the spread of a single numeric column right away? Paste values and download a PNG histogram with no sign-up.',
    },
    relatedGuides: ['how-to-clean-messy-excel-data', 'what-is-exploratory-data-analysis'],
    ctaSampleId: 'ecommerce',
    ctaSampleLabel: 'Explore the E-Commerce sample in AutoAnalyst →',
  },
  {
    slug: 'how-to-clean-messy-excel-data',
    number: '02',
    kicker: 'Guide 02 · Data Cleaning',
    title: 'How to Clean Messy Excel Data: Duplicates, Blanks, ₹ Amounts & Dates',
    shortTitle: 'How to Clean Messy Excel Data',
    readTime: '7 min read',
    updatedLabel: 'Updated November 2026',
    summary:
      'A concrete walkthrough of the six spreadsheet messes that break totals and charts — with before/after examples, manual Excel steps, and how AutoAnalyst cleans them automatically.',
    intro: [
      'Real business spreadsheets rarely look like textbook tables. Tally exports carry trailing "/-" marks on rupee amounts, staff copy-paste rows twice by accident, dates arrive in three different formats from three regional branches, and a "Grand Total" row sits quietly at line 412 waiting to double your revenue.',
      'Before you build a pivot table or send a summary to your manager, you have to clean the table. Here are the six messes that show up most often in Indian and international Excel sheets, how to fix each one by hand in Excel, and how AutoAnalyst handles them automatically while scoring your sheet with a Data Health Score.',
    ],
    sections: [
      {
        id: 'six-common-messes',
        heading: 'The 6 most common Excel messes (before and after)',
        paragraphs: [
          'Every item below comes directly from real-world billing, retail, clinic, and operations sheets:',
        ],
        table: {
          caption: 'Six everyday Excel issues with realistic before and after examples',
          headers: ['#', 'Messy pattern', 'Before (raw cell / row)', 'After (clean data)'],
          rows: [
            [
              '1',
              'Duplicate rows',
              'ORD-1042 | Mumbai | ₹2,450 (repeated twice identically)',
              '1 unique row kept; exact duplicate removed and logged',
            ],
            [
              '2',
              'Blank cells & missing tokens',
              '"", "N/A", "null", "-", "--", "#N/A" mixed in one column',
              'Standardised as true empty values and counted honestly per column',
            ],
            [
              '3',
              'Amounts stored as text',
              '"₹1,165/-", "Rs. 2,053", "INR 4,500", "(1,200)"',
              '1165, 2053, 4500, -1200 stored as real numbers',
            ],
            [
              '4',
              'Mixed date formats',
              '"14/03/2026", "03-14-2026", "14 Mar 2026", "2026-03-14"',
              'Consistent ISO dates (2026-03-14) ready for monthly grouping',
            ],
            [
              '5',
              'Totals & subtotal rows',
              'Row 257: Category = "Grand Total", Amount = ₹48,92,100',
              'Summary row stripped before totals and averages are computed',
            ],
            [
              '6',
              'Inconsistent category spelling',
              '"bengaluru", "Bengaluru ", "BENGALURU" split into 3 bars',
              'Trimmed and cleanly normalised so one city appears once',
            ],
          ],
        },
      },
      {
        id: 'manual-excel-fixes',
        heading: 'How to fix each one manually in Excel',
        paragraphs: [
          'If you are cleaning a workbook inside Microsoft Excel by hand, work on a saved copy of the file and follow this checklist:',
        ],
        bullets: [
          '1. Duplicate rows: select your full table, open the Data tab, click Remove Duplicates, keep all columns checked, and note how many rows Excel deletes.',
          '2. Blank cells and fake nulls: press Ctrl+H (Find & Replace) to clear literal "N/A", "null", or "-" placeholders (check "Match entire cell contents" so you do not erase hyphens inside product names), then use =COUNTBLANK() to see which columns have gaps.',
          '3. Currency text like "₹1,165/-": run Find & Replace to remove "₹", "Rs.", "/-", and commas, then select the column, open Data → Text to Columns → Finish so Excel converts left-aligned text back into real right-aligned numbers. Watch accounting parentheses like "(1,200)" carefully so negatives stay negative.',
          '4. Mixed dd/mm and mm/dd dates: never rely on Format Cells alone — formatting changes appearance, not underlying text. Use Data → Text to Columns → Step 3 → Date (DMY or MDY) on consistent subsets, or write a helper column with DATEVALUE / TEXTSPLIT to rebuild clean YYYY-MM-DD dates.',
          '5. Totals and subtotal rows: filter the first text column for words like "Total", "Sub Total", or "Grand Total", and also check the bottom five rows visually before running any SUM or AVERAGE.',
          '6. Inconsistent category spellings: create a helper column with =TRIM(PROPER(A2)) to strip hidden trailing spaces and align capitalisation, then paste values back over the original column and inspect the filter dropdown for remaining typos.',
        ],
      },
      {
        id: 'automatic-cleaning-health-score',
        heading: 'How AutoAnalyst cleans all 6 automatically — and scores Data Health',
        paragraphs: [
          'Doing those six steps by hand takes 20 to 45 minutes every time a fresh export arrives, and it is easy to miss a single totals row or a stubborn "/-" cell. When you drop an Excel (.xlsx or .xls) or CSV file into AutoAnalyst, the cleaning engine performs all six checks in one deterministic pass right inside your browser.',
          'It strips exact duplicate rows, detects and removes subtotal and grand-total rows before computing KPIs, parses Indian currency text ("₹1,165/-", "Rs. 2,053", "INR 4,500", and accounting negatives "(1,200)") into clean numbers, resolves mixed Indian and ISO dates, standardises missing tokens, and trims trailing spaces in text columns. Every fix is listed explicitly in the Cleaning Summary so you can verify exactly what changed.',
          'On top of that, AutoAnalyst calculates a 0–100 Data Health Score across completeness, consistency, duplicates, and flagged anomalies. A score of 90+ means the sheet is ready to present; a lower score pinpoints which column has missing entries or extreme outliers so you know where to double-check the source system — and you can export the cleaned file immediately as a CSV or Power BI-ready Excel workbook.',
        ],
        callout: {
          label: 'Need to check outliers right now?',
          text: 'Outliers are often data-entry typos (an extra zero on a ₹500 invoice turning it into ₹5,000) rather than real sales. A box plot spots those points in one glance.',
        },
      },
    ],
    faqs: [
      {
        question: 'Does AutoAnalyst modify my original Excel file?',
        answer:
          'Never. Your original file on disk stays untouched. AutoAnalyst reads a copy in browser memory and lets you download a separate cleaned CSV or .xlsx file when you are ready.',
      },
      {
        question: 'Why does Excel fail to sum cells that say ₹1,165/-?',
        answer:
          'Because of the trailing "/-" and currency prefix, Excel stores the cell as text rather than a number. Excel’s SUM function silently skips text cells, which makes your totals lower than reality.',
      },
      {
        question: 'What is a good Data Health Score?',
        answer:
          'A Data Health Score above 85 usually indicates low missingness, few duplicates, and clean column formatting. Lower scores highlight specific issues — such as high blank rates or unusual numeric spikes — right inside the Data Health panel.',
      },
    ],
    relatedTool: {
      toolId: 'box-plot-maker',
      label: 'Try the free Box Plot Maker',
      description: 'Paste any column of amounts or measurements to inspect quartiles, IQR, and exact flagged outliers immediately.',
    },
    relatedGuides: ['how-to-analyze-csv-file-online', 'what-is-exploratory-data-analysis'],
    ctaSampleId: 'banking',
    ctaSampleLabel: 'Explore the Banking sample in AutoAnalyst →',
  },
  {
    slug: 'what-is-exploratory-data-analysis',
    number: '03',
    kicker: 'Guide 03 · EDA Fundamentals',
    title: "What Is Exploratory Data Analysis (EDA)? A Beginner's Guide",
    shortTitle: 'What Is Exploratory Data Analysis (EDA)?',
    readTime: '6 min read',
    updatedLabel: 'Updated November 2026',
    summary:
      'A plain-English introduction to exploratory data analysis (EDA): what it means, the four questions it answers, the five checks professionals run, and a worked e-commerce example.',
    intro: [
      'Exploratory Data Analysis — usually shortened to EDA — sounds like an academic term, yet it describes something deeply practical: getting to know a dataset properly before making decisions, building a presentation, or training a model.',
      'Statistician John Tukey popularised EDA in the 1970s with a simple philosophy: look closely at the data first, let patterns and surprises surface honestly, and never blindly trust a single average. Here is how EDA works in plain language, step by step.',
    ],
    sections: [
      {
        id: 'four-questions',
        heading: 'The 4 questions every EDA session answers',
        paragraphs: [
          'When an analyst opens an unfamiliar spreadsheet, they are trying to answer four straightforward questions before jumping to conclusions:',
        ],
        bullets: [
          '1. What is inside this file? How many records and columns exist, what time period does it cover, and what does each column represent?',
          '2. Can I trust the data quality? Are there missing values, duplicate rows, broken numbers, or impossible entries?',
          '3. What does "typical" look like — and what stands out? What are the mean, median, spread, top categories, and extreme outliers?',
          '4. What moves together or changes over time? Are sales rising or dipping month to month, and do two variables (like delivery time and customer rating) show a real relationship?',
        ],
      },
      {
        id: 'five-professional-checks',
        heading: 'The 5 checks professionals run in every EDA',
        paragraphs: [
          'Whether an analyst uses Python notebooks, R, Excel, or an automated tool, a thorough EDA always covers five concrete checks:',
        ],
        bullets: [
          'Shape and schema check: count rows and columns, confirm primary IDs are unique, and classify every column as numeric, categorical, ordered scale, date, or identifier.',
          'Missingness and duplicate check: measure what percentage of each column is blank and strip duplicate exports so counts are honest.',
          'Distribution check (univariate analysis): inspect histograms, box plots, mean vs. median, quartiles (Q1, Q3), and standard deviation. When the mean is far higher than the median, a handful of very large values are skewing the average.',
          'Outlier check: flag points sitting beyond 1.5× the interquartile range (IQR) so you can decide whether they are genuine mega-orders or data-entry mistakes.',
          'Relationship check (bivariate analysis): group your main metric by key categories, trace time trends across complete periods, and inspect correlations across numeric columns.',
        ],
      },
      {
        id: 'worked-ecommerce-example',
        heading: 'A worked mini-example: 260 e-commerce orders',
        paragraphs: [
          'Suppose you receive a 260-row retail export (ecommerce_orders_india_2026.csv) covering six months of Indian online orders with columns for order date, category, brand, city, payment mode, price in ₹, discount %, and customer rating.',
          'Running the five EDA checks reveals a clear story in under a minute:',
        ],
        table: {
          caption: 'Worked EDA checklist on an Indian e-commerce order export',
          headers: ['EDA check', 'What it uncovers in the sample', 'Why it matters'],
          rows: [
            [
              'Shape & cleaning',
              '4 exact duplicate rows removed, ₹ comma strings parsed, mixed dates standardised → 256 clean orders',
              'Prevents double-counted orders before any chart is drawn',
            ],
            [
              'Distribution & skew',
              'Median item price is ₹3,631 while higher-ticket electronics pull the average up; 38 outliers flagged on a box plot',
              'Shows that reporting only the mean hides what a typical shopper spends',
            ],
            [
              'Category & payment share',
              'Electronics dominates revenue while UPI accounts for nearly half (~50%) of all orders on the donut chart',
              'Tells operations where revenue concentration and checkout volume live',
            ],
            [
              'Time trend & spikes',
              'Monthly revenue climbs from Jan to Jun with a clear mega-sale spike day flagged in anomalies',
              'Separates steady growth from one-off promotional surges',
            ],
          ],
        },
      },
      {
        id: 'automated-eda-in-autoanalyst',
        heading: 'How AutoAnalyst runs structured EDA automatically',
        paragraphs: [
          'Running those checks by hand for every new dataset takes hours of repetitive setup. AutoAnalyst automates the entire EDA workflow deterministically in your browser: it profiles every column in the Column Explorer, computes a 0–100 Data Health Score, chooses the appropriate chart for each variable type (time trend, ranked bars, ordered rating scale, histogram, box plot with Tukey 1.5×IQR outliers, donut share chart, and multi-column correlation heatmap), and translates the key findings into plain-English Manager Questions.',
          'Every single number is calculated directly from your rows — never generated by an AI model — so you can verify any total, inspect the underlying distribution, override a column type if needed, and share the dashboard immediately.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Do I need to know Python or R to perform exploratory data analysis?',
        answer:
          'No. While Python (pandas) and R are popular for coding workflows, the core steps of EDA — checking missing values, distributions, outliers, category shares, and correlations — can be done visually in your browser with AutoAnalyst without writing a single line of code.',
      },
      {
        question: 'What is the difference between mean and median during EDA?',
        answer:
          'The mean is the arithmetic average (sum divided by count), while the median is the exact middle value when sorted. Whenever a dataset has extreme high values — such as luxury orders or salaries — the median represents a typical record much more honestly than the mean.',
      },
      {
        question: 'Can I compute mean, median, and standard deviation for a quick list of numbers?',
        answer:
          'Yes — open our free Descriptive Statistics Calculator, paste any numbers or spreadsheet column, and get all 13 summary metrics instantly with one-click text copy.',
      },
    ],
    relatedTool: {
      toolId: 'descriptive-statistics-calculator',
      label: 'Try the free Descriptive Statistics Calculator',
      description: 'Paste any list of numbers or spreadsheet column to calculate count, mean, median, mode, variance, SD, quartiles, IQR, and skewness instantly.',
    },
    relatedGuides: ['how-to-analyze-csv-file-online', 'how-to-clean-messy-excel-data'],
    ctaSampleId: 'ecommerce',
    ctaSampleLabel: 'Run live EDA on the E-Commerce sample →',
  },
];

export function getGuideBySlug(slug: GuideSlug): GuideArticle {
  return GUIDE_ARTICLES.find((g) => g.slug === slug) ?? GUIDE_ARTICLES[0];
}
