export type MiniToolId =
  | 'histogram-maker'
  | 'box-plot-maker'
  | 'descriptive-statistics-calculator'
  | 'statistical-test-calculator'
  | 'correlation-coefficient-calculator'
  | 'linear-regression-calculator'
  | 'mean-median-mode-calculator'
  | 'standard-deviation-calculator';

export type GuideSlug =
  | 'how-to-analyze-csv-file-online'
  | 'how-to-clean-messy-excel-data'
  | 'what-is-exploratory-data-analysis';

export type PublicPageRoute =
  | { kind: 'app' }
  | { kind: 'login' }
  | { kind: 'share' }
  | { kind: 'tool'; toolId: MiniToolId }
  | { kind: 'guides-index' }
  | { kind: 'tools-index' }
  | { kind: 'privacy' }
  | { kind: 'guide'; slug: GuideSlug }
  | { kind: 'not-found'; pathname: string };

export interface PageSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  ogType: 'website' | 'article';
  robots?: string;
}

const SITE_ORIGIN = 'https://autooanalyst.vercel.app';

export const HOME_SEO_META: PageSeoMeta = {
  title: 'AutoAnalyst — Free Online Data Analysis Tool | Analyze CSV & Excel Automatically',
  description:
    'Free online data analysis tool. Upload a CSV or Excel file and get automatic cleaning, charts, insights and a manager-ready dashboard. No coding. Files never leave your device.',
  canonicalPath: '/',
  ogType: 'website',
};

export const NOT_FOUND_SEO_META: PageSeoMeta = {
  title: 'Page not found — AutoAnalyst',
  description:
    'This page does not exist on AutoAnalyst. Your data and history remain safe in this browser.',
  canonicalPath: '/',
  ogType: 'website',
  robots: 'noindex, nofollow',
};

export const LOGIN_SEO_META: PageSeoMeta = {
  title: 'Sign in — AutoAnalyst',
  description:
    'Sign in with Google or create your free AutoAnalyst email account.',
  canonicalPath: '/login',
  ogType: 'website',
  robots: 'noindex, nofollow',
};

export const PRIVACY_SEO_META: PageSeoMeta = {
  title: 'Privacy — AutoAnalyst',
  description:
    'How AutoAnalyst handles your data: files are analysed in your browser, history stays on your device, and only login records are stored.',
  canonicalPath: '/privacy',
  ogType: 'website',
};

export const TOOLS_INDEX_SEO_META: PageSeoMeta = {
  title: 'Free Online Data Tools — Histogram, Box Plot & Statistics Calculators',
  description:
    'Free browser data tools: histogram maker, box plot maker, descriptive statistics, statistical tests, correlation, linear regression, mean median mode and standard deviation calculators. No sign-up.',
  canonicalPath: '/tools',
  ogType: 'website',
};

export const SHARE_SEO_META: PageSeoMeta = {
  title: 'Shared Report — AutoAnalyst',
  description:
    'Read-only shared data analysis report created with AutoAnalyst.',
  canonicalPath: '/share',
  ogType: 'website',
  robots: 'noindex, nofollow',
};

