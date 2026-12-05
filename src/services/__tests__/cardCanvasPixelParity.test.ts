// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { toCardStudent, applyProfileToTemplate } from '../../lib/cardAdapter';
import { defaultReferenceTemplate, PREDEFINED_TEMPLATES } from '../../db/defaultTemplates';
import type { Profile, SchoolClass, Student as DomainStudent } from '../../types/domain';
import type { SealImage } from '../../utils/directorSeal';

interface MockPixelImage {
  src: string;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
  rgba: Uint8ClampedArray;
}

/**
 * Lightweight deterministic RGBA software 2D canvas that rasterizes rectangles, stroked lines,
 * image blits, and text bounding boxes directly into a Uint8ClampedArray pixel buffer so two
 * CardCanvasRenderer implementations can be compared pixel-by-pixel in Vitest.
 */
function createRgbaCanvas(width: number, height: number) {
  const buf = new Uint8ClampedArray(width * height * 4);
  buf.fill(255);

  const parseColor = (cssColor: string): [number, number, number] => {
    const hex = cssColor.trim();
    if (/^#[0-9a-f]{6}$/i.test(hex)) {
      return [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16),
      ];
    }
    return [22, 61, 126];
  };

  const stateStack: Array<{
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
    globalAlpha: number;
    globalCompositeOperation: string;
    font: string;
    textAlign: string;
    textBaseline: string;
    clipRect: { x: number; y: number; w: number; h: number } | null;
  }> = [];

  const ctx = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '14px Battambang',
    textAlign: 'left',
    textBaseline: 'top',
    _clipRect: null as { x: number; y: number; w: number; h: number } | null,
    _pendingRect: null as { x: number; y: number; w: number; h: number } | null,
    _path: [] as Array<{ x: number; y: number; move: boolean }>,
    _texts: [] as string[],
    save() {
      stateStack.push({
        fillStyle: this.fillStyle,
        strokeStyle: this.strokeStyle,
        lineWidth: this.lineWidth,
        globalAlpha: this.globalAlpha,
        globalCompositeOperation: this.globalCompositeOperation,
        font: this.font,
        textAlign: this.textAlign,
        textBaseline: this.textBaseline,
        clipRect: this._clipRect ? { ...this._clipRect } : null,
      });
    },
    restore() {
      const prev = stateStack.pop();
      if (prev) {
        const { clipRect, ...rest } = prev;
        Object.assign(this, rest);
        this._clipRect = clipRect;
      }
    },
    setLineDash() {},
    beginPath() {
      this._path = [];
      this._pendingRect = null;
    },
    rect(x: number, y: number, w: number, h: number) {
      this._pendingRect = { x, y, w, h };
    },
    clip() {
      if (this._pendingRect) {
        this._clipRect = { ...this._pendingRect };
      }
    },
    moveTo(x: number, y: number) {
      this._path.push({ x, y, move: true });
    },
    lineTo(x: number, y: number) {
      this._path.push({ x, y, move: false });
    },
    _blendPixel(px: number, py: number, rgb: [number, number, number], alpha = 1) {
      const ix = Math.round(px);
      const iy = Math.round(py);
      if (ix < 0 || ix >= width || iy < 0 || iy >= height) return;
      if (this._clipRect) {
        const cr = this._clipRect;
        if (ix < cr.x || ix >= cr.x + cr.w || iy < cr.y || iy >= cr.y + cr.h) return;
      }
      const idx = (iy * width + ix) * 4;
      const a = Math.max(0, Math.min(1, alpha * this.globalAlpha));
      if (this.globalCompositeOperation === 'multiply') {
        const mr = (buf[idx] * rgb[0]) / 255;
        const mg = (buf[idx + 1] * rgb[1]) / 255;
        const mb = (buf[idx + 2] * rgb[2]) / 255;
        buf[idx] = Math.round(buf[idx] * (1 - a) + mr * a);
        buf[idx + 1] = Math.round(buf[idx + 1] * (1 - a) + mg * a);
        buf[idx + 2] = Math.round(buf[idx + 2] * (1 - a) + mb * a);
      } else {
        buf[idx] = Math.round(buf[idx] * (1 - a) + rgb[0] * a);
        buf[idx + 1] = Math.round(buf[idx + 1] * (1 - a) + rgb[1] * a);
        buf[idx + 2] = Math.round(buf[idx + 2] * (1 - a) + rgb[2] * a);
      }
      buf[idx + 3] = 255;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      const rgb = parseColor(this.fillStyle);
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(width, Math.ceil(x + w));
      const y1 = Math.min(height, Math.ceil(y + h));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          this._blendPixel(px, py, rgb);
        }
      }
    },
    strokeRect(x: number, y: number, w: number, h: number) {
      const rgb = parseColor(this.strokeStyle);
      const lw = Math.max(1, Math.round(this.lineWidth));
      for (let t = 0; t < lw; t++) {
        for (let px = Math.floor(x); px <= Math.ceil(x + w); px++) {
          this._blendPixel(px, y + t, rgb);
          this._blendPixel(px, y + h - t, rgb);
        }
        for (let py = Math.floor(y); py <= Math.ceil(y + h); py++) {
          this._blendPixel(x + t, py, rgb);
          this._blendPixel(x + w - t, py, rgb);
        }
      }
    },
    stroke() {
      const rgb = parseColor(this.strokeStyle);
      for (let i = 1; i < this._path.length; i++) {
        const a = this._path[i - 1];
        const b = this._path[i];
        if (b.move) continue;
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
        for (let s = 0; s <= steps; s++) {
          this._blendPixel(
            a.x + ((b.x - a.x) * s) / steps,
            a.y + ((b.y - a.y) * s) / steps,
            rgb
          );
        }
      }
    },
    measureText(text: string) {
      const match = /\b(\d+)px\b/.exec(this.font);
      const size = match ? Number(match[1]) : 14;
      return { width: text.length * size * 0.55 };
    },
    fillText(text: string, x: number, y: number, maxWidth?: number) {
      if (!text) return;
      this._texts.push(text);
      const rgb = parseColor(this.fillStyle);
      const match = /\b(\d+)px\b/.exec(this.font);
      const size = Math.max(6, match ? Number(match[1]) : 14);
      const rawW = Math.min(text.length * size * 0.55, maxWidth ?? Infinity);
      const startX =
        this.textAlign === 'center' ? x - rawW / 2 : this.textAlign === 'right' ? x - rawW : x;
      const endX = Math.min(width, Math.ceil(startX + rawW));
      const yEnd = Math.min(height, Math.ceil(y + size * 0.7));
      for (let py = Math.max(0, Math.floor(y)); py < yEnd; py++) {
        for (let px = Math.max(0, Math.floor(startX)); px < endX; px++) {
          // Deterministic per-character hash footprint inside text box
          const ch = text.charCodeAt((px + py) % text.length);
          if ((px + py + ch) % 3 === 0) {
            this._blendPixel(px, py, rgb);
          }
        }
      }
    },
    drawImage(
      img: MockPixelImage,
      a1: number,
      a2: number,
      a3?: number,
      a4?: number,
      a5?: number,
      a6?: number,
      a7?: number,
      a8?: number
    ) {
      const hasSrcRect = a8 !== undefined;
      const sx = hasSrcRect ? a1 : 0;
      const sy = hasSrcRect ? a2 : 0;
      const sw = hasSrcRect ? a3! : img.width;
      const sh = hasSrcRect ? a4! : img.height;
      const dx = hasSrcRect ? a5! : a1;
      const dy = hasSrcRect ? a6! : a2;
      const dw = hasSrcRect ? a7! : a3 || img.width;
      const dh = hasSrcRect ? a8! : a4 || img.height;

      const x0 = Math.max(0, Math.floor(dx));
      const y0 = Math.max(0, Math.floor(dy));
      const x1 = Math.min(width, Math.ceil(dx + dw));
      const y1 = Math.min(height, Math.ceil(dy + dh));
      for (let py = y0; py < y1; py++) {
        const ty = Math.min(
          img.height - 1,
          Math.max(0, Math.floor(sy + ((py - dy) / dh) * sh))
        );
        for (let px = x0; px < x1; px++) {
          const tx = Math.min(
            img.width - 1,
            Math.max(0, Math.floor(sx + ((px - dx) / dw) * sw))
          );
          const sIdx = (ty * img.width + tx) * 4;
          if (img.rgba) {
            this._blendPixel(
              px,
              py,
              [img.rgba[sIdx], img.rgba[sIdx + 1], img.rgba[sIdx + 2]],
              img.rgba[sIdx + 3] / 255
            );
          } else {
            this._blendPixel(px, py, [80, 120, 200], 1);
          }
        }
      }
    },
  };

  return {
    width,
    height,
    rgba: buf,
    texts: ctx._texts,
    getContext: () => ctx,
  };
}

