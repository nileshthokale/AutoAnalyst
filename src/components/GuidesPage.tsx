import { useMemo, useState } from 'react';
import { GUIDE_ARTICLES, getGuideBySlug } from '../data/guidesData';
import type { GuideSlug } from '../engine/routes';
import { SAMPLE_CATALOG } from '../engine/sampleCatalog';
import type { SampleDatasetMeta } from '../engine/sampleCatalog';
import { HeroBlock, HeroLines, ScrollReveal } from './MotionPrimitives';

interface GuidesPageProps {
  slug?: GuideSlug;
  onNavigatePath: (path: string) => void;
  onAnalyzeFullFile: () => void;
  onOpenSample: (sample: SampleDatasetMeta) => void;
}

const FREE_TOOLS_LIST = [
  {
    path: '/tools/histogram-maker',
    kicker: 'Tool 01',
    title: 'Histogram Maker',
    summary: 'Paste numbers or a column, adjust bin counts live, and download a 2x PNG histogram.',
  },
  {
    path: '/tools/box-plot-maker',
    kicker: 'Tool 02',
    title: 'Box Plot Maker',
    summary: 'Get exact median, Q1, Q3, IQR, Tukey whiskers, and listed outliers in one click.',
  },
  {
    path: '/tools/descriptive-statistics-calculator',
    kicker: 'Tool 03',
    title: 'Descriptive Statistics Calculator',
    summary: 'Compute mean, median, mode, variance, SD, quartiles, and skewness with text copy.',
  },
  {
    path: '/tools/statistical-test-calculator',
    kicker: 'Tool 04',
    title: 'Statistical Test Calculator',
    summary:
      'Run one-sample, Welch two-sample, and paired t-tests, Chi-square, and Pearson correlation with plain-English verdicts.',
  },
  {
    path: '/tools/correlation-coefficient-calculator',
    kicker: 'Tool 05',
    title: 'Correlation Coefficient Calculator',
    summary: 'Paste two columns to get Pearson r, R², a strength verdict, and a scatter plot.',
  },
  {
    path: '/tools/linear-regression-calculator',
    kicker: 'Tool 06',
    title: 'Linear Regression Calculator',
    summary: 'Fit ŷ = a + bx with slope, intercept, R², scatter plot, and a prediction box.',
  },
  {
    path: '/tools/mean-median-mode-calculator',
    kicker: 'Tool 07',
    title: 'Mean Median Mode Calculator',
    summary: 'Average, middle value, and most frequent value with sorted-list working shown.',
  },
  {
    path: '/tools/standard-deviation-calculator',
    kicker: 'Tool 08',
    title: 'Standard Deviation Calculator',
    summary: 'Sample and population SD and variance with full step-by-step working table.',
  },
];

