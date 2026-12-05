import type { Student } from '../types/cardStudent';
import { CardTemplate } from '../types/template';
import { PrintSettings, PrintMode } from '../types/print';
import { renderFrontCardToCanvas, renderBackCardToCanvas } from './CardCanvasRenderer';
import { computeBackCardPlacement, computeSheetLayout } from '../utils/cardSizes';
import type { SealImage } from '../utils/directorSeal';

const MM_TO_PT = 72 / 25.4; // ~2.83465 pt/mm

export interface PdfGenerationProgress {
  totalCards: number;
  completedCards: number;
  currentStep: string;
  percent: number;
}

/**
 * Converts Canvas to PNG Data URL or ArrayBuffer
 */
async function canvasToPngBuffer(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('Canvas to blob conversion failed'));
      const reader = new FileReader();
      reader.onload = () => {
        resolve(new Uint8Array(reader.result as ArrayBuffer));
      };
      reader.onerror = (e) => reject(e);
      reader.readAsArrayBuffer(blob);
    }, 'image/png');
  });
}

/**
 * Draws cutting guides (trim marks) at grid intersections
 */
function drawCuttingGuides(
  page: any,
  leftPt: number,
  topPt: number,
  cardWidthPt: number,
  cardHeightPt: number,
  cols: number,
  rows: number,
  guideLenPt: number,
  color: any
) {
  // Coordinates in PDF: (0,0) is bottom-left
  // topPt is distance from top of page
  const pageHeight = page.getHeight();
  const startY = pageHeight - topPt;

  for (let r = 0; r <= rows; r++) {
    const y = startY - r * cardHeightPt;
    for (let c = 0; c <= cols; c++) {
      const x = leftPt + c * cardWidthPt;

      // Draw crosshair or L-corner
      if (r === 0 || r === rows) {
        // Horizontal tick
        page.drawLine({
          start: { x: x - guideLenPt, y },
          end: { x: x + guideLenPt, y },
          thickness: 0.5,
          color,
        });
      }
      if (c === 0 || c === cols) {
        // Vertical tick
        page.drawLine({
          start: { x, y: y - guideLenPt },
          end: { x, y: y + guideLenPt },
          thickness: 0.5,
          color,
        });
      }
    }
  }
}

export { computeSheetLayout } from '../utils/cardSizes';
export type { SheetLayout } from '../utils/cardSizes';

export interface CardStampTransform {
  scale?: number;
  offsetXMm?: number;
  offsetYMm?: number;
}

/**
 * Generates Production-Ready A4 Print PDF
 */
