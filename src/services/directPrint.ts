import {
  ensurePrintFontsReady,
  printWithPageSetup,
  type PageOrientation,
  type PaperSize,
} from './pdfExport';

/** Body class that, in @media print, hides everything except `.krudesk-print-root` (see index.css). */
export const PRINTING_BODY_CLASS = 'krudesk-printing';

/**
 * Prints the sheet currently mounted inside a <PrintPortal>. Waits for print fonts,
 * isolates the portal for printing, sets @page via printWithPageSetup, and on
 * `afterprint` removes the isolation and calls `onDone` (e.g. to unmount the stage).
 */
export async function printPortalContent(
  pageSize: PaperSize,
  orientation: PageOrientation,
  onDone?: () => void
): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  await ensurePrintFontsReady();
  document.body.classList.add(PRINTING_BODY_CLASS);
  const cleanup = () => {
    document.body.classList.remove(PRINTING_BODY_CLASS);
    window.removeEventListener('afterprint', cleanup);
    onDone?.();
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  try {
    printWithPageSetup(pageSize, orientation);
  } catch (err) {
    cleanup();
    throw err;
  }
}
