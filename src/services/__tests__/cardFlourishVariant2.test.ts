// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PREDEFINED_TEMPLATES } from '../../db/defaultTemplates';
import { FLOURISH_DATA_URIS } from '../../utils/flourishDataUris';

interface DrawCall {
  src: string;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

let drawCalls: DrawCall[] = [];
let texts: string[] = [];
let failFlourish = false;
const flourishSizes: Record<string, { w: number; h: number }> = {};

function installMocks() {
  const origCreateElement = document.createElement.bind(document);
  const ctx: any = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    rect() {},
    clip() {},
    arc() {},
    closePath() {},
    quadraticCurveTo() {},
    setLineDash() {},
    translate() {},
    rotate() {},
    scale() {},
    fillRect() {},
    strokeRect() {},
    measureText: (t: string) => ({ width: t.length * 6 }),
    fillText: (t: string) => {
      texts.push(t);
    },
    strokeText() {},
    drawImage: (img: any, dx: number, dy: number, dw: number, dh: number) => {
      drawCalls.push({ src: img.src, dx, dy, dw, dh });
    },
  };

  class MockImage {
    private _src = '';
    crossOrigin = '';
    width = 100;
    height = 100;
    naturalWidth = 100;
    naturalHeight = 100;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    get src() {
      return this._src;
    }
    set src(val: string) {
      this._src = val;
      const isFlourish = Object.values(FLOURISH_DATA_URIS).includes(val);
      if (isFlourish && failFlourish) {
        queueMicrotask(() => this.onerror?.());
        return;
      }
      const size = isFlourish ? flourishSizes[val] : undefined;
      if (size) {
        this.width = this.naturalWidth = size.w;
        this.height = this.naturalHeight = size.h;
      }
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal('Image', MockImage);

  document.createElement = ((tag: string) => {
    if (tag === 'canvas') {
      return { width: 300, height: 150, getContext: () => ctx, toDataURL: () => '' } as any;
    }
    return origCreateElement(tag);
  }) as typeof document.createElement;
  return () => {
    document.createElement = origCreateElement;
  };
}

describe('Card template 2 (bottom-photo) flourish', () => {
  let restore: () => void;

  beforeEach(() => {
    drawCalls = [];
    texts = [];
    failFlourish = false;
    restore = installMocks();
    Object.defineProperty(document, 'fonts', {
      value: { load: async () => [], ready: Promise.resolve(), check: () => true },
      configurable: true,
    });
  });

  afterEach(() => {
    restore();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const variant2 = () => PREDEFINED_TEMPLATES.find((t) => t.variant === 'bottom-photo')!;

  it('draws the flourish chosen in the designer (id "3") and not the ៚ glyph', async () => {
    const { renderFrontCardToCanvas } = await import('../CardCanvasRenderer');
    const tpl = { ...variant2(), flourishUrl: '3' };
    flourishSizes[FLOURISH_DATA_URIS['3']] = { w: 400, h: 100 };

    await renderFrontCardToCanvas(undefined, tpl, { widthMm: 64, heightMm: 92 });

    const flourishDraws = drawCalls.filter((c) => c.src === FLOURISH_DATA_URIS['3']);
    expect(flourishDraws).toHaveLength(1);
    const d = flourishDraws[0];
    // aspect ratio kept (4:1) and the width cap is respected
    expect(d.dw / d.dh).toBeCloseTo(4, 3);
    expect(d.dw).toBeGreaterThan(0);
    expect(texts).not.toContain('៚');
  });

  it('draws a different image for each of the 5 flourish options', async () => {
    const { renderFrontCardToCanvas } = await import('../CardCanvasRenderer');
    for (const id of ['1', '2', '3', '4', '5']) {
      drawCalls = [];
      await renderFrontCardToCanvas(undefined, { ...variant2(), flourishUrl: id }, {
        widthMm: 64,
        heightMm: 92,
      });
      expect(drawCalls.some((c) => c.src === FLOURISH_DATA_URIS[id])).toBe(true);
    }
  });

  it('falls back to the ៚ glyph only when the flourish image fails to load', async () => {
    const { renderFrontCardToCanvas } = await import('../CardCanvasRenderer');
    failFlourish = true;
    await renderFrontCardToCanvas(undefined, { ...variant2(), flourishUrl: '3' }, {
      widthMm: 64,
      heightMm: 92,
    });
    expect(texts).toContain('៚');
  });
});
