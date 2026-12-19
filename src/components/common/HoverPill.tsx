import React, { useCallback, useRef } from 'react';

/**
 * Apple-style hover highlight: one soft pill that slides between menu items.
 * Put `data-hover-item` on each item, spread `containerProps` on the (scrolling)
 * container and render `pill` as its first child. Motion uses transform/opacity
 * only (see .hover-pill in index.css) and is disabled by prefers-reduced-motion.
 */
export function useHoverPill<T extends HTMLElement = HTMLElement>() {
  const containerRef = useRef<T | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);

  const show = useCallback((target: Element | null) => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;
    const item = target?.closest<HTMLElement>('[data-hover-item]') ?? null;
    if (!item || !container.contains(item) || item.getAttribute('aria-current') === 'page') {
      pill.style.opacity = '0';
      return;
    }
    const c = container.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    const y = r.top - c.top + container.scrollTop;
    const x = r.left - c.left + container.scrollLeft;
    pill.style.width = `${r.width}px`;
    pill.style.height = `${r.height}px`;
    pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    pill.style.opacity = '1';
  }, []);

  const hide = useCallback(() => {
    if (pillRef.current) pillRef.current.style.opacity = '0';
  }, []);

  const containerProps = {
    ref: containerRef as React.RefObject<T>,
    onMouseOver: (e: React.MouseEvent) => show(e.target as Element),
    onMouseLeave: hide,
    onFocusCapture: (e: React.FocusEvent) => {
      if ((e.target as Element).matches(':focus-visible')) show(e.target as Element);
    },
    onBlurCapture: hide,
  };

  const pill = <div ref={pillRef} aria-hidden="true" className="hover-pill" />;

  return { containerProps, pill };
}
