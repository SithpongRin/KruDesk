// @vitest-environment jsdom
import { getMoeysEmblemUrl } from '../../utils/assets';
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { CERTIFICATE_TEACHER_NAME_OFFSET_X_MM, CertificateSheet } from '../CertificateSheet';
import { HonorRollSheet } from '../HonorRollSheet';
import { createDefaultSignOptions } from '../DocumentSignature';
import type { Profile, SchoolClass } from '../../types/domain';
import type { MonthlyResultRow } from '../../lib/monthlyResults';
import {
  certificateRankBorderSelection,
  documentBorderSelection,
  framePaddingMm,
  isDocumentBorderImage,
  measureFrameInset,
  resolveCertificateRankBorder,
  resolveDocumentBorder,
  type DocumentBorderImage,
} from '../../utils/documentBorder';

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
  teacherName: 'គ្រូ សាកល្បង',
  schoolName: 'អនុវិទ្យាល័យ សាកល្បង',
  directorName: 'នាយក សាកល្បង',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};
const row: MonthlyResultRow = {
  student: {
    id: 1,
    classId: 1,
    order: 1,
    studentId: 'T-01',
    nameKm: 'សិស្ស ទីមួយ',
    gender: 'ស្រី',
    dateOfBirth: '2014-01-01',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  },
  total: 90,
  average: 45,
  rank: 1,
  grade: 'A',
  passed: true,
  attendance: {
    present: 0,
    excused: 0,
    unexcused: 0,
    total: 0,
    sickCount: 0,
    takenDaysCount: 0,
  },
  note: '',
};
const border: DocumentBorderImage = {
  dataUrl: 'data:image/jpeg;base64,AAAA',
  width: 2400,
  height: 1644,
  fileName: 'kbach.jpg',
};
const signOptions = createDefaultSignOptions('2026-11');

