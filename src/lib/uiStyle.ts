/**
 * UI style: «liquid glass» (default) or the original «classic» look.
 * Saved on this device only (localStorage) so it applies before the first paint.
 */
export type UiStyle = 'glass' | 'classic';

export const UI_STYLE_KEY = 'krudesk.uiStyle';

export function getUiStyle(): UiStyle {
  try {
    return window.localStorage.getItem(UI_STYLE_KEY) === 'classic' ? 'classic' : 'glass';
  } catch {
    return 'glass';
  }
}

export function applyUiStyle(style: UiStyle): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-ui', style);
}

export function setUiStyle(style: UiStyle): void {
  try {
    window.localStorage.setItem(UI_STYLE_KEY, style);
  } catch {
    /* storage blocked: the choice still applies for this session */
  }
  applyUiStyle(style);
}
