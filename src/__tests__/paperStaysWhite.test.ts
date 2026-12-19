import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8').replace(/\r\n/g, '\n');

describe('print paper in dark mode', () => {
  it('the glass dark table-body tint is overridden for every print sheet', () => {
    // the app-wide rule that tints table bodies inside cards
    expect(css).toMatch(/html\[data-ui='glass'\]\.dark body \.ui-card tbody \{/);
    // the guard that keeps paper (data-print-page) transparent so the white sheet shows through
    const guard = /html body \[data-print-page\] :is\(thead, tbody, tfoot\) \{([^}]*)\}/.exec(css);
    expect(guard).not.toBeNull();
    expect(guard![1]).toMatch(/background-color:\s*transparent\s*!important/);
    // and it comes after the tint rule so it wins even without !important
    expect(css.indexOf('[data-print-page] :is(thead')).toBeGreaterThan(css.indexOf('.ui-card tbody {'));
  });
});
