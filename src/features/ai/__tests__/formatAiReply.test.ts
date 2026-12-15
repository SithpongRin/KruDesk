import { describe, expect, it } from 'vitest';
import { formatAiReply } from '../formatAiReply';

describe('formatAiReply', () => {
  it('renders bold, italic and code inline', () => {
    const html = formatAiReply('**ដិត** និង *ទ្រេត* និង `code`');
    expect(html).toBe(
      '<p><strong>ដិត</strong> និង <em>ទ្រេត</em> និង <code>code</code></p>'
    );
  });

  it('renders bullet and numbered lists', () => {
    const html = formatAiReply('- កែវ\n- ចាន់\n\n1. មួយ\n2. ពីរ');
    expect(html).toContain('<ul><li>កែវ</li><li>ចាន់</li></ul>');
    expect(html).toContain('<ol><li>មួយ</li><li>ពីរ</li></ol>');
  });

  it('turns headings into bold paragraphs', () => {
    expect(formatAiReply('### ចំណងជើង')).toBe('<p><strong>ចំណងជើង</strong></p>');
  });

  it('escapes HTML so provider output cannot inject markup', () => {
    const html = formatAiReply('សួស្តី <script>alert(1)</script> & "quote"');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&amp;');
  });
});