describe('document border images', () => {
  it('validates stored border settings', () => {
    expect(isDocumentBorderImage(border)).toBe(true);
    expect(isDocumentBorderImage({ dataUrl: 'https://example.com/a.jpg', width: 1, height: 1 })).toBe(
      false
    );
    expect(isDocumentBorderImage(undefined)).toBe(false);
  });

  it('resolves built-in choices, defaults and uploads per document', () => {
    expect(resolveDocumentBorder('certificateBorder', undefined)?.dataUrl).toMatch(/frame-orange\.jpg$/);
    expect(resolveDocumentBorder('honorRollBorder', undefined)).toBeUndefined();
    expect(resolveDocumentBorder('honorRollNameBanner', undefined)?.dataUrl).toMatch(/name-plaque\.png$/);
    expect(resolveDocumentBorder('certificateBorder', border)).toBe(border);
    // A landscape frame on the portrait honor roll is turned, and its widths follow the turn.
    const blue = resolveDocumentBorder('honorRollBorder', { presetId: 'frame-blue' });
    expect(blue?.rotate).toBe(true);
    expect(blue?.inner?.top).toBeCloseTo(0.059);
    expect(blue?.inner?.right).toBeCloseTo(0.083);
    // The crest frame is offered for the certificate only.
    expect(documentBorderSelection('honorRollBorder', { presetId: 'frame-gold-crest' })).toBeNull();
    expect(documentBorderSelection('certificateBorder', { presetId: 'frame-gold-crest' })).toBe('frame-gold-crest');
    expect(documentBorderSelection('honorRollBorder', { presetId: null })).toBeNull();
  });

  it('keeps text clear of the frame: padding grows with the frame width', () => {
    const inner = { top: 0.146, right: 0.072, bottom: 0.164, left: 0.071 };
    const pad = framePaddingMm(inner, 297, 210, { top: 22, right: 30, bottom: 22, left: 30 });
    expect(pad.top).toBe(Math.ceil(0.146 * 210 + 4));
    expect(pad.bottom).toBe(Math.ceil(0.164 * 210 + 4));
    expect(pad.left).toBe(30);
  });

  it('measures the frame width of an image', () => {
    const W = 100;
    const H = 80;
    const data = new Uint8ClampedArray(W * H * 4).fill(255);
    // 10 px dark band on the left/right, 8 px on top/bottom
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (x < 10 || x >= W - 10 || y < 8 || y >= H - 8) {
          const o = (y * W + x) * 4;
          data[o] = data[o + 1] = data[o + 2] = 0;
        }
      }
    }
    const inset = measureFrameInset({ data, width: W, height: H } as ImageData);
    expect(inset.left).toBeCloseTo(0.1, 1);
    expect(inset.right).toBeCloseTo(0.1, 1);
    expect(inset.top).toBeCloseTo(0.1, 1);
    expect(inset.bottom).toBeCloseTo(0.1, 1);
  });

  it('certificate uses the chosen frame image instead of the built-in frame', () => {
    const { container } = render(
      <CertificateSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={[row]}
        signOptions={signOptions}
        borderImage={border}
      />
    );
    const page = container.querySelector('[data-print-page]') as HTMLElement;
    expect(page.querySelector(`img[src="${border.dataUrl}"]`)).not.toBeNull();
    expect(page.querySelector(':scope > svg')).toBeNull();
    expect(page.style.padding).toBe('22mm 30mm');
  });

  it('without chosen images: certificate uses the default kbach frame, honor roll the gold plaque', () => {
    const cert = render(
      <CertificateSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={[row]}
        signOptions={signOptions}
      />
    );
    expect(
      cert.container.querySelector('img[src$="images/frames/frame-orange.jpg"]')
    ).not.toBeNull();
    const roll = render(
      <HonorRollSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={[row]}
        signOptions={signOptions}
      />
    );
    expect(roll.container.querySelector('img[src$="images/frames/name-plaque.png"]')).not.toBeNull();
  });

  it('certificate renders a different frame per rank (1, 2, 3) and falls back to the shared frame when unset', () => {
    const rank1Frame = resolveCertificateRankBorder({ presetId: 'frame-gold-crest' });
    const rank2Frame = resolveCertificateRankBorder({ presetId: 'frame-blue' });
    expect(rank1Frame?.dataUrl).toMatch(/frame-gold-crest\.jpg$/);
    expect(rank2Frame?.dataUrl).toMatch(/frame-blue\.jpg$/);
    expect(resolveCertificateRankBorder(undefined)).toBeUndefined();
    expect(certificateRankBorderSelection(undefined)).toBe('inherit');
    expect(certificateRankBorderSelection({ presetId: 'frame-blue' })).toBe('frame-blue');

    const row2: MonthlyResultRow = { ...row, student: { ...row.student, id: 2, nameKm: 'សិស្ស ទីពីរ' }, rank: 2 };
    const row3: MonthlyResultRow = { ...row, student: { ...row.student, id: 3, nameKm: 'សិស្ស ទីបី' }, rank: 3 };
    const { container } = render(
      <CertificateSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={[row, row2, row3]}
        signOptions={signOptions}
        borderImage={resolveDocumentBorder('certificateBorder', { presetId: 'frame-orange' })}
        borderImagesByRank={{ 1: rank1Frame, 2: rank2Frame }}
      />
    );
    const pages = container.querySelectorAll('[data-print-page]');
    expect(pages).toHaveLength(3);
    expect(pages[0]?.querySelector('img[src$="images/frames/frame-gold-crest.jpg"]')).not.toBeNull();
    expect(pages[1]?.querySelector('img[src$="images/frames/frame-blue.jpg"]')).not.toBeNull();
    // Rank 3 has no override -> falls back to shared frame-orange
    expect(pages[2]?.querySelector('img[src$="images/frames/frame-orange.jpg"]')).not.toBeNull();
  });

  it('certificate ranks 1–5: rank 1 is ប័ណ្ណសរសើរ, ranks 2–5 are លិខិតសរសើរ, each rank has its own frame', () => {
    const frames = {
      1: resolveCertificateRankBorder({ presetId: 'frame-gold-crest' }),
      4: resolveCertificateRankBorder({ presetId: 'frame-blue' }),
      5: resolveCertificateRankBorder({ presetId: 'frame-orange' }),
    };
    const items = [1, 2, 3, 4, 5].map(
      (rank): MonthlyResultRow => ({ ...row, student: { ...row.student, id: rank }, rank })
    );
    const { container } = render(
      <CertificateSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={items}
        signOptions={signOptions}
        borderImagesByRank={frames}
      />
    );
    const pages = container.querySelectorAll('[data-print-page]');
    expect(pages).toHaveLength(5);
    const titles = Array.from(pages).map((p) => p.querySelector('h2')?.textContent?.trim());
    expect(titles).toEqual([
      'ប័ណ្ណសរសើរ',
      'លិខិតសរសើរ',
      'លិខិតសរសើរ',
      'លិខិតសរសើរ',
      'លិខិតសរសើរ',
    ]);
    expect(pages[3]?.querySelector('img[src$="images/frames/frame-blue.jpg"]')).not.toBeNull();
    expect(pages[4]?.querySelector('img[src$="images/frames/frame-orange.jpg"]')).not.toBeNull();
  });

  it('certificate shows the MOEYS emblem above the ministry/school block', () => {
    const { container } = render(
      <CertificateSheet cls={cls} profile={profile} month="2026-11" items={[row]} signOptions={signOptions} />
    );
    const img = container.querySelector('img[data-moeys-emblem]') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe(getMoeysEmblemUrl());
    expect(img.parentElement?.textContent).toContain(profile.schoolName);
  });

  it('honor roll keeps the built-in frame without an image and shows the month only', () => {
    const { container } = render(
      <HonorRollSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={[row]}
        signOptions={signOptions}
      />
    );
    const page = container.querySelector('[data-print-page]') as HTMLElement;
    expect(page.querySelector(':scope > svg')).not.toBeNull();
    expect(page.querySelector('h2')?.textContent?.trim()).toBe(
      'តារាងកិត្តិយសប្រចាំខែ វិច្ឆិកា'
    );
  });
});

