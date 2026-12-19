import { describe, it, expect } from 'vitest';
import {
  DUTY_ROLE_SUGGESTIONS,
  addDutyEntry,
  applyRoleSuggestion,
  normalizeDutyRoster,
  remapDutyRosterStudentIds,
  removeDutyEntry,
  updateDutyEntry,
} from '../dutyRoster';

describe('dutyRoster lib', () => {
  it('offers the five common roles', () => {
    expect(DUTY_ROLE_SUGGESTIONS.map((s) => s.role)).toEqual([
      'ប្រធាន',
      'អនុប្រធានទី១',
      'អនុប្រធានទី២',
      'ហិរញ្ញឹក',
      'ប្រធានផ្នែកអនាម័យ',
    ]);
  });

  it('adds, updates and removes rows', () => {
    let rows = addDutyEntry([], 3);
    rows = addDutyEntry(rows);
    expect(rows).toHaveLength(2);
    rows = updateDutyEntry(rows, 1, { studentId: 5, role: 'x' });
    expect(rows[1]).toMatchObject({ studentId: 5, role: 'x' });
    rows = removeDutyEntry(rows, 0);
    expect(rows).toEqual([{ studentId: 5, role: 'x', duty: '' }]);
  });

  it('fills the duty from a suggested role only when the duty is empty', () => {
    const rows = [
      { studentId: 1, role: '', duty: '' },
      { studentId: 2, role: '', duty: 'ការងារខ្ញុំ' },
    ];
    expect(applyRoleSuggestion(rows, 0, 'ប្រធាន')[0].duty).toBe(DUTY_ROLE_SUGGESTIONS[0].duty);
    expect(applyRoleSuggestion(rows, 1, 'ប្រធាន')[1].duty).toBe('ការងារខ្ញុំ');
    expect(applyRoleSuggestion(rows, 0, 'ផ្សេង')[0]).toMatchObject({ role: 'ផ្សេង', duty: '' });
  });

  it('empties rows whose student left the class', () => {
    const out = normalizeDutyRoster([{ studentId: 9, role: 'a', duty: 'b' }], [1, 2]);
    expect(out).toEqual([{ studentId: null, role: 'a', duty: 'b' }]);
    expect(normalizeDutyRoster(undefined, [1])).toEqual([]);
  });

  it('remaps student ids for backup restore', () => {
    const out = remapDutyRosterStudentIds(
      [{ studentId: 1, role: '', duty: '' }, { studentId: null, role: '', duty: '' }],
      new Map([[1, 10]])
    );
    expect(out.map((e) => e.studentId)).toEqual([10, null]);
  });

  it('never keeps the same student in two rows', () => {
    const rows = [
      { studentId: 1, role: '', duty: '' },
      { studentId: null, role: '', duty: '' },
    ];
    // picking a student already used in another row is refused
    expect(updateDutyEntry(rows, 1, { studentId: 1 })).toEqual(rows);
    // their own row can keep them, other students are fine, clearing frees them
    expect(updateDutyEntry(rows, 0, { studentId: 1 })[0].studentId).toBe(1);
    expect(updateDutyEntry(rows, 1, { studentId: 2 })[1].studentId).toBe(2);
    const cleared = updateDutyEntry(rows, 0, { studentId: null });
    expect(updateDutyEntry(cleared, 1, { studentId: 1 })[1].studentId).toBe(1);
    // old data with repeats: later repeats become empty rows
    const dup = [1, 1, 2, 1].map((studentId) => ({ studentId, role: 'ក', duty: '' }));
    expect(normalizeDutyRoster(dup, [1, 2]).map((e) => e.studentId)).toEqual([1, null, 2, null]);
  });
});

import { DUTY_SYMBOL_CODES, convertDutyCodes, toggleDutyBullet, continueDutyBulletOnEnter, parseDutyLine } from '../dutyRoster';

describe('duty bullets', () => {
  it('adds a bullet to the current line and toggles it off again', () => {
    const a = toggleDutyBullet('ក\nខ', 3, 3, '●');
    expect(a.text).toBe('ក\n● ខ');
    const b = toggleDutyBullet(a.text, a.selStart, a.selEnd, '●');
    expect(b.text).toBe('ក\nខ');
  });

  it('bullets every selected line and swaps ● for ■', () => {
    const a = toggleDutyBullet('ក\nខ\nគ', 0, 4, '■');
    expect(a.text).toBe('■ ក\n■ ខ\nគ');
    expect(toggleDutyBullet(a.text, 0, 6, '●').text).toBe('● ក\n● ខ\nគ');
  });

  it('Enter continues the bullet, and on an empty bullet line removes it', () => {
    const t = '● ក';
    const e = continueDutyBulletOnEnter(t, t.length, t.length)!;
    expect(e.text).toBe('● ក\n● ');
    const r = continueDutyBulletOnEnter(e.text, e.text.length, e.text.length)!;
    expect(r.text).toBe('● ក\n');
    expect(continueDutyBulletOnEnter('ក', 1, 1)).toBeNull();
    expect(parseDutyLine('■ ខ')).toEqual({ bullet: '■', text: 'ខ' });
  });
});

describe('convertDutyCodes', () => {
  it('converts both codes, never confusing the shared \\dot prefix', () => {
    expect(convertDutyCodes('\\dotc').text).toBe('● ');
    expect(convertDutyCodes('\\dotsq').text).toBe('■ ');
    expect(convertDutyCodes('\\dots').text).toBe('\\dots');
    expect(convertDutyCodes('\\dot').text).toBe('\\dot');
  });
  it('converts pasted text, reuses the space after a code and keeps the caret', () => {
    const r = convertDutyCodes('\\dotc មួយ\n\\dotsq ពីរ', 8);
    expect(r.text).toBe('● មួយ\n■ ពីរ');
    expect(r.caret).toBe(r.text.indexOf('ម') + 2);
  });
  it('converts codes in saved text on load', () => {
    expect(normalizeDutyRoster([{ studentId: null, role: '', duty: '\\dotc ក' }], [])[0].duty).toBe('● ក');
  });
});

describe('all duty symbol codes', () => {
  it('converts every code to its symbol', () => {
    for (const { code, symbol } of DUTY_SYMBOL_CODES) {
      expect(convertDutyCodes(code).text).toBe(`${symbol} `);
      expect(convertDutyCodes(`ក ${code} ខ`).text).toBe(`ក ${symbol} ខ`);
    }
    expect(DUTY_SYMBOL_CODES.map((c) => c.symbol).join('')).toBe('●■☞✓★➤◆○□');
  });
  it('no code is the start of another, and half-typed codes stay as typed', () => {
    for (const a of DUTY_SYMBOL_CODES) {
      for (const b of DUTY_SYMBOL_CODES) {
        if (a !== b) expect(b.code.startsWith(a.code)).toBe(false);
      }
      expect(convertDutyCodes(a.code.slice(0, -1)).text).toBe(a.code.slice(0, -1));
    }
  });
});