export const MINI_TOOL_META: Record<MiniToolId, PageSeoMeta> = {
  'histogram-maker': {
    title: 'Histogram Maker — Free Online Histogram Generator',
    description:
      'Free online histogram maker. Paste or upload your data, choose bins and download a clean histogram as PNG. No sign-up, no coding — runs in your browser.',
    canonicalPath: '/tools/histogram-maker',
    ogType: 'website',
  },
  'box-plot-maker': {
    title: 'Box Plot Maker — Free Online Box Plot Generator',
    description:
      'Free online box plot maker. Paste or upload data to get median, quartiles, IQR and outliers instantly, and download the chart as PNG. No sign-up needed.',
    canonicalPath: '/tools/box-plot-maker',
    ogType: 'website',
  },
  'descriptive-statistics-calculator': {
    title: 'Descriptive Statistics Calculator — Mean, Median, SD Online',
    description:
      'Free descriptive statistics calculator. Paste or upload data to get mean, median, mode, standard deviation, variance and quartiles instantly. No sign-up, works in your browser.',
    canonicalPath: '/tools/descriptive-statistics-calculator',
    ogType: 'website',
  },
  'statistical-test-calculator': {
    title: 'Statistical Test Calculator — t-Test, Chi-Square & Correlation Online',
    description:
      'Free online statistical test calculator. Run one-sample t-test, Welch two-sample t-test, paired t-test, Chi-square test, and Pearson correlation in your browser with plain-English p-value verdicts.',
    canonicalPath: '/tools/statistical-test-calculator',
    ogType: 'website',
  },
  'correlation-coefficient-calculator': {
    title: 'Correlation Coefficient Calculator — Pearson r Online Free',
    description:
      'Free correlation coefficient calculator. Paste two columns to get Pearson r, R², strength verdict and a scatter plot instantly. No sign-up, runs in your browser.',
    canonicalPath: '/tools/correlation-coefficient-calculator',
    ogType: 'website',
  },
  'linear-regression-calculator': {
    title: 'Linear Regression Calculator — Equation, Slope & R² Online',
    description:
      'Free linear regression calculator. Paste X and Y columns to get the regression equation, slope, intercept, R², scatter plot and predictions. No sign-up needed.',
    canonicalPath: '/tools/linear-regression-calculator',
    ogType: 'website',
  },
  'mean-median-mode-calculator': {
    title: 'Mean Median Mode Calculator — Average Calculator Online Free',
    description:
      'Free mean, median and mode calculator with step-by-step working. Paste numbers or a spreadsheet column and get the average, middle value and most frequent value instantly.',
    canonicalPath: '/tools/mean-median-mode-calculator',
    ogType: 'website',
  },
  'standard-deviation-calculator': {
    title: 'Standard Deviation Calculator — Sample & Population SD Online',
    description:
      'Free standard deviation calculator with step-by-step working. Paste numbers to get sample and population standard deviation and variance instantly. No sign-up, in your browser.',
    canonicalPath: '/tools/standard-deviation-calculator',
    ogType: 'website',
  },
};

export const GUIDES_INDEX_META: PageSeoMeta = {
  title: 'Data Analysis Guides — AutoAnalyst',
  description:
    'Plain-language guides to analysing CSV files online, cleaning messy Excel spreadsheets, and running exploratory data analysis (EDA) without coding.',
  canonicalPath: '/guides',
  ogType: 'website',
};

export const GUIDE_PAGE_META: Record<GuideSlug, PageSeoMeta> = {
  'how-to-analyze-csv-file-online': {
    title: 'How to Analyze a CSV File Online (Free, No Coding)',
    description:
      'Learn how to analyze a CSV file online in 5 clear steps — open, clean, classify columns, build charts, and share a report without writing formulas or code.',
    canonicalPath: '/guides/how-to-analyze-csv-file-online',
    ogType: 'article',
  },
  'how-to-clean-messy-excel-data': {
    title: 'How to Clean Messy Excel Data: Duplicates, Blanks, ₹ Amounts & Dates',
    description:
      'Fix the 6 most common Excel data messes — duplicates, blank cells, ₹ text amounts, mixed dates, totals rows, and spelling drift — manually or automatically.',
    canonicalPath: '/guides/how-to-clean-messy-excel-data',
    ogType: 'article',
  },
  'what-is-exploratory-data-analysis': {
    title: "What Is Exploratory Data Analysis (EDA)? A Beginner's Guide",
    description:
      'A plain-language beginner guide to exploratory data analysis (EDA): the 4 questions it answers, the 5 checks analysts run, and a worked e-commerce example.',
    canonicalPath: '/guides/what-is-exploratory-data-analysis',
    ogType: 'article',
  },
};

export function normalizePathname(pathname: string): string {
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned.toLowerCase();
}