export function GuidesPage({
  slug,
  onNavigatePath,
  onAnalyzeFullFile,
  onOpenSample,
}: GuidesPageProps) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  const handleAnchorNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigatePath(path);
  };

  if (!slug) {
    // ===== GUIDES INDEX PAGE (/guides) =====
    return (
      <main>
        <section className="band-primary pt-24 md:pt-32 xl:pt-40 pb-12 md:pb-16">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
            <div className="aurora-panel rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-20 border border-[var(--line-hairline)]">
              <HeroBlock delay={0.02} y={10}>
                <p className="meta-key text-[#111114]/70 dark:text-[#F7F3EA]/75 mb-4">
                  AutoAnalyst Library · Plain-Language Guides
                </p>
              </HeroBlock>
              <HeroLines
                lines={['Data Analysis Guides', 'Practical, no-jargon playbooks.']}
                className="type-section sm:type-mega text-[#111114] dark:text-[#F7F3EA]"
                baseDelay={0.06}
                stagger={0.08}
              />
              <HeroBlock delay={0.2} y={12}>
                <p className="mt-5 sm:mt-8 text-base sm:text-lg text-[#111114]/82 dark:text-[#F7F3EA]/84 max-w-[46rem] leading-relaxed">
                  Step-by-step walkthroughs on analysing CSV files online, cleaning messy Excel
                  spreadsheets, and running exploratory data analysis — written for real business
                  data, students, and analysts.
                </p>
              </HeroBlock>
            </div>
          </div>
        </section>

        {/* Three Full Guides Grid */}
        <section aria-label="All data analysis guides" className="band-primary pb-16 md:pb-24">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {GUIDE_ARTICLES.map((guide, idx) => (
                <ScrollReveal key={guide.slug} delay={idx * 0.06}>
                  <a
                    href={`/guides/${guide.slug}`}
                    onClick={(e) => handleAnchorNav(e, `/guides/${guide.slug}`)}
                    className="group h-full rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 flex flex-col justify-between hover:border-[var(--band-fg)] transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="meta-key">{guide.kicker}</span>
                        <span className="text-xs text-[var(--band-muted)]">{guide.readTime}</span>
                      </div>
                      <h2 className="mt-4 font-serif-display text-2xl sm:text-[1.75rem] leading-[1.2] text-[var(--band-display)] group-hover:underline underline-offset-4">
                        {guide.title}
                      </h2>
                      <p className="mt-3.5 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
                        {guide.summary}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[var(--line-hairline)] flex items-center justify-between text-xs font-medium text-[var(--band-display)]">
                      <span>Read full guide</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-300 group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </div>
                  </a>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        {/* Companion Free Browser Mini-Tools */}
        <section aria-labelledby="guides-mini-tools-heading" className="band-contrast py-16 md:py-24">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
            <ScrollReveal>
              <p className="meta-key mb-3">Free Browser Mini-Tools · No Sign-Up</p>
              <h2 id="guides-mini-tools-heading" className="type-section text-[#F7F3EA]">
                Try a focused tool right now.
              </h2>
            </ScrollReveal>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
              {FREE_TOOLS_LIST.map((tool, idx) => (
                <ScrollReveal key={tool.path} delay={idx * 0.05}>
                  <a
                    href={tool.path}
                    onClick={(e) => handleAnchorNav(e, tool.path)}
                    className="group h-full rounded-[20px] bg-[#F7F3EA]/[0.05] border border-[#F7F3EA]/14 p-6 flex flex-col justify-between hover:border-[#F7F3EA]/45 transition-colors"
                  >
                    <div>
                      <p className="meta-key text-[#9E9990]">{tool.kicker}</p>
                      <h3 className="mt-2 font-serif-display text-2xl text-[#F7F3EA] group-hover:underline underline-offset-4">
                        {tool.title}
                      </h3>
                      <p className="mt-2.5 text-sm text-[#C5C0B5] leading-relaxed">{tool.summary}</p>
                    </div>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-[#F7F3EA]">
                      Open free tool <span aria-hidden="true">→</span>
                    </span>
                  </a>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="band-primary py-14 md:py-20">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
            <div className="atmospheric-panel rounded-[24px] p-6 sm:p-10 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <p className="meta-key text-[#9E9990] mb-2">Ready to try it on real data?</p>
                <h2 className="type-serif-statement text-[#F7F3EA] max-w-[40rem]">
                  Upload your own CSV or Excel file — or open a built-in sample.
                </h2>
              </div>
              <button
                type="button"
                onClick={onAnalyzeFullFile}
                className="min-h-[52px] px-7 rounded-full bg-[#F7F3EA] text-[#111114] text-sm font-medium hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Analyse a full file free →
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  // ===== INDIVIDUAL GUIDE ARTICLE PAGE (/guides/:slug) =====
  const article = getGuideBySlug(slug);
  const sampleMeta =
    SAMPLE_CATALOG.find((s) => s.id === article.ctaSampleId) ?? SAMPLE_CATALOG[0];
  const relatedGuideObjects = article.relatedGuides.map((s) => getGuideBySlug(s));

  const structuredData = useMemo(
    () =>
      JSON.stringify([
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: article.title,
          description: article.summary,
          author: {
            '@type': 'Person',
            name: 'Nilesh Thokale',
          },
          publisher: {
            '@type': 'Organization',
            name: 'AutoAnalyst',
            url: 'https://autooanalyst.vercel.app/',
          },
          mainEntityOfPage: `https://autooanalyst.vercel.app/guides/${article.slug}`,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: article.faqs.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: f.answer,
            },
          })),
        },
      ]),
    [article]
  );

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />

      {/* Editorial Article Header */}
      <article>
        <header className="band-primary pt-24 md:pt-32 xl:pt-40 pb-10 md:pb-14">
          <div className="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-8">
            <HeroBlock delay={0.02} y={10}>
              <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[var(--band-muted)]">
                <a
                  href="/guides"
                  onClick={(e) => handleAnchorNav(e, '/guides')}
                  className="hover:text-[var(--band-fg)] underline underline-offset-4"
                >
                  ← All Guides
                </a>
                <span aria-hidden="true">/</span>
                <span>{article.kicker}</span>
                <span aria-hidden="true">·</span>
                <span>{article.readTime}</span>
                <span aria-hidden="true">·</span>
                <span>{article.updatedLabel}</span>
              </nav>
            </HeroBlock>

            <HeroBlock delay={0.05} y={12}>
              <h1 className="font-serif-display text-3xl sm:text-5xl xl:text-[3.4rem] leading-[1.12] tracking-[-0.02em] text-[var(--band-display)]">
                {article.title}
              </h1>
            </HeroBlock>

            <HeroBlock delay={0.12} y={12}>
              <p className="mt-5 text-base sm:text-xl font-light text-[var(--band-secondary)] leading-relaxed">
                {article.summary}
              </p>
            </HeroBlock>

            {/* Quick Section Jump Links */}
            <div className="mt-7 pt-5 border-t border-[var(--line-hairline)] flex flex-wrap gap-2">
              {article.sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="px-3 py-1.5 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)] transition-colors"
                >
                  {sec.heading}
                </a>
              ))}
            </div>
          </div>
        </header>

        {/* Readable Article Body */}
        <div className="band-primary pb-14 md:pb-20">
          <div className="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
            {/* Lead Intro Paragraphs */}
            <div className="space-y-4 text-base sm:text-[1.0625rem] text-[var(--band-fg)]/90 leading-[1.75]">
              {article.intro.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

            {/* Main Sections */}
            {article.sections.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                aria-labelledby={`heading-${sec.id}`}
                className="scroll-mt-28 pt-8 border-t border-[var(--line-hairline)] space-y-4"
              >
                <h2
                  id={`heading-${sec.id}`}
                  className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)] leading-[1.2]"
                >
                  {sec.heading}
                </h2>

                {sec.paragraphs.map((p, idx) => (
                  <p
                    key={idx}
                    className="text-base sm:text-[1.05rem] text-[var(--band-secondary)] leading-[1.75]"
                  >
                    {p}
                  </p>
                ))}

                {sec.bullets && sec.bullets.length > 0 && (
                  <ul className="space-y-3 pl-5 list-disc marker:text-[var(--band-muted)] text-base text-[var(--band-secondary)] leading-[1.7]">
                    {sec.bullets.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}

                {sec.table && (
                  <div className="mt-5 rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] text-left border-collapse text-sm">
                        {sec.table.caption && (
                          <caption className="sr-only">{sec.table.caption}</caption>
                        )}
                        <thead>
                          <tr className="border-b border-[var(--line-hairline)] bg-[var(--band-bg)]/60">
                            {sec.table.headers.map((h) => (
                              <th
                                key={h}
                                scope="col"
                                className="px-4 py-3 text-xs font-medium uppercase tracking-[0.06em] text-[var(--band-muted)]"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line-hairline)]">
                          {sec.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`px-4 py-3.5 align-top leading-relaxed ${
                                    cIdx === 0
                                      ? 'font-medium text-[var(--band-display)]'
                                      : 'text-[var(--band-secondary)]'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {sec.callout && (
                  <aside className="mt-5 rounded-[16px] aurora-panel-cool border border-[var(--line-hairline)] p-5 sm:p-6">
                    <p className="meta-key text-[#111114]/70 dark:text-[#F7F3EA]/75">
                      {sec.callout.label}
                    </p>
                    <p className="mt-2 text-sm sm:text-base text-[#111114]/85 dark:text-[#F7F3EA]/88 leading-relaxed">
                      {sec.callout.text}
                    </p>
                  </aside>
                )}
              </section>
            ))}

            {/* Working App & Sample CTA Box */}
            <section
              aria-label="Try AutoAnalyst"
              className="atmospheric-panel rounded-[24px] p-6 sm:p-9 space-y-5"
            >
              <p className="meta-key text-[#9E9990]">See It In Action · Browser-Side</p>
              <h2 className="font-serif-display text-2xl sm:text-3xl text-[#F7F3EA] leading-[1.2]">
                Run this workflow automatically on real data — no coding required.
              </h2>
              <p className="text-sm sm:text-base text-[#C5C0B5] leading-relaxed max-w-[40rem]">
                Open a built-in sample dataset right now without signing in, or jump straight to
                uploading your own CSV or Excel file.
              </p>
              <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenSample(sampleMeta)}
                  className="min-h-[48px] px-6 rounded-full bg-[#F7F3EA] text-[#111114] text-sm font-medium hover:opacity-90 transition-opacity inline-flex items-center justify-center cursor-pointer"
                >
                  {article.ctaSampleLabel}
                </button>
                <button
                  type="button"
                  onClick={onAnalyzeFullFile}
                  className="min-h-[48px] px-6 rounded-full border border-[#F7F3EA]/25 text-[#F7F3EA] text-sm font-medium hover:bg-[#F7F3EA]/10 transition-colors inline-flex items-center justify-center cursor-pointer"
                >
                  Analyse a full file free →
                </button>
              </div>
            </section>

            {/* Article FAQs */}
            <section
              aria-labelledby="guide-faq-heading"
              className="pt-8 border-t border-[var(--line-hairline)]"
            >
              <p className="meta-key mb-2">Frequently Asked Questions</p>
              <h2
                id="guide-faq-heading"
                className="font-serif-display text-2xl sm:text-3xl text-[var(--band-display)]"
              >
                Common questions
              </h2>
              <div className="mt-5 border-t border-[var(--line-hairline)]">
                {article.faqs.map((faq, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div key={faq.question} className="border-b border-[var(--line-hairline)]">
                      <h3>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                          className="w-full py-4 text-left flex items-center justify-between gap-4 text-base font-medium text-[var(--band-display)] cursor-pointer"
                        >
                          <span>{faq.question}</span>
                          <span aria-hidden="true" className="shrink-0 text-xl font-light text-[var(--band-muted)]">
                            {isOpen ? '−' : '+'}
                          </span>
                        </button>
                      </h3>
                      {isOpen && (
                        <p className="pb-4 text-sm sm:text-base text-[var(--band-secondary)] leading-relaxed">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Internal Links: Related Mini-Tool + Other Guides */}
            <section
              aria-label="Related tools and guides"
              className="pt-8 border-t border-[var(--line-hairline)] grid grid-cols-1 md:grid-cols-2 gap-5"
            >
              <a
                href={`/tools/${article.relatedTool.toolId}`}
                onClick={(e) => handleAnchorNav(e, `/tools/${article.relatedTool.toolId}`)}
                className="group rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 hover:border-[var(--band-fg)] transition-colors block"
              >
                <p className="meta-key">Companion Free Tool</p>
                <h3 className="mt-2 font-serif-display text-2xl text-[var(--band-display)] group-hover:underline underline-offset-4">
                  {article.relatedTool.label}
                </h3>
                <p className="mt-2 text-sm text-[var(--band-secondary)] leading-relaxed">
                  {article.relatedTool.description}
                </p>
              </a>

              <div className="rounded-[20px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6">
                <p className="meta-key">Keep Reading</p>
                <div className="mt-3 space-y-2.5">
                  {relatedGuideObjects.map((g) => (
                    <a
                      key={g.slug}
                      href={`/guides/${g.slug}`}
                      onClick={(e) => handleAnchorNav(e, `/guides/${g.slug}`)}
                      className="flex items-center justify-between gap-3 py-2 border-b last:border-b-0 border-[var(--line-hairline)] text-sm font-medium text-[var(--band-display)] hover:opacity-75"
                    >
                      <span>{g.shortTitle}</span>
                      <span aria-hidden="true" className="shrink-0">
                        →
                      </span>
                    </a>
                  ))}
                  <a
                    href="/guides"
                    onClick={(e) => handleAnchorNav(e, '/guides')}
                    className="flex items-center justify-between gap-3 pt-1 text-xs text-[var(--band-secondary)] hover:text-[var(--band-fg)]"
                  >
                    <span>All Data Analysis Guides</span>
                    <span aria-hidden="true">→</span>
                  </a>
                </div>
              </div>
            </section>
          </div>
        </div>
      </article>
    </main>
  );
}