export async function generateStudentCardsPdf(
  students: Student[],
  template: CardTemplate,
  settings: PrintSettings,
  mode: PrintMode = 'duplex',
  onProgress?: (p: PdfGenerationProgress) => void,
  stamp?: SealImage | null,
  stampTransform?: CardStampTransform,
  useKhmerNumerals = false
): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const layout = computeSheetLayout(template, settings);

  const paperWidthPt = layout.paperWidthMm * MM_TO_PT; // ~595.28 pt (A4)
  const paperHeightPt = layout.paperHeightMm * MM_TO_PT; // ~841.89 pt (A4)

  const cardWidthMm = layout.cardWidthMm;
  const cardHeightMm = layout.cardHeightMm;
  const cardWidthPt = cardWidthMm * MM_TO_PT;
  const cardHeightPt = cardHeightMm * MM_TO_PT;

  const { cols, rows, cardsPerPage } = layout;
  const marginTopPt = layout.marginTopMm * MM_TO_PT;
  const marginLeftPt = layout.marginLeftMm * MM_TO_PT;
  const guideLenPt = layout.cuttingGuideLengthMm * MM_TO_PT;
  const guideColor = rgb(0.65, 0.65, 0.7);


  // Pre-render back side canvas once (since all student cards share the institutional MoEYS back design)
  let backImageEmbed: any = null;
  if (mode === 'duplex' || mode === 'back-only') {
    onProgress?.({
      totalCards: students.length,
      completedCards: 0,
      currentStep: 'កំពុងបង្កើតផ្ទៃខាងក្រោយ (Rendering Back Template)...',
      percent: 5,
    });
    const backCanvas = await renderBackCardToCanvas(template, {
      widthMm: cardWidthMm,
      heightMm: cardHeightMm,
    });
    const backBytes = await canvasToPngBuffer(backCanvas);
    backImageEmbed = await pdfDoc.embedPng(backBytes);
  }

  const totalPages = Math.ceil(students.length / cardsPerPage);

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const pageStudents = students.slice(pageIdx * cardsPerPage, (pageIdx + 1) * cardsPerPage);

    // ==========================================
    // 1. FRONT SIDE PAGE
    // ==========================================
    if (mode === 'duplex' || mode === 'front-only') {
      const frontPage = pdfDoc.addPage([paperWidthPt, paperHeightPt]);

      // Render cutting guides if enabled
      if (settings.showCuttingGuides) {
        drawCuttingGuides(
          frontPage,
          marginLeftPt,
          marginTopPt,
          cardWidthPt,
          cardHeightPt,
          cols,
          rows,
          guideLenPt,
          guideColor
        );
      }

      // Draw cards in 3x3 grid
      for (let i = 0; i < pageStudents.length; i++) {
        const student = pageStudents[i];
        const r = Math.floor(i / cols);
        const c = i % cols;

        const currentCardNum = pageIdx * cardsPerPage + i + 1;
        onProgress?.({
          totalCards: students.length,
          completedCards: currentCardNum,
          currentStep: `កំពុងបង្កើតកាត ${student.nameKm} (${currentCardNum}/${students.length})...`,
          percent: Math.round((currentCardNum / students.length) * 85),
        });

        // Render card front canvas at 300 DPI
        const frontCanvas = await renderFrontCardToCanvas(student, template, {
          widthMm: cardWidthMm,
          heightMm: cardHeightMm,
          stamp,
          stampScale: stampTransform?.scale,
          stampOffsetXMm: stampTransform?.offsetXMm,
          stampOffsetYMm: stampTransform?.offsetYMm,
          useKhmerNumerals,
        });
        const frontBytes = await canvasToPngBuffer(frontCanvas);
        const frontImage = await pdfDoc.embedPng(frontBytes);

        // PDF coordinates: origin is bottom-left
        const x = marginLeftPt + c * cardWidthPt;
        const y = paperHeightPt - marginTopPt - (r + 1) * cardHeightPt;

        frontPage.drawImage(frontImage, {
          x,
          y,
          width: cardWidthPt,
          height: cardHeightPt,
        });
      }
    }

    // ==========================================
    // 2. BACK SIDE PAGE (Duplex Aligned)
    // ==========================================
    if (mode === 'duplex' || mode === 'back-only') {
      const backPage = pdfDoc.addPage([paperWidthPt, paperHeightPt]);

      // Mirrored across the page so each back lands exactly behind its front
      const backLeftPt = layout.backMarginLeftMm * MM_TO_PT;
      const backTopPt = layout.backMarginTopMm * MM_TO_PT;

      if (settings.showCuttingGuides) {
        drawCuttingGuides(
          backPage,
          backLeftPt,
          backTopPt,
          cardWidthPt,
          cardHeightPt,
          cols,
          rows,
          guideLenPt,
          guideColor
        );
      }

      for (let i = 0; i < pageStudents.length; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;

        // DUPLEX COLUMN MIRRORING:
        // When printing long-edge duplex, column 0 on front flips to column (cols - 1 - c) on back!
        // This ensures the back is printed directly on the reverse side of the student's front card.
        const mirroredCol = cols - 1 - c;

        const x = backLeftPt + mirroredCol * cardWidthPt;
        const y = paperHeightPt - backTopPt - (r + 1) * cardHeightPt;

        if (backImageEmbed) {
          const box = computeBackCardPlacement(
            x,
            y,
            cardWidthPt,
            cardHeightPt,
            layout.backScalePercent
          );
          backPage.drawImage(backImageEmbed, box);
        }
      }
    }
  }

  onProgress?.({
    totalCards: students.length,
    completedCards: students.length,
    currentStep: 'កំពុងបញ្ចប់ឯកសារ PDF (Finalizing PDF)...',
    percent: 100,
  });

  return await pdfDoc.save();
}

/**
 * Generates a 1-sheet (2-page) A4 Duplex Calibration PDF matching the exact
 * sheet geometry so users can read the printer's horizontal/vertical shift in mm
 * directly off the back-side ruler crosshairs.
 */
