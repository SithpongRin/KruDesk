import React from 'react';
import clsx from 'clsx';

/**
 * Three bouncing dots used as a "typing / loading" indicator for the AI assistant.
 * Pure CSS transform animation (see .motion-typing-dot in index.css); renders no text.
 */
export const TypingDots: React.FC<{ className?: string }> = ({ className }) => (
  <span
    role="status"
    aria-label="កំពុងវាយ..."
    className={clsx('inline-flex items-center gap-1', className)}
  >
    <span className="motion-typing-dot bg-current" />
    <span className="motion-typing-dot bg-current" />
    <span className="motion-typing-dot bg-current" />
  </span>
);
