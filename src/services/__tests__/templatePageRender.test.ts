// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

const toPng = vi.fn(async (_el: HTMLElement, _o?: unknown) => 'data:image/png;base64,AAAA');
vi.mock('html-to-image', () => ({
  toPng: (el: HTMLElement, o: unknown) => toPng(el, o as never),
  getFontEmbedCSS: vi.fn(async () => ''),
}));
vi.mock('../pdfExport', () => ({ ensurePrintFontsReady: vi.fn(async () => {}) }));

import { renderTemplatedPagesToPng } from '../templatePageRender';

function makeTemplate(): HTMLElement {
  const page = document.createElement('div');
  page.innerHTML = '<div data-dyn>x</div><table><tbody><tr><td>big grid</td></tr></tbody></table>';
  return page;
}
function makeStrip(name: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-strip', '');
  el.textContent = name;
  return el;
}

describe('renderTemplatedPagesToPng', () => {
  beforeEach(() => {
    toPng.mockClear();
    class FakeImage {
      naturalWidth = 3000;
      naturalHeight = 2000;
      onload: null | (() => void) = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', FakeImage);
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '',
    })) as never;
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,PAGE') as never;
  });

  it('rasterizes the big template once and only a small strip per student', async () => {
    const template = makeTemplate();
    const strips = Array.from({ length: 39 }, (_, i) => makeStrip(`សិស្ស ${i + 1}`));
    const progress: number[] = [];
    const out = await renderTemplatedPagesToPng(template, strips, {
      dynamicSelector: '[data-dyn]',
      pixelRatio: 2,
      onProgress: (d) => progress.push(d),
    });
    expect(out).toHaveLength(39);
    expect(toPng.mock.calls.filter(([el]) => el === template)).toHaveLength(1); // heavy table: one time only
    expect(toPng.mock.calls.filter(([el]) => (el as HTMLElement).hasAttribute('data-strip'))).toHaveLength(39);
    expect(progress[0]).toBe(0);
    expect(progress[progress.length - 1]).toBe(39);
    // the template's slot is visible again afterwards
    expect((template.querySelector('[data-dyn]') as HTMLElement).style.visibility).toBe('');
  });
});
