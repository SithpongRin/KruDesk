import React from 'react';
import { createPortal } from 'react-dom';

/**
 * Mounts print sheets directly under <body>, offscreen on screen. When printing via
 * `printPortalContent()` (services/directPrint), only this subtree is printed, in normal
 * document flow, so multi-page sheets paginate exactly like the PDF export.
 */
export const PrintPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="krudesk-print-root" aria-hidden="true" data-testid="print-portal">
      {children}
    </div>,
    document.body
  );
};