export function parsePublicRoute(pathname: string): PublicPageRoute {
  const norm = normalizePathname(pathname);

  if (norm === '/' || norm === '/index.html') {
    return { kind: 'app' };
  }
  if (norm === '/login') {
    return { kind: 'login' };
  }
  if (norm === '/share') {
    return { kind: 'share' };
  }
  if (norm === '/tools/histogram-maker') {
    return { kind: 'tool', toolId: 'histogram-maker' };
  }
  if (norm === '/tools/box-plot-maker') {
    return { kind: 'tool', toolId: 'box-plot-maker' };
  }
  if (norm === '/tools/descriptive-statistics-calculator') {
    return { kind: 'tool', toolId: 'descriptive-statistics-calculator' };
  }
  if (norm === '/tools/statistical-test-calculator') {
    return { kind: 'tool', toolId: 'statistical-test-calculator' };
  }
  if (norm === '/tools/correlation-coefficient-calculator') {
    return { kind: 'tool', toolId: 'correlation-coefficient-calculator' };
  }
  if (norm === '/tools/linear-regression-calculator') {
    return { kind: 'tool', toolId: 'linear-regression-calculator' };
  }
  if (norm === '/tools/mean-median-mode-calculator') {
    return { kind: 'tool', toolId: 'mean-median-mode-calculator' };
  }
  if (norm === '/tools/standard-deviation-calculator') {
    return { kind: 'tool', toolId: 'standard-deviation-calculator' };
  }
  if (norm === '/privacy') {
    return { kind: 'privacy' };
  }
  if (norm === '/tools') {
    return { kind: 'tools-index' };
  }
  if (norm === '/guides') {
    return { kind: 'guides-index' };
  }
  if (norm === '/guides/how-to-analyze-csv-file-online') {
    return { kind: 'guide', slug: 'how-to-analyze-csv-file-online' };
  }
  if (norm === '/guides/how-to-clean-messy-excel-data') {
    return { kind: 'guide', slug: 'how-to-clean-messy-excel-data' };
  }
  if (norm === '/guides/what-is-exploratory-data-analysis') {
    return { kind: 'guide', slug: 'what-is-exploratory-data-analysis' };
  }
  return { kind: 'not-found', pathname: norm };
}

export function getSeoMetaForRoute(route: PublicPageRoute): PageSeoMeta {
  if (route.kind === 'login') return LOGIN_SEO_META;
  if (route.kind === 'share') return SHARE_SEO_META;
  if (route.kind === 'tool') return MINI_TOOL_META[route.toolId];
  if (route.kind === 'guides-index') return GUIDES_INDEX_META;
  if (route.kind === 'tools-index') return TOOLS_INDEX_SEO_META;
  if (route.kind === 'privacy') return PRIVACY_SEO_META;
  if (route.kind === 'guide') return GUIDE_PAGE_META[route.slug];
  if (route.kind === 'not-found') return NOT_FOUND_SEO_META;
  return HOME_SEO_META;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Synchronizes document title, meta description, robots, canonical URL, Open Graph,
 * and Twitter Card tags for the active SPA route.
 */
export function applyDocumentSeo(meta: PageSeoMeta): void {
  if (typeof document === 'undefined') return;

  const isNoIndex = Boolean(meta.robots?.includes('noindex'));

  document.title = meta.title;
  setMetaTag('name', 'description', meta.description);
  setMetaTag('name', 'robots', meta.robots ?? 'index, follow');
  setMetaTag('property', 'og:type', meta.ogType);
  setMetaTag('property', 'og:title', meta.title);
  setMetaTag('property', 'og:description', meta.description);
  setMetaTag('name', 'twitter:title', meta.title);
  setMetaTag('name', 'twitter:description', meta.description);

  const canonicalUrl = `${SITE_ORIGIN}${meta.canonicalPath}`;
  setMetaTag('property', 'og:url', canonicalUrl);

  const existingCanonical = document.head.querySelector('link[rel="canonical"]');
  if (isNoIndex) {
    existingCanonical?.remove();
    return;
  }

  let canonicalLink = existingCanonical;
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', canonicalUrl);
}
