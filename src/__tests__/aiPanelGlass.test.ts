import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8').replace(/\r\n/g, '\n');
const aiTsx = readFileSync(resolve(__dirname, '../features/ai/AiAssistant.tsx'), 'utf8');

function extractAlpha(block: string): number {
  const m = /background-color:\s*rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\s*\)/.exec(block);
  return m ? Number(m[1]) : 0;
}

describe('AI chat panel in glass mode', () => {
  it('AiAssistant panel carries the ui-ai-panel class alongside ui-modal', () => {
    expect(aiTsx).toMatch(/className="[^"]*\bui-modal\b[^"]*\bui-ai-panel\b/);
  });

  it('keeps the outer AI chat panel opaque enough in both light and dark glass', () => {
    const lightRule = /html\[data-ui='glass'\] body \.ui-modal\.ui-ai-panel\s*\{([^}]*)\}/.exec(css);
    const darkRule = /html\[data-ui='glass'\]\.dark body \.ui-modal\.ui-ai-panel\s*\{([^}]*)\}/.exec(css);

    expect(lightRule).not.toBeNull();
    expect(darkRule).not.toBeNull();
    expect(extractAlpha(lightRule![1])).toBeGreaterThanOrEqual(0.85);
    expect(extractAlpha(darkRule![1])).toBeGreaterThanOrEqual(0.9);

    // Must appear after the general .ui-modal translucent override so it wins in cascade
    expect(css.indexOf('.ui-modal.ui-ai-panel')).toBeGreaterThan(
      css.indexOf("html[data-ui='glass'].dark body .ui-modal {")
    );
  });
});
