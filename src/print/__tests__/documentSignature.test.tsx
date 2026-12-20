// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import {
  APPROVER_LINE,
  BLANK_LUNAR_LINE,
  DIRECTOR_TITLE,
  DocumentSignature,
  TEACHER_TITLE,
  estimateSignatureBlockHeightMm,
  formatDocumentGregorianDate,
} from '../DocumentSignature';
import { toKhmerNumerals } from '../../utils/khmerNumerals';
import type { Profile } from '../../types/domain';

const profile: Profile = {
  teacherName: 'គ្រូ សាកល្បង',
  schoolName: 'អនុវិទ្យាល័យ សាកល្បង',
  directorName: 'នាយក សាកល្បង',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

describe('DocumentSignature (teacher layout 2026-11-20)', () => {
  it('formats the Gregorian line with blank day/month by default and the place first', () => {
    const year = toKhmerNumerals(new Date().getFullYear());
    expect(formatDocumentGregorianDate('ដំណាក់ព្រីង', '')).toBe(
      `ដំណាក់ព្រីង ថ្ងៃទី...........ខែ.........ឆ្នាំ ${year}`
    );
    expect(formatDocumentGregorianDate('', '2026-11-20')).toBe('ថ្ងៃទី ២០ ខែ វិច្ឆិកា ឆ្នាំ ២០២៦');
  });

  it('puts dates over the teacher only, approver titles without dates or director name', () => {
    const { container } = render(
      <DocumentSignature
        profile={profile}
        signOptions={{
          month: '2026-11',
          lunarDate: 'ថ្ងៃ.............ខែ...............ឆ្នាំ មមែ អដ្ឋស័ក ព.ស. ២៥៧០',
          place: 'ដំណាក់ព្រីង',
          gregorianDate: '',
        }}
      />
    );
    const [left, , right] = Array.from(container.firstElementChild!.children) as HTMLElement[];

    // Left: the hidden date lines only keep the titles level; visible text is the two titles,
    // plus an always-rendered director signing space (`data-director-seal-anchor`) underneath.
    const hidden = left.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(hidden.className).toContain('invisible');
    const anchor = left.querySelector('[data-director-seal-anchor]') as HTMLElement;
    expect(anchor).toBeTruthy();
    expect(anchor.style.height).toBe('20mm');
    const leftVisible = Array.from(left.children)
      .filter((el) => el !== hidden && el !== anchor)
      .map((el) => el.textContent);
    expect(leftVisible).toEqual([APPROVER_LINE, DIRECTOR_TITLE]);
    expect(container.textContent).not.toContain(profile.directorName);

    // Right: lunar line, place + date, title, signing space (default 20mm), teacher's name.
    expect(right.textContent).toContain('ឆ្នាំ មមែ អដ្ឋស័ក ព.ស. ២៥៧០');
    expect(right.textContent).toContain('ដំណាក់ព្រីង ថ្ងៃទី...........ខែ.........ឆ្នាំ');
    expect(right.textContent).toContain(TEACHER_TITLE);
    expect(right.lastElementChild?.textContent).toBe(profile.teacherName);
  });

  it('director-only block (certificate) keeps the dates, title and name', () => {
    const { container } = render(
      <DocumentSignature
        profile={profile}
        showTeacher={false}
        signOptions={{ month: '2026-11', lunarDate: '', place: '', gregorianDate: '' }}
      />
    );
    expect(container.textContent).toContain(BLANK_LUNAR_LINE);
    expect(container.textContent).toContain(DIRECTOR_TITLE);
    expect(container.textContent).toContain(profile.directorName);
    expect(container.textContent).not.toContain(TEACHER_TITLE);
  });

  it('prints the director stamp and signature only when they are in the sign options', () => {
    const seal = { dataUrl: 'data:image/png;base64,AAAA', width: 10, height: 10 };
    const base = { month: '2026-11', lunarDate: '', place: '', gregorianDate: '' };
    const without = render(<DocumentSignature profile={profile} signOptions={base} />);
    expect(without.container.querySelectorAll('img')).toHaveLength(0);

    const withSeal = render(
      <DocumentSignature
        profile={profile}
        signOptions={{ ...base, directorStamp: seal, directorSignature: seal }}
      />
    );
    const left = withSeal.container.firstElementChild!.children[0] as HTMLElement;
    const right = withSeal.container.firstElementChild!.children[2] as HTMLElement;
    expect(left.querySelectorAll('img')).toHaveLength(2);
    expect(right.querySelectorAll('img')).toHaveLength(0);

    const withTeacher = render(
      <DocumentSignature profile={profile} signOptions={{ ...base, teacherSignature: seal }} />
    );
    const teacherBlock = withTeacher.container.firstElementChild!.children[2] as HTMLElement;
    expect(teacherBlock.querySelectorAll('img')).toHaveLength(1);
    expect(teacherBlock.lastElementChild?.textContent).toBe(profile.teacherName);
  });

  it('never draws the stamp smaller than on the school sheets', () => {
    const seal = { dataUrl: 'data:image/png;base64,AAAA', width: 10, height: 10 };
    const base = { month: '2026-11', lunarDate: '', place: '', gregorianDate: '' };
    const heightOf = (opts: object, gapMm: number) => {
      const r = render(
        <DocumentSignature profile={profile} signOptions={{ ...base, ...opts }} gapMm={gapMm} />
      );
      const img = r.container.querySelector('img') as HTMLImageElement;
      return parseFloat(img.style.height);
    };
    // small signing gap (report cards): still ≥ 34 mm for stamp+signature, ≥ 30 mm for a stamp
    expect(heightOf({ directorStamp: seal }, 10)).toBeGreaterThanOrEqual(34);
    expect(heightOf({ directorStamp: seal, directorSignature: seal }, 10)).toBeGreaterThanOrEqual(30);
  });

  it('scales and nudges the director stamp when stampScale / offsets are set, and respects ptMm', () => {
    const seal = { dataUrl: 'data:image/png;base64,AAAA', width: 100, height: 100 };
    const base = { month: '2026-11', lunarDate: '', place: '', gregorianDate: '' };
    const baseRender = render(
      <DocumentSignature profile={profile} signOptions={{ ...base, directorStamp: seal }} gapMm={20} ptMm={0.5} />
    );
    const root = baseRender.container.firstElementChild as HTMLElement;
    expect(root.style.paddingTop).toBe('0.5mm');
    const baseImg = baseRender.container.querySelector('[data-director-seal]') as HTMLImageElement;
    const baseH = parseFloat(baseImg.style.height);

    const enlarged = render(
      <DocumentSignature
        profile={profile}
        signOptions={{
          ...base,
          directorStamp: seal,
          stampScale: 1.5,
          stampOffsetXMm: 4,
          stampOffsetYMm: -3,
        }}
        gapMm={20}
      />
    );
    const bigImg = enlarged.container.querySelector('[data-director-seal]') as HTMLImageElement;
    expect(parseFloat(bigImg.style.height)).toBeCloseTo(baseH * 1.5, 2);
    expect(bigImg.style.left).toContain('calc(50% +');
    const bigAnchor = enlarged.container.querySelector('[data-director-seal-anchor]') as HTMLElement;
    expect(bigAnchor.dataset.stampOffsetX).toBe('4');
    expect(bigAnchor.dataset.stampOffsetY).toBe('-3');

    // Clamp extreme scale values safely within [0.4, 2.2]
    const clampedHigh = render(
      <DocumentSignature
        profile={profile}
        signOptions={{ ...base, directorStamp: seal, stampScale: 9 }}
        gapMm={20}
      />
    );
    const maxImg = clampedHigh.container.querySelector('[data-director-seal]') as HTMLImageElement;
    expect(parseFloat(maxImg.style.height)).toBeCloseTo(baseH * 2.2, 2);
  });

  it('always marks the teacher signing space as an anchor, without an image when none is ticked', () => {
    const base = { month: '2026-11', lunarDate: '', place: '', gregorianDate: '' };
    const { container } = render(
      <DocumentSignature profile={profile} signOptions={base} gapMm={16} fontSizePt={10} />
    );
    const anchors = container.querySelectorAll('[data-teacher-sign-anchor]');
    expect(anchors).toHaveLength(1);
    const anchor = anchors[0] as HTMLElement;
    expect(anchor.dataset.gapMm).toBe('16');
    expect(anchor.dataset.fontPt).toBe('10');
    expect(anchor.dataset.hasTeacherSig).toBe('0');
    expect(anchor.dataset.teacherScale).toBe('1');
    expect(anchor.dataset.teacherOffsetX).toBe('0');
    expect(anchor.dataset.teacherOffsetY).toBe('0');
    expect(container.querySelector('[data-teacher-signature]')).toBeNull();
    // The teacher's space is not the director's.
    expect(anchor.hasAttribute('data-director-seal-anchor')).toBe(false);

    // Director-only certificate block has no teacher space.
    const certificate = render(
      <DocumentSignature profile={profile} showTeacher={false} signOptions={base} />
    );
    expect(certificate.container.querySelector('[data-teacher-sign-anchor]')).toBeNull();
  });

  it('sizes, scales and nudges the teacher signature with computeSignatureBox', () => {
    const sig = { dataUrl: 'data:image/png;base64,AAAA', width: 200, height: 100 };
    const base = { month: '2026-11', lunarDate: '', place: '', gregorianDate: '' };
    const plain = render(
      <DocumentSignature profile={profile} signOptions={{ ...base, teacherSignature: sig }} gapMm={20} />
    );
    const img = plain.container.querySelector('[data-teacher-signature]') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(parseFloat(img.style.height)).toBeCloseTo(18, 4);
    expect(parseFloat(img.style.width)).toBeCloseTo(36, 4);
    expect(parseFloat(img.style.top)).toBeCloseTo(1, 4);
    expect(img.style.left).toBe('50%');
    expect(img.style.transform).toBe('translateX(-50%)');
    expect(img.style.opacity).toBe('1');
    const anchor = img.closest('[data-teacher-sign-anchor]') as HTMLElement;
    expect(anchor.dataset.hasTeacherSig).toBe('1');

    const moved = render(
      <DocumentSignature
        profile={profile}
        signOptions={{
          ...base,
          teacherSignature: sig,
          teacherSignatureScale: 1.5,
          teacherSignatureOffsetXMm: 4,
          teacherSignatureOffsetYMm: -3,
        }}
        gapMm={20}
      />
    );
    const movedImg = moved.container.querySelector('[data-teacher-signature]') as HTMLImageElement;
    expect(parseFloat(movedImg.style.height)).toBeCloseTo(27, 4);
    // JSDOM normalises calc(50% + 4mm) to px: 4mm = 15.118px
    expect(movedImg.style.left).toContain('calc(50% +');
    expect(parseFloat(movedImg.style.left.replace('calc(50% + ', ''))).toBeCloseTo((4 * 96) / 25.4, 3);
    // centre stays at gap/2, then 3 mm up
    expect(parseFloat(movedImg.style.top)).toBeCloseTo(10 - 13.5 - 3, 4);
    const movedAnchor = moved.container.querySelector('[data-teacher-sign-anchor]') as HTMLElement;
    expect(movedAnchor.dataset.teacherScale).toBe('1.5');
    expect(movedAnchor.dataset.teacherOffsetX).toBe('4');
    expect(movedAnchor.dataset.teacherOffsetY).toBe('-3');
  });

  it('never marks the director signature as the teacher signature', () => {
    const seal = { dataUrl: 'data:image/png;base64,AAAA', width: 10, height: 10 };
    const base = { month: '2026-11', lunarDate: '', place: '', gregorianDate: '' };
    const { container } = render(
      <DocumentSignature
        profile={profile}
        signOptions={{ ...base, directorStamp: seal, directorSignature: seal }}
      />
    );
    expect(container.querySelector('[data-teacher-signature]')).toBeNull();
    const directorAnchor = container.querySelector('[data-director-seal-anchor]') as HTMLElement;
    expect(directorAnchor.querySelectorAll('img')).toHaveLength(2);
  });

  it('layers the director stamp behind text with mix-blend-mode: multiply in both teacher and director-only modes', () => {
    const seal = { dataUrl: 'data:image/png;base64,AAAA', width: 100, height: 100 };
    const base = { month: '2026-11', lunarDate: '', place: 'ភ្នំពេញ', gregorianDate: '2026-12-06' };

    const withTeacher = render(
      <DocumentSignature profile={profile} signOptions={{ ...base, directorStamp: seal }} />
    );
    const stampImg = withTeacher.container.querySelector('[data-director-seal]') as HTMLImageElement;
    expect(stampImg.style.mixBlendMode).toBe('multiply');
    expect(stampImg.style.zIndex).toBe('0');
    const directorTitle = Array.from(
      withTeacher.container.querySelectorAll<HTMLElement>('div')
    ).find((el) => el.textContent === DIRECTOR_TITLE);
    expect(directorTitle?.style.zIndex).toBe('1');

    const directorOnly = render(
      <DocumentSignature
        profile={profile}
        showTeacher={false}
        signOptions={{ ...base, directorStamp: seal }}
      />
    );
    const certStamp = directorOnly.container.querySelector('[data-director-seal]') as HTMLImageElement;
    expect(certStamp.style.mixBlendMode).toBe('multiply');
    expect(certStamp.style.zIndex).toBe('0');
    const directorName = Array.from(
      directorOnly.container.querySelectorAll<HTMLElement>('div')
    ).find((el) => el.textContent === profile.directorName);
    expect(directorName?.style.zIndex).toBe('1');
  });

  it('supports teacherName override (dotted blank when empty) and hideTeacherSignature', () => {
    const seal = { dataUrl: 'data:image/png;base64,AAAA', width: 20, height: 10 };
    const base = { month: '2026-12', lunarDate: '', place: 'ភ្នំពេញ', gregorianDate: '2026-12-06' };
    const { container } = render(
      <DocumentSignature
        profile={profile}
        teacherTitle="គ្រូមុខវិជ្ជា"
        teacherName=""
        hideTeacherSignature
        signOptions={{ ...base, directorStamp: seal, teacherSignature: seal }}
      />
    );
    expect(container.textContent).toContain('គ្រូមុខវិជ្ជា');
    expect(container.textContent).toContain('ឈ្មោះ…………………');
    expect(container.textContent).not.toContain(profile.teacherName);
    expect(container.querySelector('[data-teacher-signature]')).toBeNull();
    expect(container.querySelector('[data-teacher-sign-anchor]')).toBeNull();
    expect(container.querySelector('[data-director-seal-anchor]')).toBeTruthy();
    expect(container.querySelector('[data-director-seal]')).toBeTruthy();
  });

  it('supports optional dateFontPt for larger date lines without changing default behavior', () => {
    const baseOpts = { month: '2026-12', lunarDate: 'ថ្ងៃសុក្រ', place: 'ដំណាក់ព្រីង', gregorianDate: '2026-12-06' };
    const { container } = render(
      <DocumentSignature
        profile={profile}
        fontSizePt={7.8}
        dateFontPt={10}
        gapMm={14}
        signOptions={baseOpts}
      />
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.fontSize).toBe('7.8pt');
    const [, , right] = Array.from(root.children) as HTMLElement[];
    const dateDivs = Array.from(right.children).slice(0, 2) as HTMLElement[];
    expect(dateDivs.map((el) => el.style.fontSize)).toEqual(['10pt', '10pt']);

    const defaultH = estimateSignatureBlockHeightMm({ gapMm: 14, fontSizePt: 7.8, ptMm: 0.8 });
    const largerH = estimateSignatureBlockHeightMm({ gapMm: 14, fontSizePt: 7.8, dateFontPt: 10, ptMm: 0.8 });
    expect(largerH).toBeGreaterThan(defaultH);
    expect(
      estimateSignatureBlockHeightMm({ gapMm: 14, fontSizePt: 7.8, dateFontPt: 7.8, ptMm: 0.8 })
    ).toBeCloseTo(defaultH, 5);
  });

  it('shifts only the teacher name horizontally when teacherNameOffsetXMm is provided and keeps it on one line', () => {
    const baseOpts = { month: '2026-12', lunarDate: 'ថ្ងៃសុក្រ', place: 'ដំណាក់ព្រីង', gregorianDate: '' };
    const { container } = render(
      <DocumentSignature profile={profile} signOptions={baseOpts} teacherNameOffsetXMm={14} />
    );
    const root = container.firstElementChild as HTMLElement;
    const [left, , right] = Array.from(root.children) as HTMLElement[];
    const nameEl = right.querySelector('[data-teacher-name]') as HTMLElement;
    expect(nameEl).toBeTruthy();
    expect(nameEl.textContent).toBe(profile.teacherName);
    expect(nameEl.style.left).toBe('14mm');
    expect(nameEl.style.whiteSpace).toBe('nowrap');

    // Date lines, teacher title, and approver side stay unshifted.
    const dateAndTitle = Array.from(right.children).slice(0, 3) as HTMLElement[];
    for (const el of dateAndTitle) {
      expect(el.style.left).toBe('');
    }
    expect(left.style.left).toBe('');
  });

  it('keeps a normal short teacher name at full 12pt even when shifted right and block scrollWidth equals clientWidth', () => {
    const clientWidthSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(438); // ~116mm column
    const scrollWidthSpy = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockReturnValue(438); // real browser block div: scrollWidth >= clientWidth even for short text
    const spanRectSpy = vi
      .spyOn(HTMLSpanElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ width: 120, height: 20, top: 0, left: 0, right: 120, bottom: 20, x: 0, y: 0, toJSON: () => ({}) });
    try {
      const shortProfile: Profile = {
        ...profile,
        teacherName: 'រិន សិទ្ធពង្ស',
      };
      const baseOpts = { month: '2026-12', lunarDate: 'ថ្ងៃសុក្រ', place: 'ដំណាក់ព្រីង', gregorianDate: '' };
      const { container } = render(
        <DocumentSignature
          profile={shortProfile}
          signOptions={baseOpts}
          fontSizePt={12}
          teacherNameOffsetXMm={14}
        />
      );
      const nameEl = container.querySelector('[data-teacher-name]') as HTMLElement;
      expect(nameEl.style.whiteSpace).toBe('nowrap');
      expect(nameEl.style.left).toBe('14mm');
      expect(nameEl.style.fontSize).toBe('');
    } finally {
      clientWidthSpy.mockRestore();
      scrollWidthSpy.mockRestore();
      spanRectSpy.mockRestore();
    }
  });

  it('shifts a long teacher name back left instead of shrinking its font size', () => {
    const clientWidthSpy = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(438); // ~116mm
    const scrollWidthSpy = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockReturnValue(438);
    const spanRectSpy = vi
      .spyOn(HTMLSpanElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ width: 420, height: 20, top: 0, left: 0, right: 420, bottom: 20, x: 0, y: 0, toJSON: () => ({}) }); // leaves only (438-420)/2 = 9px (~2.38mm) right shift
    try {
      const longProfile: Profile = {
        ...profile,
        teacherName: 'សាស្ត្រាចារ្យបណ្ឌិត រិន សិទ្ធពង្ស មហាវិទ្យាល័យ',
      };
      const baseOpts = { month: '2026-12', lunarDate: 'ថ្ងៃសុក្រ', place: 'ដំណាក់ព្រីង', gregorianDate: '' };
      const { container } = render(
        <DocumentSignature
          profile={longProfile}
          signOptions={baseOpts}
          fontSizePt={12}
          teacherNameOffsetXMm={14}
        />
      );
      const nameEl = container.querySelector('[data-teacher-name]') as HTMLElement;
      expect(nameEl.style.whiteSpace).toBe('nowrap');
      expect(nameEl.style.fontSize).toBe('');
      const leftMm = parseFloat(nameEl.style.left);
      expect(leftMm).toBeLessThan(14);
      expect(leftMm).toBeCloseTo(2.38, 1);
    } finally {
      clientWidthSpy.mockRestore();
      scrollWidthSpy.mockRestore();
      spanRectSpy.mockRestore();
    }
  });
});
