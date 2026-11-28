import { HeroBlock, HeroLines } from './MotionPrimitives';

interface NotFoundPageProps {
  onGoHome: () => void;
  onTrySample: () => void;
  onOpenTools: () => void;
  onOpenGuides: () => void;
}

export function NotFoundPage({
  onGoHome,
  onTrySample,
  onOpenTools,
  onOpenGuides,
}: NotFoundPageProps) {
  const actions = [
    {
      num: '01',
      title: 'Go to the analyser',
      detail: 'Upload a CSV, Excel, JSON, or XML file for automatic cleaning and insights.',
      onClick: onGoHome,
    },
    {
      num: '02',
      title: 'Try a sample dataset',
      detail: 'Open e-commerce, food delivery, or banking dashboards in a single click.',
      onClick: onTrySample,
    },
    {
      num: '03',
      title: 'Free tools',
      detail: 'Use the Histogram Maker, Box Plot Maker, and Descriptive Statistics Calculator.',
      onClick: onOpenTools,
    },
    {
      num: '04',
      title: 'Read the guides',
      detail: 'Plain-language guides on analysing CSVs, cleaning Excel data, and EDA.',
      onClick: onOpenGuides,
    },
  ];

  return (
    <main>
      <section
        aria-labelledby="not-found-heading"
        className="band-primary pt-24 md:pt-28 xl:pt-32 pb-16 md:pb-24 xl:pb-28"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="rounded-[24px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-6 sm:p-8 md:p-10 xl:p-14">
            <HeroBlock delay={0.02} y={8}>
              <p className="meta-key mb-3 sm:mb-4">Error 404 · Page Not Found</p>
            </HeroBlock>

            <HeroBlock delay={0.03} y={10}>
              <p
                aria-hidden="true"
                className="text-[clamp(4.75rem,12vw,8.75rem)] font-light tracking-[-0.06em] leading-[0.86] text-[var(--band-display)] tabular-nums select-none"
              >
                404
              </p>
            </HeroBlock>

            <HeroLines
              lines={["This page doesn't exist."]}
              as="h1"
              id="not-found-heading"
              className="mt-4 sm:mt-6 font-serif-display text-3xl sm:text-5xl xl:text-5xl text-[var(--band-display)] leading-[1.1] tracking-[-0.02em]"
              baseDelay={0.05}
            />

            <HeroBlock delay={0.07} y={8}>
              <p className="mt-3 sm:mt-4 type-body text-[var(--band-secondary)] max-w-[44rem]">
                The link may be broken, or the page may have moved. Your data and history are safe
                — they live in this browser, not in URLs.
              </p>
            </HeroBlock>

            <div className="mt-7 md:mt-9 pt-7 md:pt-8 border-t border-[var(--line-hairline)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              {actions.map((item) => (
                <button
                  key={item.num}
                  type="button"
                  onClick={item.onClick}
                  className="card-invert rounded-[18px] p-5 text-left w-full flex flex-col justify-between min-h-[152px] cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <span className="meta-key card-invert-meta tabular-nums">{item.num}</span>
                      <span
                        aria-hidden="true"
                        className="text-lg text-[var(--band-fg)] card-invert-arrow"
                      >
                        →
                      </span>
                    </div>
                    <h2 className="font-serif-display text-xl text-[var(--band-display)] card-invert-title leading-snug">
                      {item.title}
                    </h2>
                  </div>
                  <p className="mt-2.5 text-sm text-[var(--band-secondary)] card-invert-body leading-relaxed">
                    {item.detail}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
