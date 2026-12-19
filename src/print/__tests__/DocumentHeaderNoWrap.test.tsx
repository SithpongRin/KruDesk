// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { DocumentHeader } from '../DocumentHeader';
import type { Profile } from '../../types/domain';

const profile: Profile = { teacherName: 'ក', schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង', directorName: 'ខ', province: 'កណ្ដាល', academicYear: '2026-2027' };

describe('DocumentHeader office/school lines', () => {
  afterEach(cleanup);
  it.each([true, false])('keeps each line on one line (emblem=%s)', (showEmblem) => {
    const { container } = render(<DocumentHeader profile={profile} showEmblem={showEmblem} />);
    const lines = Array.from(container.querySelectorAll<HTMLElement>('[data-oneline]'));
    expect(lines.length).toBe(2);
    for (const l of lines) expect(l.style.whiteSpace).toBe('nowrap');
    expect(lines[0].textContent).toBe('មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកណ្ដាល');
    expect(lines[1].textContent).toBe(profile.schoolName);
  });
});
