// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearAllAppData, db, getSetting, setSetting } from '../../../db/database';
import type { Profile } from '../../../types/domain';
import type { SealImage } from '../../../utils/directorSeal';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

type PdfServiceMod = typeof import('../../../services/pdfService');
const generatePdfMock = vi.fn<PdfServiceMod['generateStudentCardsPdf']>(
  async () => new Uint8Array([37, 80, 68, 70])
);
const downloadPdfMock = vi.fn<PdfServiceMod['downloadPdf']>();

vi.mock('../../../services/pdfService', async (importOriginal) => {
  const actual = await importOriginal<PdfServiceMod>();
  return {
    ...actual,
    generateStudentCardsPdf: (
      ...args: Parameters<PdfServiceMod['generateStudentCardsPdf']>
    ) => generatePdfMock(...args),
    downloadPdf: (...args: Parameters<PdfServiceMod['downloadPdf']>) =>
      downloadPdfMock(...args),
  };
});

vi.mock('../../../components/card/StudentCardFront', () => ({
  StudentCardFront: ({
    student,
    hideStampOnCanvas,
    stampScale,
    stampOffsetXMm,
    stampOffsetYMm,
  }: any) => (
    <div
      data-testid="mock-card-front"
      data-student-id={student?.studentId ?? ''}
      data-hide-stamp={hideStampOnCanvas ? '1' : '0'}
      data-stamp-scale={stampScale ?? ''}
      data-stamp-ox={stampOffsetXMm ?? ''}
      data-stamp-oy={stampOffsetYMm ?? ''}
      style={{ width: 200, height: 286 }}
    />
  ),
}));

vi.mock('../../../components/card/StudentCardBack', () => ({
  StudentCardBack: ({ backScalePercent }: any) => (
    <div
      data-testid="mock-card-back"
      data-back-scale={backScalePercent ?? ''}
      style={{ width: 200, height: 286 }}
    />
  ),
}));

import { CardsView } from '../CardsView';

const PROFILE: Profile = {
  teacherName: 'លោកគ្រូ សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង',
  directorName: 'ជា សារ៉ា',
  academicYear: '2026-2027',
};

const STAMP: SealImage = {
  dataUrl: PNG,
  width: 100,
  height: 100,
};

