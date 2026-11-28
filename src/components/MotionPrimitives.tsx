import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/**
 * Shared Swiss editorial ease-out curve (calm deceleration, never linear, never bouncy).
 */
export const EDITORIAL_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Scroll-reveal viewport config kept for lazy dashboard components using motion/react.
 */
export const VIEWPORT_ONCE = { once: true, amount: 0.1 } as const;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface HeroLinesProps {
  lines: ReactNode[];
  as?: 'h1' | 'h2';
  id?: string;
  className?: string;
  baseDelay?: number;
  stagger?: number;
}

/**
 * Line-by-line masked display heading entrance on page load using pure CSS animation.
 */
export function HeroLines({
  lines,
  as = 'h1',
  id,
  className = '',
  baseDelay = 0.05,
  stagger = 0.09,
}: HeroLinesProps) {
  const Tag = as;

  return (
    <Tag id={id} className={className}>
      {lines.map((line, idx) => (
        <span key={idx} className="block overflow-hidden pb-[0.06em] -mb-[0.06em]">
          <span
            className="block animate-hero-line"
            style={{ animationDelay: `${(baseDelay + idx * stagger).toFixed(3)}s` }}
          >
            {line}
          </span>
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
  const style = {
    animationDelay: `${delay.toFixed(3)}s`,
    '--reveal-y': `${y}px`,
  } as CSSProperties;

  return (
    <div className={`animate-editorial-fade ${className}`} style={style}>
      {children}
    </div>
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
 * Implemented with IntersectionObserver + compositor-only CSS transitions (zero motion/react cost).
 */
export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 24,
  as = 'div',
}: ScrollRevealProps) {
  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return prefersReducedMotion() || typeof IntersectionObserver === 'undefined';
  });
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (revealed) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -30px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [revealed]);

  const style: CSSProperties = {
    opacity: revealed ? 1 : 0,
    transform: revealed ? 'translate3d(0, 0, 0)' : `translate3d(0, ${y}px, 0)`,
    transitionProperty: 'opacity, transform',
    transitionDuration: '620ms',
    transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
    transitionDelay: delay ? `${Math.round(delay * 1000)}ms` : '0ms',
  };

  if (as === 'article') {
    return (
      <article
        ref={(el) => {
          ref.current = el;
        }}
        className={className}
        style={style}
      >
        {children}
      </article>
    );
  }

  if (as === 'li') {
    return (
      <li
        ref={(el) => {
          ref.current = el;
        }}
        className={className}
        style={style}
      >
        {children}
      </li>
    );
  }

  return (
    <div
      ref={(el) => {
        ref.current = el;
      }}
      className={className}
      style={style}
    >
      {children}
    </div>
  );
}

interface AccordionPanelProps {
  isOpen: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Smooth opacity + subtle drop accordion container without heavy runtime animation code.
 */
export function AccordionPanel({ isOpen, children, className = '' }: AccordionPanelProps) {
  if (!isOpen) return null;
  return <div className={`overflow-hidden animate-accordion-open ${className}`}>{children}</div>;
}

interface PlusToggleIconProps {
  isOpen: boolean;
  className?: string;
}

/**
 * Minimal geometric monochrome '+' icon that smoothly rotates 45° into '×' when expanded.
 */
export function PlusToggleIcon({ isOpen, className = '' }: PlusToggleIconProps) {
  return (
    <svg
      viewBox="0 0 12 12"
      width="12"
      height="12"
      aria-hidden="true"
      className={`w-3 h-3 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isOpen ? 'rotate-45' : 'rotate-0'
      } ${className}`}
    >
      <line x1="6" y1="1" x2="6" y2="11" stroke="currentColor" strokeWidth="1.4" />
      <line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
