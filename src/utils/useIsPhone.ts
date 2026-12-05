import { useEffect, useState } from 'react';

export const PHONE_MEDIA_QUERY = '(max-width: 767.98px)';

/**
 * Returns true when the current viewport matches Tailwind's `< md` (< 768px) phone breakpoint.
 * Safe in SSR and jsdom environments where `window.matchMedia` may be unavailable.
 */
export function isPhoneViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(PHONE_MEDIA_QUERY).matches;
}

/**
 * React hook that tracks whether the viewport is currently phone-sized (`< 768px`).
 */
export function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState<boolean>(isPhoneViewport);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(PHONE_MEDIA_QUERY);
    setIsPhone(mql.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setIsPhone(event.matches);
    };

    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);

  return isPhone;
}
