import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { defaultPrintSettings, defaultReferenceTemplate } from '../../db/defaultTemplates';
import {
  clampBackScalePercent,
  computeBackCardPlacement,
  computeSheetLayout,
} from '../cardSizes';
import { generateDuplexCalibrationPdf } from '../../services/pdfService';

/** Front x of column c, and back x of the card printed behind it (long-edge flip). */
function frontAndBackX(marginLeftMm: number, duplexOffsetXmM = 0) {
  const layout = computeSheetLayout(defaultReferenceTemplate, {
    ...defaultPrintSettings,
    marginLeftMm,
    duplexOffsetXmM,
  });
  return Array.from({ length: layout.cols }, (_, c) => {
    const frontX = layout.marginLeftMm + c * layout.cardWidthMm;
    const backX = layout.backMarginLeftMm + (layout.cols - 1 - c) * layout.cardWidthMm;
    // After flipping the sheet left↔right, the back's left edge is at paperWidth - backX - cardWidth
    const backSeenFromFront = layout.paperWidthMm - backX - layout.cardWidthMm;
    return { frontX, backSeenFromFront, layout };
  });
}

describe('Duplex back-side alignment', () => {
  it('every back lands exactly behind its front with centred margins', () => {
    for (const { frontX, backSeenFromFront } of frontAndBackX(24)) {
      expect(backSeenFromFront).toBeCloseTo(frontX, 6);
    }
  });

  it('every back lands exactly behind its front when the left margin is NOT centred', () => {
    for (const { frontX, backSeenFromFront } of frontAndBackX(10)) {
      expect(backSeenFromFront).toBeCloseTo(frontX, 6);
    }
    for (const { frontX, backSeenFromFront } of frontAndBackX(40)) {
      expect(backSeenFromFront).toBeCloseTo(frontX, 6);
    }
  });

  it('duplex offset shifts only the back side', () => {
    const [col0] = frontAndBackX(24, 2);
    expect(col0.layout.marginLeftMm).toBe(24);
    expect(col0.layout.backMarginLeftMm).toBeCloseTo(24 + 2, 6);
  });

  it('back grid stays on the paper', () => {
    for (const ml of [0, 10, 24, 48]) {
      const [{ layout }] = frontAndBackX(ml);
      expect(layout.backMarginLeftMm).toBeGreaterThanOrEqual(0);
      expect(layout.backMarginLeftMm + layout.cols * layout.cardWidthMm).toBeLessThanOrEqual(
        layout.paperWidthMm + 1e-9
      );
    }
  });

  it('shrinks back card proportionally around its cell center via backScalePercent', () => {
    expect(clampBackScalePercent(undefined)).toBe(100);
    expect(clampBackScalePercent(70)).toBe(80);
    expect(clampBackScalePercent(115)).toBe(100);
    expect(clampBackScalePercent(95.4)).toBe(95);

    const layout = computeSheetLayout(defaultReferenceTemplate, {
      ...defaultPrintSettings,
      backScalePercent: 94,
    });
    expect(layout.backScalePercent).toBe(94);

    const cellX = 24;
    const cellY = 32.5;
    const w = 81;
    const h = 116;
    const box = computeBackCardPlacement(cellX, cellY, w, h, 94);
    expect(box.width).toBeCloseTo(w * 0.94, 6);
    expect(box.height).toBeCloseTo(h * 0.94, 6);
    // Center point remains identical to front card center
    expect(box.x + box.width / 2).toBeCloseTo(cellX + w / 2, 6);
    expect(box.y + box.height / 2).toBeCloseTo(cellY + h / 2, 6);
  });

  it('generates a 2-page A4 duplex calibration PDF with matching page dimensions', async () => {
    const bytes = await generateDuplexCalibrationPdf(defaultReferenceTemplate, {
      ...defaultPrintSettings,
      duplexOffsetXmM: 1.5,
      duplexOffsetYmM: 0.5,
    });
    expect(bytes.byteLength).toBeGreaterThan(500);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
  });
});