function makeDeterministicPhotoRgba(w = 120, h = 160): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const dist = Math.hypot(x - w / 2, y - h * 0.4);
      const isPortrait = dist < 34;
      rgba[idx] = isPortrait ? 30 : 210;
      rgba[idx + 1] = isPortrait ? 58 : 230;
      rgba[idx + 2] = isPortrait ? 138 : 250;
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

// The original card app only exists on the developer's machine (sibling folder of this repo).
// On CI (GitHub Actions) it is absent, so these parity checks are skipped there.
const ORIGINAL_RENDERER_PATH = path.resolve(
  __dirname,
  '../../../../កាតសិស្ស System/src/services/CardCanvasRenderer.ts'
);
const hasOriginalCardApp = fs.existsSync(ORIGINAL_RENDERER_PATH);

function installCanvasMocks(stampRgba?: { url: string; width: number; height: number; rgba: Uint8ClampedArray }) {
  const origCreateElement = document.createElement.bind(document);
  const OrigImage = globalThis.Image;
  const samplePhotoRgba = makeDeterministicPhotoRgba(120, 160);

  class MockImage {
    private _src = '';
    crossOrigin = '';
    width = 120;
    height = 160;
    naturalWidth = 120;
    naturalHeight = 160;
    rgba = samplePhotoRgba;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    get src() {
      return this._src;
    }
    set src(val: string) {
      this._src = val;
      if (stampRgba && val === stampRgba.url) {
        this.width = stampRgba.width;
        this.height = stampRgba.height;
        this.naturalWidth = stampRgba.width;
        this.naturalHeight = stampRgba.height;
        this.rgba = stampRgba.rgba;
      }
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal('Image', MockImage);

  document.createElement = ((tag: string) => {
    if (tag === 'canvas') {
      const stub: any = {
        width: 300,
        height: 150,
        _backing: null as ReturnType<typeof createRgbaCanvas> | null,
        getContext() {
          this._backing = createRgbaCanvas(this.width, this.height);
          return this._backing.getContext();
        },
        get _rgba() {
          return this._backing?.rgba;
        },
        get _texts() {
          return this._backing?.texts ?? [];
        },
      };
      return stub;
    }
    return origCreateElement(tag);
  }) as typeof document.createElement;

  return () => {
    document.createElement = origCreateElement;
    vi.stubGlobal('Image', OrigImage);
  };
}

function makeFixture() {
  const domainStudent: DomainStudent = {
    id: 1,
    classId: 1,
    order: 1,
    studentId: 'KD-001',
    nameKm: 'កែវ ម៉ាលី',
    gender: 'ស្រី',
    dateOfBirth: '15/04/2013',
    placeOfBirth: 'ភ្នំពេញ',
    fatherName: 'កែវ សុខា',
    fatherOccupation: 'កសិករ',
    motherName: 'ចាន់ នារី',
    motherOccupation: 'មេផ្ទះ',
    address: 'ភូមិ១ ឃុំដំណាក់ព្រីង',
    cardNumber: '001',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  };
  const cls: SchoolClass = {
    id: 1,
    name: '៧ក',
    gradeLevel: 7,
    academicYear: '2026-2027',
    color: '#0071e3',
    subjects: [],
    createdAt: 1,
  };
  const profile: Profile = {
    teacherName: 'លោកគ្រូ សុខ ដារ៉ា',
    schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង',
    directorName: 'ជា សារ៉ា',
    academicYear: '2026-2027',
  };
  const photoUrl = 'data:image/jpeg;base64,DETERMINISTIC_TEST_PHOTO';
  const cardStudent = toCardStudent(domainStudent, cls, photoUrl);
  const tpl = applyProfileToTemplate(defaultReferenceTemplate, profile, cls.academicYear);
  return { cardStudent, tpl, profile, cls };
}

describe.skipIf(!hasOriginalCardApp)('CardCanvasRenderer parity with original Student Card app', () => {
  let restoreMocks: (() => void) | undefined;

  beforeEach(() => {
    restoreMocks = installCanvasMocks();
  });

  afterEach(() => {
    restoreMocks?.();
  });

  it('changes front-card ONLY in the Variant 1 header band (flourish bottom to photoY) and back-card ONLY above the header separator line', async () => {
    // Runtime path so Vite does not try to resolve it when the folder is missing (CI).
    // import.meta.glob matches nothing (instead of failing) when the folder is missing (CI).
    const originalLoaders = import.meta.glob<typeof import('../CardCanvasRenderer')>(
      '../../../../កាតសិស្ស System/src/services/CardCanvasRenderer.ts'
    );
    const loadOriginal = Object.values(originalLoaders)[0];
    expect(loadOriginal).toBeTypeOf('function');
    const origModule = await loadOriginal();
    const copyModule = await import('../CardCanvasRenderer');

    const { cardStudent, tpl } = makeFixture();

    const origFront: any = await origModule.renderFrontCardToCanvas(cardStudent as any, tpl, {
      widthMm: 81,
      heightMm: 116,
    });
    const copyFront: any = await copyModule.renderFrontCardToCanvas(cardStudent, tpl, {
      widthMm: 81,
      heightMm: 116,
      useKhmerNumerals: true,
    });

    const origBack: any = await origModule.renderBackCardToCanvas(tpl, {
      widthMm: 81,
      heightMm: 116,
    });
    const copyBack: any = await copyModule.renderBackCardToCanvas(tpl, {
      widthMm: 81,
      heightMm: 116,
    });

    expect(copyFront.width).toBe(origFront.width);
    expect(copyFront.height).toBe(origFront.height);

    // Compute exact Variant 1 header band rows: from flourish bottom to photoY
    const scale = 300 / 25.4;
    const marginPx = (tpl.whiteMarginMm || 3) * scale;
    const sRatio = (copyFront.width - 2 * marginPx) / 233;
    const cardPad = marginPx + 0.6 * sRatio;
    const cy = cardPad + 4 * sRatio;
    let curY = cy + 2 * sRatio;
    curY += Math.round(11.5 * sRatio) + 2 * sRatio;
    curY += Math.round(10 * sRatio) + 2 * sRatio;
    const flourishBottomY = Math.floor(curY + 10 * sRatio);
    curY += 10 * sRatio + 2 * sRatio;
    const photoY = Math.ceil(curY + 22 * sRatio + 3 * sRatio);

    let headerBandDiff = 0;
    let outsideHeaderDiff = 0;
    const w = copyFront.width;
    const h = copyFront.height;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const differs =
          origFront._rgba[i] !== copyFront._rgba[i] ||
          origFront._rgba[i + 1] !== copyFront._rgba[i + 1] ||
          origFront._rgba[i + 2] !== copyFront._rgba[i + 2] ||
          origFront._rgba[i + 3] !== copyFront._rgba[i + 3];
        if (differs) {
          if (y >= flourishBottomY && y < photoY) headerBandDiff++;
          else outsideHeaderDiff++;
        }
      }
    }

    const borderLw = Math.max(1, Math.round(1.2 * sRatio));
    const frameTopRow = Math.round(cardPad);
    let backFrameBorderDiff = 0;
    for (let x = Math.ceil(cardPad); x <= Math.floor(w - cardPad); x++) {
      const i = (frameTopRow * w + x) * 4;
      if (
        origBack._rgba[i] !== copyBack._rgba[i] ||
        origBack._rgba[i + 1] !== copyBack._rgba[i + 1] ||
        origBack._rgba[i + 2] !== copyBack._rgba[i + 2]
      ) {
        backFrameBorderDiff++;
      }
    }

    // All non-white interior pixels on back card must stay inset by >= safe-zone margins
    // (top >= 10.5*sRatio, bottom >= 13.5*sRatio, left/right >= 7.5*sRatio) so front cuts never clip text.
    const safeLeftX = Math.floor(cardPad + 7.5 * sRatio);
    const safeRightX = Math.ceil(w - cardPad - 7.5 * sRatio);
    const safeTopY = Math.floor(cardPad + 10.5 * sRatio);
    const safeBottomY = Math.ceil(h - cardPad - 13.5 * sRatio);
    const borderStop = borderLw + 1;
    let backUnsafeInteriorPixels = 0;
    let backInteriorChecked = 0;
    for (let y = Math.ceil(cardPad + borderStop); y <= Math.floor(h - cardPad - borderStop); y++) {
      for (let x = Math.ceil(cardPad + borderStop); x <= Math.floor(w - cardPad - borderStop); x++) {
        const i = (y * w + x) * 4;
        const isNonWhite =
          copyBack._rgba[i] < 250 ||
          copyBack._rgba[i + 1] < 250 ||
          copyBack._rgba[i + 2] < 250;
        if (!isNonWhite) continue;
        backInteriorChecked++;
        if (x < safeLeftX || x > safeRightX || y < safeTopY || y > safeBottomY) {
          backUnsafeInteriorPixels++;
        }
      }
    }

    expect(headerBandDiff).toBeGreaterThan(0);
    expect(outsideHeaderDiff).toBe(0);
    expect(backFrameBorderDiff).toBe(0);
    expect(backInteriorChecked).toBeGreaterThan(0);
    expect(backUnsafeInteriorPixels).toBe(0);
  }, 15000);
});

