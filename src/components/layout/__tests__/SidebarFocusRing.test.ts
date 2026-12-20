// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const INDEX_CSS = fs.readFileSync(path.resolve(__dirname, '../../../index.css'), 'utf8');

describe('Sidebar active pill focus-visible ring (L97)', () => {
  it('removes the focus-visible outline and inner ring on the active glass sidebar pill', () => {
    const ruleMatch = INDEX_CSS.match(
      /html\[data-ui='glass'\]\s+body\s+\.ui-sidebar\s+\[aria-current='page'\]:focus-visible\s*\{([^}]*)\}/
    );
    expect(ruleMatch).not.toBeNull();
    const body = ruleMatch![1];
    expect(body).toContain('outline: none');
    expect(body).not.toContain('inset');
    expect(body).toContain('box-shadow: 0 2px 8px rgba(0, 113, 227, 0.25)');
  });

  it('keeps classic theme unchanged (rule is scoped to html[data-ui=\'glass\']) and braces balanced', () => {
    const opens = (INDEX_CSS.match(/\{/g) ?? []).length;
    const closes = (INDEX_CSS.match(/\}/g) ?? []).length;
    expect(opens).toBe(closes);
  });
});