describe('CardsView & CardPreviewModal director stamp resize/position', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearAllAppData();
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });
    await db.students.bulkAdd([
      {
        classId,
        order: 1,
        studentId: 'KD-001',
        nameKm: 'កែវ ម៉ាលី',
        gender: 'ស្រី',
        dateOfBirth: '15/04/2013',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        classId,
        order: 2,
        studentId: 'KD-002',
        nameKm: 'សុខ ដារ៉ា',
        gender: 'ប្រុស',
        dateOfBirth: '10/06/2013',
        status: 'active',
        createdAt: 2,
        updatedAt: 2,
      },
    ]);
    await setSetting('directorStamp', STAMP);
    await setSetting('cardShowDirectorStamp', true);
  });

  afterEach(async () => {
    cleanup();
    await clearAllAppData();
  });

  it('adjusts stamp scale & position via toolbar, drag/resize overlay, modal editor, persists to IndexedDB, and forwards to PDF export', async () => {
    render(<CardsView profile={PROFILE} />);

    // Toolbar and interactive overlay on Card #1 appear automatically when stamp is enabled
    const toolbar = await screen.findByTestId('cards-stamp-toolbar');
    expect(toolbar).toBeTruthy();

    const overlays = await screen.findAllByTestId('card-stamp-overlay');
    expect(overlays.length).toBe(1); // interactive overlay on Card #1 only; Card #2 uses canvas stamp

    const cards = screen.getAllByTestId('mock-card-front');
    expect(cards[0].getAttribute('data-hide-stamp')).toBe('1');
    expect(cards[1].getAttribute('data-hide-stamp')).toBe('0');

    // Zoom in and nudge via CardsView toolbar
    fireEvent.click(screen.getByTestId('cards-stamp-zoom-in'));
    await waitFor(async () => {
      expect(await getSetting<number>('cardDirectorStampScale')).toBeCloseTo(1.1, 3);
    });

    fireEvent.click(screen.getByTestId('cards-stamp-nudge-right'));
    fireEvent.click(screen.getByTestId('cards-stamp-nudge-up'));
    await waitFor(async () => {
      expect(await getSetting<number>('cardDirectorStampOffsetXMm')).toBeCloseTo(1, 3);
      expect(await getSetting<number>('cardDirectorStampOffsetYMm')).toBeCloseTo(-1, 3);
    });
    expect(screen.getByTestId('cards-stamp-scale-label').textContent).toContain('110%');

    // Open large card interactive editor via «សារ៉េលើកាតធំ»
    fireEvent.click(screen.getByTestId('cards-open-stamp-editor'));
    const modalToolbar = await screen.findByTestId('card-preview-stamp-toolbar');
    expect(modalToolbar).toBeTruthy();

    // Drag a corner handle in the modal to resize
    const modalHandles = screen.getAllByTestId('card-stamp-handle-se');
    const modalHandle = modalHandles[modalHandles.length - 1];
    fireEvent.pointerDown(modalHandle, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(modalHandle, { pointerId: 1, clientX: 148, clientY: 100 });
    fireEvent.pointerUp(modalHandle, { pointerId: 1, clientX: 148, clientY: 100 });

    await waitFor(async () => {
      expect(await getSetting<number>('cardDirectorStampScale')).toBeCloseTo(1.5, 2);
    });

    // Drag the stamp body in the modal to move it
    const modalOverlays = screen.getAllByTestId('card-stamp-overlay');
    const modalOverlay = modalOverlays[modalOverlays.length - 1];
    fireEvent.pointerDown(modalOverlay, { pointerId: 2, button: 0, clientX: 200, clientY: 200 });
    fireEvent.pointerMove(modalOverlay, { pointerId: 2, clientX: 220, clientY: 230 });
    fireEvent.pointerUp(modalOverlay, { pointerId: 2, clientX: 220, clientY: 230 });

    await waitFor(async () => {
      expect(await getSetting<number>('cardDirectorStampOffsetXMm')).toBeGreaterThan(1);
      expect(await getSetting<number>('cardDirectorStampOffsetYMm')).toBeGreaterThan(-1);
    });

    // Close modal and trigger PDF export -> should receive the updated transform
    fireEvent.click(screen.getByText('បិទ (Close)'));
    const exportBtn = screen.getByText(/បង្កើត A4 PDF/);
    fireEvent.click(exportBtn);

    await waitFor(() => expect(generatePdfMock).toHaveBeenCalledTimes(1));
    const lastCallArgs = generatePdfMock.mock.calls[0];
    expect(lastCallArgs[5]).toEqual(STAMP);
    expect(lastCallArgs[6]).toEqual({
      scale: await getSetting<number>('cardDirectorStampScale'),
      offsetXMm: await getSetting<number>('cardDirectorStampOffsetXMm'),
      offsetYMm: await getSetting<number>('cardDirectorStampOffsetYMm'),
    });

    // Reset back to defaults
    fireEvent.click(screen.getByTestId('cards-stamp-reset'));
    await waitFor(async () => {
      expect(await getSetting<number>('cardDirectorStampScale')).toBe(1);
      expect(await getSetting<number>('cardDirectorStampOffsetXMm')).toBe(0);
      expect(await getSetting<number>('cardDirectorStampOffsetYMm')).toBe(0);
    });
  }, 15000);

  it('lets the user shrink back-side scale via presets and forwards backScalePercent to preview and PDF export', async () => {
    render(<CardsView profile={PROFILE} />);
    await screen.findByTestId('cards-stamp-toolbar');

    // Switch to back side first and check default starts at 100%
    fireEvent.click(screen.getByText('ក្រោយ (Duplex)'));
    const defaultBackCards = await screen.findAllByTestId('mock-card-back');
    expect(defaultBackCards[0].getAttribute('data-back-scale')).toBe('100');

    // Open calibration panel («គម្លាត & បន្ទាត់កាត់») and switch to 92%
    fireEvent.click(screen.getByText('គម្លាត & បន្ទាត់កាត់'));
    const preset92 = await screen.findByTestId('back-scale-preset-92');
    fireEvent.click(preset92);

    const backCards = await screen.findAllByTestId('mock-card-back');
    expect(backCards[0].getAttribute('data-back-scale')).toBe('92');

    // Export PDF -> PrintSettings passed to generateStudentCardsPdf has backScalePercent: 92
    fireEvent.click(screen.getByText(/បង្កើត A4 PDF/));
    await waitFor(() => expect(generatePdfMock).toHaveBeenCalledTimes(1));
    expect(generatePdfMock.mock.calls[0][2].backScalePercent).toBe(92);

    // Reset back to default 100% cleanly for following tests
    fireEvent.click(screen.getByTestId('back-scale-preset-100'));
  }, 15000);
});