describe('CardCanvasRenderer optional director stamp', () => {
  const stampUrl = 'data:image/png;base64,TEST_DIRECTOR_STAMP';
  const stampW = 100;
  const stampH = 100;
  let restoreMocks: (() => void) | undefined;

  beforeEach(() => {
    const stampRgba = new Uint8ClampedArray(stampW * stampH * 4);
    for (let i = 0; i < stampRgba.length; i += 4) {
      stampRgba[i] = 200;
      stampRgba[i + 1] = 30;
      stampRgba[i + 2] = 30;
      stampRgba[i + 3] = 255;
    }
    restoreMocks = installCanvasMocks({ url: stampUrl, width: stampW, height: stampH, rgba: stampRgba });
  });

  afterEach(() => {
    restoreMocks?.();
  });

  it('draws the stamp only inside the expected director-title rectangle and within the blue frame across all front variants', async () => {
    const { renderFrontCardToCanvas } = await import('../CardCanvasRenderer');
    const { cardStudent, profile, cls } = makeFixture();
    const stamp: SealImage = { dataUrl: stampUrl, width: stampW, height: stampH };

    const variant2Template = applyProfileToTemplate(
      PREDEFINED_TEMPLATES.find((t) => t.variant === 'bottom-photo')!,
      profile,
      cls.academicYear
    );
    const landscapeTemplate = {
      ...applyProfileToTemplate(defaultReferenceTemplate, profile, cls.academicYear),
      cardWidthMm: 86,
      cardHeightMm: 54,
      whiteMarginMm: undefined,
    };
    const variant1Template = applyProfileToTemplate(defaultReferenceTemplate, profile, cls.academicYear);

    for (const tpl of [variant1Template, variant2Template, landscapeTemplate]) {
      const widthMm = tpl.cardWidthMm;
      const heightMm = tpl.cardHeightMm;
      const withoutStamp: any = await renderFrontCardToCanvas(cardStudent, tpl, { widthMm, heightMm });
      const withStamp: any = await renderFrontCardToCanvas(cardStudent, tpl, {
        widthMm,
        heightMm,
        stamp,
      });

      const w = withStamp.width;
      const h = withStamp.height;
      const scale = 300 / 25.4;
      const isLandscape = widthMm > heightMm;
      const margin = tpl.whiteMarginMm;
      const sRatio =
        !isLandscape && margin && margin > 0
          ? (w - 2 * margin * scale) / 233
          : isLandscape
            ? w / 350
            : w / 242;
      const cardPad = !isLandscape && margin && margin > 0 ? margin * scale + 0.6 * sRatio : 4.5 * sRatio;
      const frameMinX = cardPad;
      const frameMaxX = w - cardPad;
      const frameMinY = cardPad;
      const frameMaxY = h - cardPad;

      let diffMinX = Infinity;
      let diffMaxX = -1;
      let diffMinY = Infinity;
      let diffMaxY = -1;
      let diffCount = 0;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const differs =
            withoutStamp._rgba[i] !== withStamp._rgba[i] ||
            withoutStamp._rgba[i + 1] !== withStamp._rgba[i + 1] ||
            withoutStamp._rgba[i + 2] !== withStamp._rgba[i + 2] ||
            withoutStamp._rgba[i + 3] !== withStamp._rgba[i + 3];
          if (differs) {
            diffCount++;
            if (x < diffMinX) diffMinX = x;
            if (x > diffMaxX) diffMaxX = x;
            if (y < diffMinY) diffMinY = y;
            if (y > diffMaxY) diffMaxY = y;
          }
        }
      }

      const expectedSize = Math.round(20 * scale);
      expect(diffCount).toBeGreaterThan(0);
      // Kept strictly inside the blue frame
      expect(diffMinX).toBeGreaterThanOrEqual(Math.floor(frameMinX));
      expect(diffMaxX).toBeLessThanOrEqual(Math.ceil(frameMaxX));
      expect(diffMinY).toBeGreaterThanOrEqual(Math.floor(frameMinY));
      expect(diffMaxY).toBeLessThanOrEqual(Math.ceil(frameMaxY));
      // Bounding box matches ~20mm square stamp (within 2px rounding)
      expect(diffMaxX - diffMinX + 1).toBeLessThanOrEqual(expectedSize + 2);
      expect(diffMaxY - diffMinY + 1).toBeLessThanOrEqual(expectedSize + 2);
      expect(diffMaxX - diffMinX + 1).toBeGreaterThanOrEqual(expectedSize - 2);
      expect(diffMaxY - diffMinY + 1).toBeGreaterThanOrEqual(expectedSize - 2);
    }
  }, 15000);

  it('scales and moves the stamp according to stampScale, stampOffsetXMm, stampOffsetYMm and matches computeFrontCardStampMetrics', async () => {
    const { renderFrontCardToCanvas, computeFrontCardStampMetrics } = await import(
      '../CardCanvasRenderer'
    );
    const { computeCardStampBox } = await import('../../utils/directorSeal');
    const { cardStudent, profile, cls } = makeFixture();
    const stamp: SealImage = { dataUrl: stampUrl, width: stampW, height: stampH };

    const variant1Template = applyProfileToTemplate(
      defaultReferenceTemplate,
      profile,
      cls.academicYear
    );
    const widthMm = variant1Template.cardWidthMm;
    const heightMm = variant1Template.cardHeightMm;
    const pxPerMm = 300 / 25.4;

    const withoutStamp: any = await renderFrontCardToCanvas(cardStudent, variant1Template, {
      widthMm,
      heightMm,
    });
    const scaledMoved: any = await renderFrontCardToCanvas(cardStudent, variant1Template, {
      widthMm,
      heightMm,
      stamp,
      stampScale: 0.6,
      stampOffsetXMm: 8,
      stampOffsetYMm: -12,
    });

    const w = scaledMoved.width;
    const h = scaledMoved.height;
    let diffMinX = Infinity;
    let diffMaxX = -1;
    let diffMinY = Infinity;
    let diffMaxY = -1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const differs =
          withoutStamp._rgba[i] !== scaledMoved._rgba[i] ||
          withoutStamp._rgba[i + 1] !== scaledMoved._rgba[i + 1] ||
          withoutStamp._rgba[i + 2] !== scaledMoved._rgba[i + 2] ||
          withoutStamp._rgba[i + 3] !== scaledMoved._rgba[i + 3];
        if (differs) {
          if (x < diffMinX) diffMinX = x;
          if (x > diffMaxX) diffMaxX = x;
          if (y < diffMinY) diffMinY = y;
          if (y > diffMaxY) diffMaxY = y;
        }
      }
    }

    const metrics = computeFrontCardStampMetrics(variant1Template, { widthMm, heightMm });
    const expectedBox = computeCardStampBox({
      ...metrics,
      aspectRatio: 1,
      scale: 0.6,
      offsetXMm: 8,
      offsetYMm: -12,
    });

    const expectedX = Math.floor(expectedBox.xMm * pxPerMm);
    const expectedY = Math.floor(expectedBox.yMm * pxPerMm);
    const expectedSize = Math.round(expectedBox.widthMm * pxPerMm);

    expect(Math.abs(diffMinX - expectedX)).toBeLessThanOrEqual(2);
    expect(Math.abs(diffMinY - expectedY)).toBeLessThanOrEqual(2);
    expect(Math.abs(diffMaxX - diffMinX + 1 - expectedSize)).toBeLessThanOrEqual(2);
    expect(Math.abs(diffMaxY - diffMinY + 1 - expectedSize)).toBeLessThanOrEqual(2);
  }, 15000);

  it('blends the stamp with multiply so residual pale paper pixels never wash out dark blue card text', async () => {
    restoreMocks?.();
    const hazyUrl = 'data:image/png;base64,TEST_HAZY_STAMP';
    const hazyRgba = new Uint8ClampedArray(stampW * stampH * 4);
    for (let i = 0; i < hazyRgba.length; i += 4) {
      hazyRgba[i] = 242;
      hazyRgba[i + 1] = 242;
      hazyRgba[i + 2] = 242;
      hazyRgba[i + 3] = 190;
    }
    restoreMocks = installCanvasMocks({ url: hazyUrl, width: stampW, height: stampH, rgba: hazyRgba });

    const { renderFrontCardToCanvas } = await import('../CardCanvasRenderer');
    const { cardStudent, profile, cls } = makeFixture();
    const tpl = applyProfileToTemplate(defaultReferenceTemplate, profile, cls.academicYear);
    const withoutStamp: any = await renderFrontCardToCanvas(cardStudent, tpl, {
      widthMm: tpl.cardWidthMm,
      heightMm: tpl.cardHeightMm,
    });
    const withHazyStamp: any = await renderFrontCardToCanvas(cardStudent, tpl, {
      widthMm: tpl.cardWidthMm,
      heightMm: tpl.cardHeightMm,
      stamp: { dataUrl: hazyUrl, width: stampW, height: stampH },
    });

    // Dark blue text pixels under the stamp must stay dark (never washed out above luminance 140)
    let darkTextPixelsChecked = 0;
    for (let i = 0; i < withoutStamp._rgba.length; i += 4) {
      const r0 = withoutStamp._rgba[i];
      const g0 = withoutStamp._rgba[i + 1];
      const b0 = withoutStamp._rgba[i + 2];
      // Identify dark blue text pixels rendered on the card
      if (r0 < 50 && g0 < 90 && b0 > 100) {
        darkTextPixelsChecked++;
        const r1 = withHazyStamp._rgba[i];
        const g1 = withHazyStamp._rgba[i + 1];
        expect(r1).toBeLessThan(60);
        expect(g1).toBeLessThan(100);
      }
    }
    expect(darkTextPixelsChecked).toBeGreaterThan(0);
  }, 15000);

  it('renders cardNumber in Arabic numerals by default and Khmer numerals when useKhmerNumerals is true', async () => {
    const { renderFrontCardToCanvas } = await import('../CardCanvasRenderer');
    const { cardStudent, profile, cls } = makeFixture();
    const tpl = applyProfileToTemplate(defaultReferenceTemplate, profile, cls.academicYear);

    const arabicInput = { ...cardStudent, cardNumber: '078' };
    const defaultCanvas: any = await renderFrontCardToCanvas(arabicInput, tpl, {
      widthMm: tpl.cardWidthMm,
      heightMm: tpl.cardHeightMm,
    });
    expect(defaultCanvas._texts).toContain('078');
    expect(defaultCanvas._texts).not.toContain('០៧៨');

    const khmerInput = { ...cardStudent, cardNumber: '០៧៨' };
    const normalizedArabicCanvas: any = await renderFrontCardToCanvas(khmerInput, tpl, {
      widthMm: tpl.cardWidthMm,
      heightMm: tpl.cardHeightMm,
      useKhmerNumerals: false,
    });
    expect(normalizedArabicCanvas._texts).toContain('078');
    expect(normalizedArabicCanvas._texts).not.toContain('០៧៨');

    const khmerCanvas: any = await renderFrontCardToCanvas(arabicInput, tpl, {
      widthMm: tpl.cardWidthMm,
      heightMm: tpl.cardHeightMm,
      useKhmerNumerals: true,
    });
    expect(khmerCanvas._texts).toContain('០៧៨');
    expect(khmerCanvas._texts).not.toContain('078');
  }, 15000);

  it('draws the exact schoolNameOnly without prepending អនុ/វិទ្យាល័យ when school name is configured', async () => {
    const { renderFrontCardToCanvas } = await import('../CardCanvasRenderer');
    const { cardStudent, profile, cls } = makeFixture();
    const tpl = applyProfileToTemplate(defaultReferenceTemplate, profile, cls.academicYear);

    const canvas: any = await renderFrontCardToCanvas(cardStudent, tpl, {
      widthMm: tpl.cardWidthMm,
      heightMm: tpl.cardHeightMm,
    });
    expect(canvas._texts).toContain('អនុវិទ្យាល័យ ដំណាក់ព្រីង');
    expect(canvas._texts).not.toContain('អនុ/វិទ្យាល័យ');
  }, 15000);

  it('keeps all non-white back-card interior pixels inside safe top, bottom, and side margins', async () => {
    const { renderBackCardToCanvas } = await import('../CardCanvasRenderer');
    const { profile, cls } = makeFixture();
    const tpl = applyProfileToTemplate(defaultReferenceTemplate, profile, cls.academicYear);
    const canvas: any = await renderBackCardToCanvas(tpl, {
      widthMm: tpl.cardWidthMm,
      heightMm: tpl.cardHeightMm,
    });

    const w = canvas.width;
    const h = canvas.height;
    const pxPerMm = 300 / 25.4;
    const marginPx = (tpl.whiteMarginMm || 3) * pxPerMm;
    const sRatio = (w - 2 * marginPx) / 233;
    const cardPad = marginPx + 0.6 * sRatio;
    const borderStop = Math.max(1, Math.round(1.2 * sRatio)) + 1;

    const safeLeftX = Math.floor(cardPad + 7.5 * sRatio);
    const safeRightX = Math.ceil(w - cardPad - 7.5 * sRatio);
    const safeTopY = Math.floor(cardPad + 10.5 * sRatio);
    const safeBottomY = Math.ceil(h - cardPad - 13.5 * sRatio);

    let checked = 0;
    let unsafe = 0;
    for (let y = Math.ceil(cardPad + borderStop); y <= Math.floor(h - cardPad - borderStop); y++) {
      for (let x = Math.ceil(cardPad + borderStop); x <= Math.floor(w - cardPad - borderStop); x++) {
        const i = (y * w + x) * 4;
        if (canvas._rgba[i] < 250 || canvas._rgba[i + 1] < 250 || canvas._rgba[i + 2] < 250) {
          checked++;
          if (x < safeLeftX || x > safeRightX || y < safeTopY || y > safeBottomY) {
            unsafe++;
          }
        }
      }
    }

    expect(checked).toBeGreaterThan(0);
    expect(unsafe).toBe(0);
  }, 15000);
});
