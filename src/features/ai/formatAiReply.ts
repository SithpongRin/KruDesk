/**
 * Tiny, safe Markdown→HTML formatter for AI replies. It escapes all HTML first,
 * then adds back only the tags listed below, so provider output can never inject
 * markup or scripts. Supports the subset Gemini/DeepSeek actually emit in
 * Khmer answers: **bold**, *italic*, `code`, dash/asterisk/bullet lists,
 * 1./1) numbered lists and #…###### headings.
 */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inline(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** Renders a provider reply as safe HTML (block-level paragraphs and lists). */
export function formatAiReply(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;

  const closeList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw;
    const bullet = line.match(/^\s*(?:[-*•])\s+(.*)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const heading = line.match(/^\s*#{1,6}\s+(.*)$/);

    if (bullet) {
      if (list !== 'ul') {
        closeList();
        out.push('<ul>');
        list = 'ul';
      }
      out.push(`<li>${inline(bullet[1])}</li>`);
      continue;
    }
    if (ordered) {
      if (list !== 'ol') {
        closeList();
        out.push('<ol>');
        list = 'ol';
      }
      out.push(`<li>${inline(ordered[1])}</li>`);
      continue;
    }

    closeList();
    if (heading) {
      out.push(`<p><strong>${inline(heading[1])}</strong></p>`);
      continue;
    }
    if (line.trim() === '') {
      continue;
    }
    out.push(`<p>${inline(line)}</p>`);
  }
  closeList();

  return out.join('');
}