describe('certificate grade letters (L26)', () => {
  const renderGrade = (grade: 'A' | 'B' | 'C', gradeWords?: Record<string, string>) =>
    render(
      <CertificateSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={[{ ...row, grade }]}
        signOptions={signOptions}
        gradeWords={gradeWords}
      />
    ).container.textContent ?? '';

  it('shows the letter by default and for the old saved Khmer defaults', () => {
    expect(renderGrade('A').replace(/\s+/g, ' ')).toContain('និទ្ទេស A');
    expect(renderGrade('B').replace(/\s+/g, ' ')).toContain('និទ្ទេស B');
    expect(renderGrade('C').replace(/\s+/g, ' ')).toContain('និទ្ទេស C');
    const old = { A: 'ល្អប្រសើរ', B: 'ល្អណាស់', C: 'ល្អ', D: 'ល្អបង្គួរ', E: 'មធ្យម', F: 'ខ្សោយ' };
    expect(renderGrade('B', old)).toContain('និទ្ទេស B');
    expect(renderGrade('B', old)).not.toContain('ល្អណាស់');
  });

  it('keeps a word the teacher really customized', () => {
    expect(renderGrade('A', { A: 'ឆ្នើម' })).toContain('ឆ្នើម');
  });

  it('shifts only the teacher name right across all certificate frames (L95)', () => {
    const frames = {
      1: resolveCertificateRankBorder({ presetId: 'frame-gold-crest' }),
      4: resolveCertificateRankBorder({ presetId: 'frame-blue' }),
    };
    const items = [1, 4].map(
      (rank): MonthlyResultRow => ({ ...row, student: { ...row.student, id: rank }, rank })
    );
    const { container } = render(
      <CertificateSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        items={items}
        signOptions={signOptions}
        borderImagesByRank={frames}
      />
    );
    expect(CERTIFICATE_TEACHER_NAME_OFFSET_X_MM).toBe(14);
    const pages = Array.from(container.querySelectorAll('[data-print-page]')) as HTMLElement[];
    expect(pages).toHaveLength(2);
    for (const page of pages) {
      const nameEl = page.querySelector('[data-teacher-name]') as HTMLElement;
      expect(nameEl).toBeTruthy();
      expect(nameEl.textContent).toBe(profile.teacherName);
      expect(nameEl.style.left).toBe(`${CERTIFICATE_TEACHER_NAME_OFFSET_X_MM}mm`);
      expect(nameEl.style.whiteSpace).toBe('nowrap');
      const teacherCol = nameEl.parentElement as HTMLElement;
      const titleEl = Array.from(teacherCol.children).find((el) =>
        el.textContent?.includes('គ្រូទទួលបន្ទុកថ្នាក់')
      ) as HTMLElement;
      expect(titleEl).toBeTruthy();
      expect(titleEl.style.left).toBe('');
    }
  });
});
