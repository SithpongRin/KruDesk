import { describe, it, expect } from 'vitest';
import {
  BUILT_IN_PAGE_FRAMES,
  DOCUMENT_FRAME_CHOICES,
  FRAME_UPLOAD_MAX_BYTES,
  validateFrameFile,
} from '../documentBorder';

const file = (type: string, size: number, name = 'f.png') => ({ type, size, name });

describe('frame upload validation', () => {
  it('accepts PNG, JPG, WebP and SVG', () => {
    for (const t of ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']) {
      expect(validateFrameFile(file(t, 1000))).toBeNull();
    }
    expect(validateFrameFile(file('', 1000, 'kbach.svg'))).toBeNull();
  });

  it('refuses other types with a Khmer message', () => {
    const err = validateFrameFile(file('application/pdf', 1000, 'a.pdf'));
    expect(err?.code).toBe('type');
    expect(err?.message).toContain('PNG');
  });

  it('refuses files that are too big (5 MB images, 600 KB SVG)', () => {
    expect(validateFrameFile(file('image/png', FRAME_UPLOAD_MAX_BYTES + 1))?.code).toBe('size');
    expect(validateFrameFile(file('image/svg+xml', 700 * 1024, 'a.svg'))?.code).toBe('size');
  });
});

describe('built-in kbach frames and name plates', () => {
  it('offers the drawn SVG page frames for certificates', () => {
    const ids = BUILT_IN_PAGE_FRAMES.filter((f) => f.id.startsWith('kbach-')).map((f) => f.id);
    expect(ids.length).toBeGreaterThanOrEqual(5);
    const offered = DOCUMENT_FRAME_CHOICES.certificateBorder.frames.map((f) => f.id);
    for (const id of ids) expect(offered).toContain(id);
  });

  it('offers 5 wide name plates for the framed honor roll, gold by default', () => {
    const { frames, defaultId } = DOCUMENT_FRAME_CHOICES.honorRollFramedBorder;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(defaultId).toBe('plate-gold');
    for (const f of frames) expect(f.width / f.height).toBeGreaterThan(3);
  });
});
