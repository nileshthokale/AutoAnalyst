import { memo } from 'react';
import { ScrollReveal } from './MotionPrimitives';

const FREE_TOOLS = [
  {
    name: 'Histogram Maker',
    path: '/tools/histogram-maker',
    detail: 'See how your numbers are spread, with bins you control.',
  },
  {
    name: 'Box Plot Maker',
    path: '/tools/box-plot-maker',
    detail: 'Median, quartiles, IQR and outliers in one chart.',
  },
  {
    name: 'Descriptive Statistics',
    path: '/tools/descriptive-statistics-calculator',
    detail: 'Mean, median, SD, variance and quartiles instantly.',
  },
  {
    name: 'Statistical Tests',
    path: '/tools/statistical-test-calculator',
    detail: 't-tests, Chi-square and Pearson with plain verdicts.',
  },
  {
    name: 'Correlation Calculator',
    path: '/tools/correlation-coefficient-calculator',
    detail: 'Pearson r, R² and a scatter plot for two columns.',
  },
  {
    name: 'Linear Regression',
    path: '/tools/linear-regression-calculator',
    detail: 'Equation, slope, R² and predictions from X and Y.',
  },
  {
    name: 'Mean Median Mode',
    path: '/tools/mean-median-mode-calculator',
    detail: 'Average, middle value and most frequent, step by step.',
  },
  {
    name: 'Standard Deviation',
    path: '/tools/standard-deviation-calculator',
    detail: 'Sample and population SD with full working.',
  },
];

/** Home-page free tools section: all 8 mini-tools as real links, visible on
 *  desktop and mobile. No sign-in needed for any of them. */
export const FreeToolsSection = memo(function FreeToolsSection() {
  return (
    <section
      id="section-free-tools"
      aria-labelledby="heading-free-tools"
      className="band-primary py-16 md:py-24 lg:py-32 scroll-mt-12"
    >
      <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <ScrollReveal>
          <p className="meta-key mb-4 sm:mb-6">Free Tools · No Sign-In Required</p>
          <h2 id="heading-free-tools" className="type-mega max-w-[54rem]">
            Eight free calculators. Paste numbers, get answers.
          </h2>
          <p className="mt-5 sm:mt-7 text-base sm:text-lg leading-relaxed text-[var(--band-secondary)] max-w-[44rem]">
            Quick statistics tools that run fully in your browser — no account, no upload, your
            numbers never leave this device.
          </p>
        </ScrollReveal>

        <div className="mt-10 md:mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {FREE_TOOLS.map((tool, idx) => (
            <ScrollReveal key={tool.path} delay={(idx % 4) * 0.06} className="h-full">
              <a
                href={tool.path}
                className="group flex h-full flex-col justify-between rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-5 md:p-6 hover:border-[var(--band-muted)] transition-colors duration-200"
              >
                <div>
                  <p className="meta-key tabular-nums mb-3">
                    Tool {String(idx + 1).padStart(2, '0')}
                  </p>
                  <h3 className="font-serif-display text-xl md:text-2xl text-[var(--band-display)] leading-tight">
                    {tool.name}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--band-secondary)]">
                    {tool.detail}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--band-fg)]">
                  Open tool
                  <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5">
                    →
                  </span>
                </span>
              </a>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
});
