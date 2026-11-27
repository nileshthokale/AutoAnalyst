import { MarqueeStrip } from './MarqueeStrip';
import { HeroBlock, HeroLines, ScrollReveal } from './MotionPrimitives';

interface HowItWorksPageProps {
  onTrySampleData: () => void;
}

const WORKFLOW_STEPS = [
  {
    number: '01',
    kicker: 'Step 01',
    title: 'Data Collection',
    body: 'You drop one file: CSV, Excel, JSON or XML, from any system.',
    surface: 'light' as const,
  },
  {
    number: '02',
    kicker: 'Step 02',
    title: 'Data Cleaning',
    body: 'AutoAnalyst removes duplicates and summary rows, fixes dates and text money like ₹1,499/-, fills or flags blanks, and logs every change.',
    surface: 'dark' as const,
  },
  {
    number: '03',
    kicker: 'Step 03',
    title: 'Analysis',
    body: 'Every column is classified (numbers, categories, ranks, dates), totals, comparisons, patterns and unusual values are found automatically.',
    surface: 'aurora' as const,
  },
  {
    number: '04',
    kicker: 'Step 04',
    title: 'Visualisation & Reporting',
    body: 'You get a dashboard: health score, key insights, charts, and answers — plus downloads and a Power BI-ready file.',
    surface: 'light' as const,
  },
  {
    number: '05',
    kicker: 'Step 05',
    title: 'Recommendation',
    body: 'The thinking stays yours: the report shows what happened and why it likely happened; you decide what to do.',
    surface: 'dark' as const,
  },
];

const ANALYTICS_LEVELS = [
  {
    number: '01',
    name: 'Descriptive',
    question: 'What happened?',
    ownership: 'AutoAnalyst does this today',
    handledByApp: true,
  },
  {
    number: '02',
    name: 'Diagnostic',
    question: 'Why did it happen?',
    ownership: 'AutoAnalyst does this today',
    handledByApp: true,
  },
  {
    number: '03',
    name: 'Predictive',
    question: 'What will happen next?',
    ownership: 'Your expertise — the report gives you the clean numbers to build on',
    handledByApp: false,
  },
  {
    number: '04',
    name: 'Prescriptive',
    question: 'What should we do?',
    ownership: 'Your expertise — the report gives you the clean numbers to build on',
    handledByApp: false,
  },
];

const DEPARTMENTS = [
  'Business Intelligence',
  'Marketing',
  'Finance',
  'Sales',
  'HR',
  'Operations',
  'Customer Experience',
  'IT',
];

const INDUSTRIES = [
  'E-commerce & Retail',
  'Banking & Finance',
  'Food Delivery',
  'Healthcare & Pharma',
  'Manufacturing',
  'Telecom',
  'Logistics',
  'Media',
  'SaaS',
  'Energy',
  'Real Estate',
  'Education',
];

