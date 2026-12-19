/**
 * Fast PDF rasterizing for sheets where every page is the same big table and only a small
 * "dynamic" strip (e.g. the student's name) changes: one template page is rasterized ONCE with its
 * strip hidden, then only each student's small strip is rasterized and drawn on top of it.
 * Rasterizing one big table costs seconds; a strip costs milliseconds, so 39 pages stay quick
 * and the browser never freezes.
 */
import { ensurePrintFontsReady } from './pdfExport';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('រូបភាពទំព័រមិនអាចផ្ទុកបាន'));
    img.src = src;
  });
}

const yieldToBrowser = () => new Promise<void>((r) => setTimeout(r, 0));

export interface TemplateRenderOptions {
  /** CSS selector of the changing element inside the template page (marks where strips are drawn). */
  dynamicSelector: string;
  pixelRatio: number;
  onProgress?: (done: number, total: number) => void;
}

export async function renderTemplatedPagesToPng(
  templatePage: HTMLElement,
  strips: HTMLElement[],
  { dynamicSelector, pixelRatio, onProgress }: TemplateRenderOptions
): Promise<string[]> {
  if (strips.length === 0) throw new Error('គ្មានទំព័រសម្រាប់បង្កើត PDF ទេ');
  await ensurePrintFontsReady();
  const { toPng, getFontEmbedCSS } = await import('html-to-image');
  const slot = templatePage.querySelector<HTMLElement>(dynamicSelector);
  if (!slot) throw new Error('រកមិនឃើញផ្នែកដែលប្តូរតាមសិស្សទេ');
  const fontEmbedCSS = await getFontEmbedCSS(templatePage, { pixelRatio }).catch(() => undefined);
  const baseOpts = {
    pixelRatio,
    skipAutoScale: true,
    ...(fontEmbedCSS !== undefined ? { fontEmbedCSS } : {}),
  };

  onProgress?.(0, strips.length);
  // 1) the page without the changing strip (it keeps its size, so nothing shifts)
  const pr = templatePage.getBoundingClientRect();
  const sr = slot.getBoundingClientRect();
  const prevVisibility = slot.style.visibility;
  slot.style.visibility = 'hidden';
  let templateUrl: string;
  try {
    templateUrl = await toPng(templatePage, { ...baseOpts, backgroundColor: '#ffffff' });
  } finally {
    slot.style.visibility = prevVisibility;
  }
  const template = await loadImage(templateUrl);
  const x = Math.round((sr.left - pr.left) * pixelRatio);
  const y = Math.round((sr.top - pr.top) * pixelRatio);
  const w = Math.round(sr.width * pixelRatio);
  const h = Math.round(sr.height * pixelRatio);

  // 2) per student: only the strip, drawn over the template
  const pages: string[] = [];
  for (const el of strips) {
    const strip = await loadImage(await toPng(el, baseOpts));
    const canvas = document.createElement('canvas');
    canvas.width = template.naturalWidth;
    canvas.height = template.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('មិនអាចបង្កើតរូបភាពទំព័របាន');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(template, 0, 0);
    ctx.drawImage(strip, x, y, w, h);
    pages.push(canvas.toDataURL('image/png'));
    // free the big bitmap right away
    canvas.width = 0;
    canvas.height = 0;
    onProgress?.(pages.length, strips.length);
    await yieldToBrowser();
  }
  return pages;
}
