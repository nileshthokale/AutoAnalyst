import { useState } from 'react';
import {
  SEO_COMPARISON_ROWS,
  SEO_FAQ_ITEMS,
  SEO_HOW_TO_STEPS,
  SEO_USE_CASES,
  SEO_WHAT_IS_PARAGRAPHS,
} from '../data/seoContent';
import { PlusToggleIcon, ScrollReveal } from './MotionPrimitives';

/**
 * Indexable ranking content placed below the hero/product sections on the landing views.
 * Styled strictly with the existing editorial band/typography tokens and full WCAG AA contrast.
 */
export function SeoLandingContent() {
  const [openFaqId, setOpenFaqId] = useState<string | null>(SEO_FAQ_ITEMS[0]?.id ?? null);

  return (
    <div aria-label="AutoAnalyst product guide and frequently asked questions">
      {/* 1. What is AutoAnalyst? */}
      <section
        id="section-what-is-autoanalyst"
        aria-labelledby="heading-what-is-autoanalyst"
        className="band-contrast py-16 md:py-24 xl:py-32"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <ScrollReveal className="lg:col-span-5">
              <p className="meta-key mb-4">About AutoAnalyst</p>
              <h2 id="heading-what-is-autoanalyst" className="type-section">
                What is AutoAnalyst?
              </h2>
              <p className="mt-4 font-serif-display text-xl sm:text-2xl text-[var(--band-secondary)]">
                Automated data analysis without AI guessing — computed locally in your browser.
              </p>
            </ScrollReveal>

            <ScrollReveal delay={0.06} className="lg:col-span-7 space-y-5">
              {SEO_WHAT_IS_PARAGRAPHS.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-[15px] sm:text-base xl:text-lg leading-relaxed text-[var(--band-secondary)]"
                >
                  {paragraph}
                </p>
              ))}
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 2. How to analyze your data online — 4 steps */}
      <section
        id="section-how-to-analyze"
        aria-labelledby="heading-how-to-analyze"
        className="band-primary py-16 md:py-24 xl:py-32 border-t border-[var(--line-hairline)]"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="max-w-[54rem]">
            <p className="meta-key mb-4">Step-by-Step Guide</p>
            <h2 id="heading-how-to-analyze" className="type-section">
              How to analyze your data online
            </h2>
            <p className="mt-4 type-body text-[var(--band-secondary)] max-w-[44rem]">
              Go from a raw CSV or Excel spreadsheet to cleaned data, visual charts, and a
              presentation-ready dashboard in four automatic steps.
            </p>
          </ScrollReveal>

          <ol className="mt-10 md:mt-14 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6">
            {SEO_HOW_TO_STEPS.map((step, idx) => (
              <ScrollReveal
                key={step.num}
                as="li"
                delay={idx * 0.05}
                className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-7 flex flex-col justify-between"
              >
                <div>
                  <span className="text-3xl sm:text-4xl font-light tracking-[-0.04em] text-[var(--band-display)] tabular-nums">
                    {step.num}
                  </span>
                  <h3 className="mt-5 font-serif-display text-xl sm:text-2xl text-[var(--band-display)]">
                    {step.title}
                  </h3>
                  <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[var(--band-secondary)]">
                    {step.detail}
                  </p>
                </div>
              </ScrollReveal>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. Use Cases — 5 Audiences */}
      <section
        id="section-use-cases"
        aria-labelledby="heading-use-cases"
        className="band-contrast py-16 md:py-24 xl:py-32"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="max-w-[54rem]">
            <p className="meta-key mb-4">Built For Real Spreadsheets</p>
            <h2 id="heading-use-cases" className="type-section">
              Who uses AutoAnalyst?
            </h2>
            <p className="mt-4 type-body text-[var(--band-secondary)] max-w-[44rem]">
              Domain-aware column detection adapts automatically to business, operations, finance,
              and academic datasets.
            </p>
          </ScrollReveal>

          <div className="mt-10 md:mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {SEO_USE_CASES.map((uc, idx) => (
              <ScrollReveal
                key={uc.num}
                as="article"
                delay={(idx % 3) * 0.05}
                className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 flex flex-col justify-between"
              >
                <div>
                  <p className="meta-key mb-3">
                    {uc.num} · {uc.audience}
                  </p>
                  <h3 className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]">
                    {uc.title}
                  </h3>
                  <p className="mt-3.5 text-sm sm:text-[15px] leading-relaxed text-[var(--band-secondary)]">
                    {uc.detail}
                  </p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Honest Comparison Strip: AutoAnalyst vs Manual Excel vs AI Chat Tools */}
      <section
        id="section-comparison"
        aria-labelledby="heading-comparison"
        className="band-primary py-16 md:py-24 xl:py-32 border-t border-[var(--line-hairline)]"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="max-w-[56rem]">
            <p className="meta-key mb-4">Honest Comparison</p>
            <h2 id="heading-comparison" className="type-section">
              AutoAnalyst vs manual Excel vs AI chat tools
            </h2>
            <p className="mt-4 type-body text-[var(--band-secondary)] max-w-[44rem]">
              A straightforward look at how deterministic browser-side analysis compares to building
              formulas by hand or uploading spreadsheets to AI chat assistants.
            </p>
          </ScrollReveal>

          <ScrollReveal delay={0.06} className="mt-10 md:mt-14">
            <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-[var(--line-hairline)] bg-[var(--band-bg)]">
                      <th scope="col" className="py-4 px-5 meta-key w-[18%]">
                        Compare
                      </th>
                      <th scope="col" className="py-4 px-5 text-sm font-medium text-[var(--band-display)] w-[28%]">
                        AutoAnalyst
                      </th>
                      <th scope="col" className="py-4 px-5 text-sm font-medium text-[var(--band-secondary)] w-[27%]">
                        Manual Excel
                      </th>
                      <th scope="col" className="py-4 px-5 text-sm font-medium text-[var(--band-secondary)] w-[27%]">
                        AI Chat Tools
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {SEO_COMPARISON_ROWS.map((row) => (
                      <tr
                        key={row.criterion}
                        className="border-b border-[var(--line-hairline)] last:border-b-0 align-top"
                      >
                        <th
                          scope="row"
                          className="py-4 px-5 text-sm font-medium text-[var(--band-display)]"
                        >
                          {row.criterion}
                        </th>
                        <td className="py-4 px-5 text-sm leading-relaxed text-[var(--band-fg)] font-medium">
                          {row.autoAnalyst}
                        </td>
                        <td className="py-4 px-5 text-sm leading-relaxed text-[var(--band-secondary)]">
                          {row.manualExcel}
                        </td>
                        <td className="py-4 px-5 text-sm leading-relaxed text-[var(--band-secondary)]">
                          {row.aiChat}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 5. Meet the maker — Contact & Freelance Services */}
      <section
        id="section-contact"
        aria-labelledby="heading-contact"
        className="band-contrast py-16 md:py-24 xl:py-32 scroll-mt-16"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <ScrollReveal className="lg:col-span-5">
              <p className="meta-key mb-4">Meet The Maker</p>
              <h2 id="heading-contact" className="type-section">
                Built by a real person — reach me directly
              </h2>

              <div className="mt-8 flex items-center gap-4 sm:gap-5">
                <div
                  aria-hidden="true"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[var(--band-inv-bg)] text-[var(--band-inv-fg)] font-serif-display text-2xl sm:text-3xl flex items-center justify-center shrink-0 select-none"
                >
                  N
                </div>
                <div className="min-w-0">
                  <p className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]">
                    Nilesh Thokale
                  </p>
                  <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[var(--band-secondary)]">
                    Computer Science graduate · M.Sc. Data Science student · Developer of AutoAnalyst
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal
              delay={0.06}
              className="lg:col-span-7 rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 xl:p-10"
            >
              <p className="text-[15px] sm:text-base xl:text-lg leading-relaxed text-[var(--band-secondary)]">
                I built AutoAnalyst because data work in real businesses still means hours of
                cleaning messy spreadsheets before anyone sees an answer. This tool does that work
                in one automatic run — every number computed, nothing guessed. I also take on
                freelance data projects: cleaning and analysing business data, building dashboards
                and reports like the ones you see here, and custom data tools for shops, clinics,
                distributors and small teams.
              </p>

              <div className="mt-7 pt-6 border-t border-[var(--line-hairline)]">
                <p className="meta-key mb-4">Services</p>
                <ul className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 text-sm leading-relaxed text-[var(--band-fg)]">
                  <li className="pt-3 border-t border-[var(--line-hairline)]">
                    Data cleaning &amp; analysis for your business files
                  </li>
                  <li className="pt-3 border-t border-[var(--line-hairline)]">
                    Custom dashboards &amp; manager reports
                  </li>
                  <li className="pt-3 border-t border-[var(--line-hairline)]">
                    Power BI-ready datasets &amp; reports
                  </li>
                </ul>
              </div>

              <div className="mt-7 pt-6 border-t border-[var(--line-hairline)]">
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
                  <a
                    href="https://www.linkedin.com/in/nileshthokale/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 px-6 rounded-full btn-invert-solid text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>LinkedIn</span>
                    <span className="sr-only"> — Nilesh Thokale (opens in a new tab)</span>
                    <span aria-hidden="true" className="text-xs opacity-80">
                      ↗
                    </span>
                  </a>
                  <a
                    href="https://nileshthokale.vercel.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 px-6 rounded-full border border-[var(--band-fg)]/35 bg-transparent text-[var(--band-fg)] hover:bg-[var(--band-inv-bg)] hover:text-[var(--band-inv-fg)] hover:border-[var(--band-inv-bg)] transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>My Portfolio</span>
                    <span className="sr-only"> — Nilesh Thokale (opens in a new tab)</span>
                    <span aria-hidden="true" className="text-xs opacity-80">
                      ↗
                    </span>
                  </a>
                  <a
                    href="https://github.com/nileshthokale"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 px-6 rounded-full border border-[var(--band-fg)]/35 bg-transparent text-[var(--band-fg)] hover:bg-[var(--band-inv-bg)] hover:text-[var(--band-inv-fg)] hover:border-[var(--band-inv-bg)] transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>GitHub</span>
                    <span className="sr-only"> — Nilesh Thokale (opens in a new tab)</span>
                    <span aria-hidden="true" className="text-xs opacity-80">
                      ↗
                    </span>
                  </a>
                </div>

                <p className="mt-4 text-xs sm:text-sm text-[var(--band-muted)] leading-relaxed">
                  For freelance projects, message me on LinkedIn or through my portfolio — I usually
                  reply within a day.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 6. Frequently Asked Questions (8 exact questions matching FAQPage JSON-LD word-for-word) */}
      <section
        id="section-faq"
        aria-labelledby="heading-faq"
        className="band-primary py-16 md:py-24 xl:py-32"
      >
        <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <ScrollReveal className="lg:col-span-4">
              <p className="meta-key mb-4">Frequently Asked Questions</p>
              <h2 id="heading-faq" className="type-section">
                Common questions, answered plainly.
              </h2>
              <p className="mt-4 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
                Everything you need to know about analyzing CSV and Excel files online, data
                cleaning, privacy, and Power BI exports.
              </p>
            </ScrollReveal>

            <div className="lg:col-span-8 border-t border-[var(--line-hairline)]">
              {SEO_FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                const panelId = `${item.id}-panel`;
                const buttonId = `${item.id}-button`;

                return (
                  <div key={item.id} className="border-b border-[var(--line-hairline)]">
                    <h3 className="m-0">
                      <button
                        id={buttonId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                        className="w-full min-h-[56px] py-5 sm:py-6 flex items-center justify-between gap-4 text-left cursor-pointer group focus-visible:outline-2 focus-visible:outline-[var(--band-fg)] focus-visible:outline-offset-2 rounded-[8px]"
                      >
                        <span className="font-serif-display text-lg sm:text-xl xl:text-2xl text-[var(--band-display)] group-hover:opacity-80 transition-opacity">
                          {item.question}
                        </span>
                        <span className="shrink-0 w-9 h-9 rounded-full border border-[var(--line-hairline)] inline-flex items-center justify-center text-[var(--band-fg)]">
                          <PlusToggleIcon isOpen={isOpen} />
                        </span>
                      </button>
                    </h3>

                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className={`overflow-hidden ${isOpen ? '' : 'invisible'}`}>
                        <p className="pb-6 pr-4 sm:pr-12 text-[15px] sm:text-base leading-relaxed text-[var(--band-secondary)]">
                          {item.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
