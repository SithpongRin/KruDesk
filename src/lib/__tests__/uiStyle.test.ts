// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { applyUiStyle, getUiStyle, setUiStyle, UI_STYLE_KEY } from '../uiStyle';

describe('uiStyle', () => {
  const store = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      clear: () => store.clear(),
    },
  });
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-ui');
  });

  it('defaults to glass', () => {
    expect(getUiStyle()).toBe('glass');
  });

  it('saves classic on this device and applies it at once', () => {
    setUiStyle('classic');
    expect(window.localStorage.getItem(UI_STYLE_KEY)).toBe('classic');
    expect(getUiStyle()).toBe('classic');
    expect(document.documentElement.getAttribute('data-ui')).toBe('classic');
  });

  it('switches back to glass', () => {
    setUiStyle('classic');
    setUiStyle('glass');
    expect(getUiStyle()).toBe('glass');
  });

  it('ignores unknown stored values', () => {
    window.localStorage.setItem(UI_STYLE_KEY, 'weird');
    applyUiStyle(getUiStyle());
    expect(document.documentElement.getAttribute('data-ui')).toBe('glass');
  });
});
