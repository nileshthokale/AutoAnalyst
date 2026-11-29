import { HeroBlock, HeroLines, ScrollReveal } from './MotionPrimitives';

const GITHUB_REPO_URL = 'https://github.com/nileshthokale/AutoAnalyst';

export function PrivacyPage() {
  return (
    <main>
      {/* Hero — Matching Editorial Scale + Rounded 24px Aurora Visual Frame */}
      <section className="band-primary pt-24 md:pt-32 xl:pt-40 pb-14 md:pb-20 xl:pb-28">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="aurora-panel rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24 border border-[var(--line-hairline)]">
            <HeroBlock delay={0.02} y={12}>
              <p className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70 mb-4 sm:mb-6">
                Privacy
              </p>
            </HeroBlock>
            <HeroLines
              lines={['Privacy — your data', 'stays yours']}
              className="type-mega text-[#111114] dark:text-[#F7F3EA]"
              baseDelay={0.08}
              stagger={0.09}
            />
            <HeroBlock delay={0.3} y={16}>
              <p className="mt-6 sm:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[#111114]/80 dark:text-[#F7F3EA]/85 max-w-[48rem]">
                Plain, honest answers about what happens to your files, what this site collects, and
                when to run AutoAnalyst offline on your own computer.
              </p>
            </HeroBlock>
          </div>
        </div>
      </section>

      {/* 1. THE SHORT VERSION — Big Editorial Statement Section */}
      <section
        aria-labelledby="privacy-short-version"
        className="band-contrast py-16 md:py-24 lg:py-32 xl:py-48"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal>
            <p className="meta-key mb-4 sm:mb-6">01 · The Short Version</p>
            <h2
              id="privacy-short-version"
              className="type-serif-statement text-[#F7F3EA] max-w-[60rem]"
            >
              AutoAnalyst does NOT use AI to read your files. Your data is never sent to any AI
              service, never sold, and never stored on our servers. Analysis happens on your device.
            </h2>
            <p className="mt-8 md:mt-10 pt-6 border-t border-[#F7F3EA]/14 text-sm text-[#BEB9AF]">
              No AI models · No file uploads to our servers · Runs inside your browser
            </p>
          </ScrollReveal>
        </div>
      </section>

      {/* 2. HOW YOUR FILE IS HANDLED */}
      <section
        aria-labelledby="privacy-file-handling"
        className="band-primary py-16 md:py-24 lg:py-32 xl:py-48"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
            <ScrollReveal className="lg:col-span-3">
              <p className="meta-key mb-3 sm:mb-4">Section 02</p>
              <div
                aria-hidden="true"
                className="text-5xl md:text-7xl lg:text-[7rem] font-light tracking-[-0.04em] leading-none text-[var(--band-display)] tabular-nums"
              >
                02
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.08} className="lg:col-span-9 max-w-[54rem]">
              <h2 id="privacy-file-handling" className="type-section">
                How your file is handled
              </h2>
              <p className="mt-6 md:mt-8 xl:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[var(--band-display)] leading-[1.26] sm:leading-[1.22]">
                When you upload a file on this website, it is processed right here in your browser,
                on your device.
              </p>
              <p className="mt-5 sm:mt-6 type-body text-[var(--band-secondary)] max-w-[46rem]">
                Your original file is never uploaded to our servers. Your results, charts and
                downloads are generated right on your device. A copy of each completed analysis is
                saved only inside your browser’s local History on this device so you can reopen it
                later — and you can delete it anytime.
              </p>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 3. NO AI WITH YOUR DATA */}
      <section
        aria-labelledby="privacy-no-ai"
        className="band-contrast py-16 md:py-24 lg:py-32 xl:py-48"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
            <ScrollReveal className="lg:col-span-3">
              <p className="meta-key mb-3 sm:mb-4">Section 03</p>
              <div
                aria-hidden="true"
                className="text-5xl md:text-7xl lg:text-[7rem] font-light tracking-[-0.04em] leading-none text-[#F7F3EA]/90 tabular-nums"
              >
                03
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.08} className="lg:col-span-9 max-w-[54rem]">
              <h2 id="privacy-no-ai" className="type-section text-[#F7F3EA]">
                No AI with your data
              </h2>
              <p className="mt-6 md:mt-8 xl:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[#D8D3C8] leading-[1.26] sm:leading-[1.22]">
                The analysis is done by fixed, coded rules (counting, grouping, comparing) — not by
                an AI model.
              </p>
              <p className="mt-5 sm:mt-6 type-body text-[#BEB9AF] max-w-[46rem]">
                No part of your file is sent to ChatGPT, Gemini, or any other AI or third-party
                service. Nothing about your data can ‘leak’ to train or feed an AI.
              </p>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 4. FOR BANK & HIGHLY SENSITIVE DATA — Visually Highlighted Aurora Section */}
      <section
        aria-labelledby="privacy-sensitive-data"
        className="band-primary py-16 md:py-24 lg:py-28 xl:py-36"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="aurora-panel-cool rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24 border border-[var(--line-hairline)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
              <ScrollReveal className="lg:col-span-3">
                <p className="meta-key text-[#111114]/65 dark:text-[#F7F3EA]/70 mb-3 sm:mb-4">
                  Important · Section 04
                </p>
                <div
                  aria-hidden="true"
                  className="text-5xl md:text-7xl lg:text-[7rem] font-light tracking-[-0.04em] leading-none text-[#111114] dark:text-[#F7F3EA] tabular-nums"
                >
                  04
                </div>
              </ScrollReveal>

              <ScrollReveal delay={0.08} className="lg:col-span-9 max-w-[54rem]">
                <h2
                  id="privacy-sensitive-data"
                  className="type-section text-[#111114] dark:text-[#F7F3EA]"
                >
                  For bank &amp; highly sensitive data — use the local version
                </h2>
                <p className="mt-6 md:mt-8 xl:mt-10 font-serif-display text-xl md:text-3xl xl:text-4xl text-[#111114]/85 dark:text-[#F7F3EA]/90 leading-[1.26] sm:leading-[1.22]">
                  If your file is highly sensitive — bank statements, salary data, customer records,
                  hospital data — do not use any online tool, including this one.
                </p>
                <p className="mt-5 sm:mt-6 type-body text-[#111114]/80 dark:text-[#F7F3EA]/80 max-w-[46rem]">
                  Use the LOCAL version of AutoAnalyst instead: download it free from GitHub and run
                  it on your own computer. It works fully offline, needs no sign-in, and your files
                  never leave your machine at all.
                </p>

                <div className="mt-8 sm:mt-10">
                  <a
                    href={GITHUB_REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto min-h-[56px] h-14 px-6 sm:px-8 rounded-full nav-pill-solid text-sm font-medium tracking-[0.02em] whitespace-nowrap inline-flex items-center justify-center sm:justify-between gap-3 group"
                  >
                    <span>Get the local version on GitHub</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                    >
                      ↗
                    </span>
                  </a>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </div>
      </section>

      {/* 5, 6 & 7. YOUR ANALYSIS HISTORY, SIGN-IN & DOWNLOADS */}
      <section
        aria-labelledby="privacy-collection-downloads"
        className="band-contrast py-16 md:py-24 lg:py-32 xl:py-40"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal>
            <p className="meta-key mb-4 sm:mb-6">05–07 · History, Sign-In &amp; Downloads</p>
            <h2 id="privacy-collection-downloads" className="type-section text-[#F7F3EA] max-w-[52rem]">
              What stays on your device, and what the live site needs.
            </h2>
          </ScrollReveal>

          <div className="mt-10 md:mt-14 xl:mt-20 border-t border-[#F7F3EA]/14">
            <ScrollReveal className="py-8 md:py-12 xl:py-14 border-b border-[#F7F3EA]/14 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-10 items-baseline">
              <div className="lg:col-span-4">
                <p className="meta-key text-[#9E9990] mb-2">05 · Device Storage</p>
                <h3 className="font-serif-display text-2xl md:text-3xl text-[#F7F3EA]">
                  Your analysis history
                </h3>
              </div>
              <div className="lg:col-span-8">
                <p className="type-body text-[#D8D3C8] max-w-[44rem]">
                  Your history is stored only on this device, in this browser, under your account.
                  Other accounts on this device cannot see it. Each account gets its own separate
                  browser database (IndexedDB), keeping up to 15 recent analyses, and it is never
                  uploaded to us or to anyone else. You can delete any single entry or erase all of
                  your history anytime from the History page. Clearing your browser data — or
                  opening AutoAnalyst on a different device or browser — means that history is not
                  there.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal
              delay={0.05}
              className="py-8 md:py-12 xl:py-14 border-b border-[#F7F3EA]/14 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-10 items-baseline"
            >
              <div className="lg:col-span-4">
                <p className="meta-key text-[#9E9990] mb-2">06 · Live Site Sign-In</p>
                <h3 className="font-serif-display text-2xl md:text-3xl text-[#F7F3EA]">
                  Sign-in details on the live site
                </h3>
              </div>
              <div className="lg:col-span-8 space-y-4">
                <p className="type-body text-[#D8D3C8] max-w-[44rem]">
                  When you sign in with Google, Google shares your name, email address and profile
                  photo with AutoAnalyst in your browser so the app can display your account and
                  remember your role. We never receive your Google password.
                </p>
                <p className="type-body text-[#D8D3C8] max-w-[44rem]">
                  When you sign in, your name, email and chosen role are also stored in our secure
                  database (Neon) so we know who our users are. Your files, your results and your
                  history are never sent to this database — they stay on your device.
                </p>
                <p className="type-body text-[#D8D3C8] max-w-[44rem]">
                  If you create an account with a password, the password is stored scrambled
                  (hashed) — it can never be read back, by anyone, including the site owner. There
                  is no password reset. If you forget your password, the account and the data stored
                  under it in your browser cannot be recovered.
                </p>
                <p className="type-body text-[#D8D3C8] max-w-[44rem]">
                  Signing out clears your sign-in session right away, while your saved analysis
                  history remains in your account’s separate browser database on this device until
                  you delete it. In every case, we never see, receive, or store the files you
                  analyse or the results you generate.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal
              delay={0.1}
              className="py-8 md:py-12 xl:py-14 border-b border-[#F7F3EA]/14 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-10 items-baseline"
            >
              <div className="lg:col-span-4">
                <p className="meta-key text-[#9E9990] mb-2">07 · Exported Files</p>
                <h3 className="font-serif-display text-2xl md:text-3xl text-[#F7F3EA]">
                  Downloads
                </h3>
              </div>
              <div className="lg:col-span-8">
                <p className="type-body text-[#D8D3C8] max-w-[44rem]">
                  The cleaned files, reports and ZIP you download are created on your device; we
                  keep no copy.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 8. CHANGES & CONTACT — Atmospheric Dark Cream Serif Panel */}
      <section
        aria-labelledby="privacy-changes-contact"
        className="band-primary pt-10 md:pt-14 xl:pt-16 pb-16 md:pb-24 xl:pb-36"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <ScrollReveal className="atmospheric-panel rounded-[24px] p-6 md:p-12 lg:p-16 xl:p-24">
            <div className="max-w-[52rem]">
              <p className="meta-key text-[#9E9990] mb-4 sm:mb-6">
                08 · Changes &amp; Contact · Last updated November 2026
              </p>
              <h2 id="privacy-changes-contact" className="type-serif-statement text-[#F7F3EA]">
                Changes &amp; contact
              </h2>
              <p className="mt-5 sm:mt-6 text-base sm:text-xl font-light text-[#C5C0B5] max-w-[44rem] leading-relaxed">
                If this policy ever changes, the updated version will be posted on this page with
                the date.
              </p>
              <p className="mt-5 sm:mt-6 text-base text-[#F7F3EA]">
                Questions about privacy? Reach us through the{' '}
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-slide text-[#F7F3EA] underline underline-offset-4"
                >
                  GitHub repository
                </a>
                .
              </p>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
}