export async function generateDuplexCalibrationPdf(
  template: CardTemplate,
  settings: PrintSettings
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const layout = computeSheetLayout(template, settings);

  const paperWidthPt = layout.paperWidthMm * MM_TO_PT;
  const paperHeightPt = layout.paperHeightMm * MM_TO_PT;
  const cardWidthPt = layout.cardWidthMm * MM_TO_PT;
  const cardHeightPt = layout.cardHeightMm * MM_TO_PT;
  const { cols, rows } = layout;
  const guideLenPt = layout.cuttingGuideLengthMm * MM_TO_PT;
  const guideColor = rgb(0.65, 0.65, 0.7);
  const frontColor = rgb(0.09, 0.24, 0.49);
  const backColor = rgb(0.86, 0.15, 0.15);

  const frontPage = pdfDoc.addPage([paperWidthPt, paperHeightPt]);
  const marginLeftPt = layout.marginLeftMm * MM_TO_PT;
  const marginTopPt = layout.marginTopMm * MM_TO_PT;
  if (settings.showCuttingGuides) {
    drawCuttingGuides(
      frontPage,
      marginLeftPt,
      marginTopPt,
      cardWidthPt,
      cardHeightPt,
      cols,
      rows,
      guideLenPt,
      guideColor
    );
  }
  frontPage.drawText('FRONT - Duplex Alignment Test (Print at Actual Size / 100%, Long Edge)', {
    x: marginLeftPt,
    y: paperHeightPt - Math.max(12, marginTopPt - 14),
    size: 8,
    font,
    color: frontColor,
  });

  const backPage = pdfDoc.addPage([paperWidthPt, paperHeightPt]);
  const backLeftPt = layout.backMarginLeftMm * MM_TO_PT;
  const backTopPt = layout.backMarginTopMm * MM_TO_PT;
  if (settings.showCuttingGuides) {
    drawCuttingGuides(
      backPage,
      backLeftPt,
      backTopPt,
      cardWidthPt,
      cardHeightPt,
      cols,
      rows,
      guideLenPt,
      guideColor
    );
  }
  backPage.drawText(
    `BACK - Current Offset X=${layout.duplexOffsetXmM}mm Y=${layout.duplexOffsetYmM}mm (ADD the tick under front + to these)`,
    {
      x: backLeftPt,
      y: paperHeightPt - Math.max(12, backTopPt - 14),
      size: 8,
      font,
      color: backColor,
    }
  );

  const crossArmPt = 10 * MM_TO_PT;
  const rulerRangeMm = 5;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Front box + crisp center crosshair
      const fx = marginLeftPt + c * cardWidthPt;
      const fy = paperHeightPt - marginTopPt - (r + 1) * cardHeightPt;
      frontPage.drawRectangle({
        x: fx,
        y: fy,
        width: cardWidthPt,
        height: cardHeightPt,
        borderColor: frontColor,
        borderWidth: 0.75,
      });
      const fcx = fx + cardWidthPt / 2;
      const fcy = fy + cardHeightPt / 2;
      frontPage.drawLine({
        start: { x: fcx - crossArmPt, y: fcy },
        end: { x: fcx + crossArmPt, y: fcy },
        thickness: 0.8,
        color: frontColor,
      });
      frontPage.drawLine({
        start: { x: fcx, y: fcy - crossArmPt },
        end: { x: fcx, y: fcy + crossArmPt },
        thickness: 0.8,
        color: frontColor,
      });

      // Mirrored Back box + calibrated -5..+5 mm ruler ticks
      // Because tick dx on back corresponds to Duplex X Offset = dx (and dy to Duplex Y Offset = dy),
      // whichever back tick lands directly over the front '+' is the exact number to enter.
      const mirroredCol = cols - 1 - c;
      const bx = backLeftPt + mirroredCol * cardWidthPt;
      const by = paperHeightPt - backTopPt - (r + 1) * cardHeightPt;
      const box = computeBackCardPlacement(
        bx,
        by,
        cardWidthPt,
        cardHeightPt,
        layout.backScalePercent
      );
      backPage.drawRectangle({
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        borderColor: backColor,
        borderWidth: 0.75,
      });
      const bcx = bx + cardWidthPt / 2;
      const bcy = by + cardHeightPt / 2;
      const rulerSpanPt = rulerRangeMm * MM_TO_PT;
      backPage.drawLine({
        start: { x: bcx - rulerSpanPt, y: bcy },
        end: { x: bcx + rulerSpanPt, y: bcy },
        thickness: 0.5,
        color: backColor,
      });
      backPage.drawLine({
        start: { x: bcx, y: bcy - rulerSpanPt },
        end: { x: bcx, y: bcy + rulerSpanPt },
        thickness: 0.5,
        color: backColor,
      });

      for (let mm = -rulerRangeMm; mm <= rulerRangeMm; mm++) {
        const tickHalfPt = mm === 0 ? 3 * MM_TO_PT : mm % 2 === 0 ? 2 * MM_TO_PT : 1 * MM_TO_PT;
        const tx = bcx + mm * MM_TO_PT;
        backPage.drawLine({
          start: { x: tx, y: bcy - tickHalfPt },
          end: { x: tx, y: bcy + tickHalfPt },
          thickness: mm === 0 ? 0.9 : 0.5,
          color: backColor,
        });
        // +dy moves down on page (lower PDF y) matching backMarginTopMm += duplexOffsetYmM
        const ty = bcy - mm * MM_TO_PT;
        backPage.drawLine({
          start: { x: bcx - tickHalfPt, y: ty },
          end: { x: bcx + tickHalfPt, y: ty },
          thickness: mm === 0 ? 0.9 : 0.5,
          color: backColor,
        });
        if (mm !== 0 && mm % 2 === 0) {
          const lbl = mm > 0 ? `+${mm}` : `${mm}`;
          backPage.drawText(lbl, { x: tx - 3, y: bcy + 3.5 * MM_TO_PT, size: 5.5, font, color: backColor });
          backPage.drawText(lbl, { x: bcx + 3.5 * MM_TO_PT, y: ty - 2, size: 5.5, font, color: backColor });
        }
      }
    }
  }

  return await pdfDoc.save();
}

/**
 * Downloads the generated PDF bytes to the user's computer
 */
export function downloadPdf(bytes: Uint8Array, fileName: string = 'Student_Cards_A4.pdf') {
  const blob = new Blob([bytes as any], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
