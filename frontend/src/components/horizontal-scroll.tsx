import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface ScrollEdges {
  overflow: boolean;
  left: boolean;
  right: boolean;
}

interface Props {
  label: string;
  id?: string;
  className?: string;
  contentClassName?: string;
  alignControls?: 'center' | 'top';
  children: ReactNode;
}

/** Keeps edge controls outside of the scrolling content, leaving the last item unobscured. */
export function HorizontalScroll({
  label,
  id,
  className = '',
  contentClassName = '',
  alignControls = 'top',
  children,
}: Props) {
  const generatedId = useId();
  const viewportId = id ?? generatedId;
  const root = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<ScrollEdges>({
    overflow: false,
    left: false,
    right: false,
  });

  useLayoutEffect(() => {
    const wrapper = root.current!;
    const scroller = viewport.current!;
    const items = content.current!;
    let mounted = true;
    const measure = () => {
      if (!mounted) return;
      const overflow = items.scrollWidth - wrapper.clientWidth > 1;
      const remaining =
        scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft;
      const next = {
        overflow,
        left: overflow && scroller.scrollLeft > 1,
        right: overflow && remaining > 1,
      };
      setEdges((old) =>
        old.overflow === next.overflow &&
        old.left === next.left &&
        old.right === next.right
          ? old
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    observer.observe(scroller);
    observer.observe(items);
    const changes = new MutationObserver(measure);
    changes.observe(items, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    scroller.addEventListener('scroll', measure, { passive: true });
    measure();
    void document.fonts.ready.then(measure);
    return () => {
      mounted = false;
      observer.disconnect();
      changes.disconnect();
      scroller.removeEventListener('scroll', measure);
    };
  }, []);

  function step(direction: 'left' | 'right') {
    const scroller = viewport.current!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    scroller.scrollBy({
      left: (direction === 'left' ? -1 : 1) * scroller.clientWidth * 0.8,
      behavior: motion.matches ? 'auto' : 'smooth',
    });
  }

  function control(direction: 'left' | 'right') {
    return (
      <button
        type="button"
        className="horizontal-scroll-arrow"
        aria-label={`Scroll ${label} ${direction}`}
        aria-controls={viewportId}
        hidden={!edges[direction]}
        onClick={(event) => {
          if (event.detail === 0)
            viewport.current?.focus({ preventScroll: true });
          step(direction);
        }}
      >
        <span
          className="material-symbols-outlined text-[20px]"
          aria-hidden="true"
        >
          {direction === 'left' ? 'chevron_left' : 'chevron_right'}
        </span>
      </button>
    );
  }

  return (
    <div
      ref={root}
      className={`horizontal-scroll ${className}`}
      data-overflow={edges.overflow}
      data-scroll-align={alignControls}
    >
      {control('left')}
      <div className="horizontal-scroll-window">
        <div
          ref={viewport}
          id={viewportId}
          tabIndex={edges.overflow ? 0 : undefined}
          role="region"
          aria-label={label}
          className="horizontal-scroll-viewport"
        >
          <div ref={content} className={contentClassName}>
            {children}
          </div>
        </div>
        {edges.left && (
          <span
            aria-hidden="true"
            className="horizontal-scroll-fade horizontal-scroll-fade-left"
          />
        )}
        {edges.right && (
          <span
            aria-hidden="true"
            className="horizontal-scroll-fade horizontal-scroll-fade-right"
          />
        )}
      </div>
      {control('right')}
    </div>
  );
}
