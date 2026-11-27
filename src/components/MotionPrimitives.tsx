import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

/**
 * Shared Swiss editorial ease-out curve (calm deceleration, never linear, never bouncy).
 */
export const EDITORIAL_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Scroll-reveal viewport config: reveals once as an element enters the viewport and never re-animates.
 */
export const VIEWPORT_ONCE = { once: true, amount: 0.1 } as const;

interface HeroLinesProps {
  lines: ReactNode[];
  as?: 'h1' | 'h2';
  id?: string;
  className?: string;
  baseDelay?: number;
  stagger?: number;
}

/**
 * Line-by-line masked display heading entrance on page load.
 * Keeps total hero sequence calm and under ~1.1s; renders immediately when reduced-motion is active.
 */
export function HeroLines({
  lines,
  as = 'h1',
  id,
  className = '',
  baseDelay = 0.05,
  stagger = 0.09,
}: HeroLinesProps) {
  const prefersReduced = useReducedMotion();
  const Tag = as;

  return (
    <Tag id={id} className={className}>
      {lines.map((line, idx) => (
        <span key={idx} className="block overflow-hidden pb-[0.06em] -mb-[0.06em]">
          <motion.span
            className="block"
            initial={prefersReduced ? false : { y: '100%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : {
                    duration: 0.62,
                    delay: baseDelay + idx * stagger,
                    ease: EDITORIAL_EASE,
                  }
            }
          >
            {line}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

interface HeroBlockProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Immediate mount entrance for hero supporting copy, kickers, and CTAs sequenced after HeroLines.
 */
export function HeroBlock({ children, className = '', delay = 0.24, y = 18 }: HeroBlockProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={prefersReduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: 0.56, delay, ease: EDITORIAL_EASE }
      }
    >
      {children}
    </motion.div>
  );
}

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  as?: 'div' | 'article' | 'li';
}

/**
 * Soft rise (~24px -> 0) + fade as elements enter the viewport while scrolling.
 * Compositor-only (transform + opacity). Animates once and stays revealed.
 */
export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 24,
  as = 'div',
}: ScrollRevealProps) {
  const prefersReduced = useReducedMotion();
  const Component =
    as === 'article' ? motion.article : as === 'li' ? motion.li : motion.div;

  if (prefersReduced) {
    return <Component className={className}>{children}</Component>;
  }

  return (
    <Component
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.62, delay, ease: EDITORIAL_EASE }}
    >
      {children}
    </Component>
  );
}

interface AccordionPanelProps {
  isOpen: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Smooth height + opacity accordion container for expanders across the dashboard.
 */
export function AccordionPanel({ isOpen, children, className = '' }: AccordionPanelProps) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: 0.36, ease: EDITORIAL_EASE }
          }
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface PlusToggleIconProps {
  isOpen: boolean;
  className?: string;
}

/**
 * Minimal geometric monochrome '+' icon that smoothly rotates 45° into '×' when expanded.
 */
export function PlusToggleIcon({ isOpen, className = '' }: PlusToggleIconProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`w-3 h-3 shrink-0 ${className}`}
      animate={{ rotate: isOpen ? 45 : 0 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: 0.32, ease: EDITORIAL_EASE }
      }
    >
      <line x1="6" y1="1" x2="6" y2="11" stroke="currentColor" strokeWidth="1.4" />
      <line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" strokeWidth="1.4" />
    </motion.svg>
  );
}