export function HowItWorksPage({ onTrySampleData }: HowItWorksPageProps) {
  return (
    <main>
      {/* 1. HERO — Generous Editorial Scale + Rounded 24px Aurora Visual Frame */}
      <section className="band-primary pt-24 md:pt-32 xl:pt-40 pb-14 md:pb-20 xl:pb-28">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="aurora-panel rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24 border border-[var(--line-hairline)]">
            <HeroBlock delay={0.02} y={12}>
              <p className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70 mb-4 sm:mb-6">
                How It Works
              </p>
            </HeroBlock>
            <HeroLines
              lines={['How AutoAnalyst', 'works']}
              className="type-mega text-[#111114] dark:text-[#F7F3EA]"
              baseDelay={0.08}
              stagger={0.09}
            />
            <HeroBlock delay={0.3} y={16}>
              <p className="mt-6 sm:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[#111114]/80 dark:text-[#F7F3EA]/85 max-w-[46rem]">
                Drop a file. AutoAnalyst cleans it, analyses it, and answers your manager’s questions
                — in about a minute.
              </p>
            </HeroBlock>
          </div>
        </div>
      </section>

      {/* Autonomous Marquee Strip reused on How It Works */}
      <MarqueeStrip />

      {/* 2. THE 5 STEPS — One Idea Per Viewport (10–12rem desktop padding, 6–8rem tablet, ~4rem mobile) */}
      {WORKFLOW_STEPS.map((step) => {
        if (step.surface === 'dark') {
          return (
            <section
              key={step.number}
              aria-labelledby={`how-step-${step.number}`}
              className="band-contrast py-16 md:py-24 lg:py-32 xl:py-48"
            >
              <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
                  <ScrollReveal className="lg:col-span-3">
                    <p className="meta-key mb-3 sm:mb-4">{step.kicker}</p>
                    <div
                      aria-hidden="true"
                      className="text-5xl md:text-7xl lg:text-[7rem] font-light tracking-[-0.04em] leading-none text-[#F7F3EA]/90 tabular-nums"
                    >
                      {step.number}
                    </div>
                  </ScrollReveal>

                  <ScrollReveal delay={0.08} className="lg:col-span-9 max-w-[54rem]">
                    <h2 id={`how-step-${step.number}`} className="type-mega text-[#F7F3EA]">
                      {step.title}
                    </h2>
                    <p className="mt-6 md:mt-8 xl:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[#D8D3C8] leading-[1.26] sm:leading-[1.22]">
                      {step.body}
                    </p>
                  </ScrollReveal>
                </div>
              </div>
            </section>
          );
        }

        if (step.surface === 'aurora') {
          return (
            <section
              key={step.number}
              aria-labelledby={`how-step-${step.number}`}
              className="band-primary py-16 md:py-24 lg:py-28 xl:py-36"
            >
              <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
                <div className="aurora-panel-cool rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24 border border-[var(--line-hairline)]">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
                    <ScrollReveal className="lg:col-span-3">
                      <p className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70 mb-3 sm:mb-4">
                        {step.kicker}
                      </p>
                      <div
                        aria-hidden="true"
                        className="text-5xl md:text-7xl lg:text-[7rem] font-light tracking-[-0.04em] leading-none text-[#111114] dark:text-[#F7F3EA] tabular-nums"
                      >
                        {step.number}
                      </div>
                    </ScrollReveal>

                    <ScrollReveal delay={0.08} className="lg:col-span-9 max-w-[54rem]">
                      <h2
                        id={`how-step-${step.number}`}
                        className="type-mega text-[#111114] dark:text-[#F7F3EA]"
                      >
                        {step.title}
                      </h2>
                      <p className="mt-6 md:mt-8 xl:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[#111114]/80 dark:text-[#F7F3EA]/85 leading-[1.26] sm:leading-[1.22]">
                        {step.body}
                      </p>
                    </ScrollReveal>
                  </div>
                </div>
              </div>
            </section>
          );
        }

        return (
          <section
            key={step.number}
            aria-labelledby={`how-step-${step.number}`}
            className="band-primary py-16 md:py-24 lg:py-32 xl:py-48"
          >
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
                <ScrollReveal className="lg:col-span-3">
                  <p className="meta-key mb-3 sm:mb-4">{step.kicker}</p>
                  <div
                    aria-hidden="true"
                    className="text-5xl md:text-7xl lg:text-[7rem] font-light tracking-[-0.04em] leading-none text-[var(--band-display)] tabular-nums"
                  >
                    {step.number}
                  </div>
                </ScrollReveal>

                <ScrollReveal delay={0.08} className="lg:col-span-9 max-w-[54rem]">
                  <h2 id={`how-step-${step.number}`} className="type-mega">
                    {step.title}
                  </h2>
                  <p className="mt-6 md:mt-8 xl:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[var(--band-secondary)] leading-[1.26] sm:leading-[1.22]">
                    {step.body}
                  </p>
                </ScrollReveal>
              </div>
            </div>
          </section>
        );
      })}

      {/* 3. THE 4 LEVELS OF ANALYTICS — High-Contrast Didone Serif Statements in Cream over Dark Atmospheric Panel */}
      <section aria-labelledby="heading-levels" className="band-primary py-16 md:py-24 lg:py-28 xl:py-36">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="atmospheric-panel rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24">
            <ScrollReveal>
              <p className="meta-key text-[#9E9990] mb-4 sm:mb-6">The 4 Levels of Analytics</p>
              <h2 id="heading-levels" className="type-section text-[#F7F3EA] max-w-[52rem]">
                What AutoAnalyst handles, and what stays yours.
              </h2>
            </ScrollReveal>

            <div className="mt-10 md:mt-14 xl:mt-20 border-t border-[#F7F3EA]/14">
              {ANALYTICS_LEVELS.map((level, idx) => (
                <ScrollReveal
                  key={level.number}
                  delay={idx * 0.06}
                  className="py-7 sm:py-14 border-b border-[#F7F3EA]/14 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-baseline"
                >
                  <div className="lg:col-span-3">
                    <p className="meta-key text-[#9E9990] tabular-nums">
                      {level.number} · {level.name}
                    </p>
                  </div>

                  <div className="lg:col-span-5">
                    <h3 className="font-serif-display italic text-3xl sm:text-5xl lg:text-6xl text-[#F7F3EA]">
                      {level.question}
                    </h3>
                  </div>

                  <div className="lg:col-span-4 lg:text-right">
                    {level.handledByApp ? (
                      <span className="inline-block rounded-full bg-[#F7F3EA] text-[#111114] px-5 py-2 text-xs font-medium tracking-[0.03em]">
                        {level.ownership}
                      </span>
                    ) : (
                      <p className="text-base text-[#C5C0B5] leading-relaxed">{level.ownership}</p>
                    )}
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. WHO IT IS FOR — Generous Whitespace & Clean Rounded Cards */}
      <section aria-labelledby="heading-who" className="band-primary py-16 md:py-24 lg:py-32 xl:py-40">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal>
            <p className="meta-key mb-4 sm:mb-6">Who It Is For</p>
            <h2 id="heading-who" className="type-mega max-w-[56rem]">
              Built for every team.
            </h2>
            <p className="mt-5 sm:mt-6 font-serif-display text-xl sm:text-3xl text-[var(--band-secondary)] max-w-[40rem]">
              Any department or industry that works with tables of data.
            </p>
          </ScrollReveal>

          <div className="mt-10 md:mt-14 xl:mt-20 grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12">
            {/* Departments */}
            <ScrollReveal className="lg:col-span-5">
              <p className="meta-key mb-4 sm:mb-6">Departments · {DEPARTMENTS.length}</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DEPARTMENTS.map((dept, idx) => (
                  <ScrollReveal
                    key={dept}
                    as="li"
                    delay={idx * 0.03}
                    y={16}
                    className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] px-5 py-4 flex items-center text-base text-[var(--band-fg)]"
                  >
                    {dept}
                  </ScrollReveal>
                ))}
              </ul>
            </ScrollReveal>

            {/* Industries */}
            <ScrollReveal delay={0.08} className="lg:col-span-7">
              <p className="meta-key mb-4 sm:mb-6">Industries · {INDUSTRIES.length}</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {INDUSTRIES.map((industry, idx) => (
                  <ScrollReveal
                    key={industry}
                    as="li"
                    delay={idx * 0.025}
                    y={16}
                    className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] px-5 py-4 flex items-center text-base text-[var(--band-fg)]"
                  >
                    {industry}
                  </ScrollReveal>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 5. POWER BI STRIP — Rounded 24px Iridescent Aurora Visual Moment */}
      <section aria-labelledby="heading-powerbi" className="band-primary py-10 md:py-16 xl:py-20">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="aurora-panel rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24 border border-[var(--line-hairline)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
              <div className="lg:col-span-5">
                <p className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70 mb-3 sm:mb-4">
                  Power BI Ready
                </p>
                <h2
                  id="heading-powerbi"
                  className="type-section text-[#111114] dark:text-[#F7F3EA]"
                >
                  Prefer Power BI?
                </h2>
              </div>
              <div className="lg:col-span-7 max-w-[44rem]">
                <p className="font-serif-display text-xl md:text-3xl xl:text-4xl text-[#111114]/85 dark:text-[#F7F3EA]/90 leading-[1.24] sm:leading-[1.2]">
                  Every dashboard has an Open in Power BI button — it downloads your cleaned data as
                  Excel and opens Power BI, ready to load.
                </p>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 6. PRIVACY STRIP & BOTTOM CTA — Dark Atmospheric Cream Serif Statement */}
      <section aria-labelledby="heading-privacy" className="band-primary pt-10 md:pt-14 xl:pt-16 pb-16 md:pb-24 xl:pb-36">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="atmospheric-panel rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24">
            <div className="max-w-[52rem]">
              <p className="meta-key text-[#9E9990] mb-4 sm:mb-6">Privacy First</p>
              <h2 id="heading-privacy" className="type-serif-statement text-[#F7F3EA]">
                Your files stay on this device.
              </h2>
              <p className="mt-5 sm:mt-6 text-base sm:text-xl font-light text-[#C5C0B5] max-w-[42rem] leading-relaxed">
                Your files are processed on this device and are not stored. Nothing you upload is sent
                anywhere.
              </p>

              <div className="mt-8 sm:mt-12">
                <button
                  type="button"
                  onClick={onTrySampleData}
                  className="w-full sm:w-auto h-14 px-6 sm:px-8 rounded-full bg-[#F7F3EA] text-[#111114] hover:opacity-85 transition-opacity text-sm font-medium tracking-[0.02em] whitespace-nowrap cursor-pointer group inline-flex items-center justify-center gap-2.5"
                >
                  <span>Try it with sample data</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                  >
                    →
                  </span>
                </button>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
}
