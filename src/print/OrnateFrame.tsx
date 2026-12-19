import React from 'react';

/** Vintage brown/red ornate rectangle (SVG, scales to any box; 2 units = 1 mm at 78 x 34 mm). */
export const ORNATE_FRAME_COLOR = '#9a3b2e';

const Corner: React.FC<{ transform: string }> = ({ transform }) => (
  <g transform={transform} fill="none" stroke={ORNATE_FRAME_COLOR} strokeLinecap="round">
    {/* scroll leaves */}
    <path d="M5 5 C5 15 10 21 20 22 C14 18 12 12 14 5 Z" fill={ORNATE_FRAME_COLOR} fillOpacity="0.85" strokeWidth="0.4" />
    <path d="M5 5 C15 5 21 10 22 20 C18 14 12 12 5 14 Z" fill={ORNATE_FRAME_COLOR} fillOpacity="0.85" strokeWidth="0.4" />
    <path d="M7 26 C12 30 18 29 22 25" strokeWidth="1" />
    <path d="M26 7 C30 12 29 18 25 22" strokeWidth="1" />
    <circle cx="11" cy="11" r="2.6" fill="#ffffff" stroke="none" />
    <circle cx="11" cy="11" r="1.3" fill={ORNATE_FRAME_COLOR} stroke="none" />
    <circle cx="27" cy="5.5" r="1.2" fill={ORNATE_FRAME_COLOR} stroke="none" />
    <circle cx="5.5" cy="27" r="1.2" fill={ORNATE_FRAME_COLOR} stroke="none" />
  </g>
);

export const OrnateFrame: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    data-ornate-frame
    className={className}
    viewBox="0 0 156 68"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <rect x="1.5" y="1.5" width="153" height="65" fill="none" stroke={ORNATE_FRAME_COLOR} strokeWidth="2.4" />
    <rect x="5.5" y="5.5" width="145" height="57" fill="none" stroke={ORNATE_FRAME_COLOR} strokeWidth="0.8" />
    {/* dotted beading along the inside of each side */}
    <line x1="32" y1="3.5" x2="124" y2="3.5" stroke={ORNATE_FRAME_COLOR} strokeWidth="1.4" strokeDasharray="0.1 3" strokeLinecap="round" />
    <line x1="32" y1="64.5" x2="124" y2="64.5" stroke={ORNATE_FRAME_COLOR} strokeWidth="1.4" strokeDasharray="0.1 3" strokeLinecap="round" />
    <line x1="3.5" y1="30" x2="3.5" y2="38" stroke={ORNATE_FRAME_COLOR} strokeWidth="1.4" strokeDasharray="0.1 3" strokeLinecap="round" />
    <line x1="152.5" y1="30" x2="152.5" y2="38" stroke={ORNATE_FRAME_COLOR} strokeWidth="1.4" strokeDasharray="0.1 3" strokeLinecap="round" />
    <Corner transform="translate(0 0)" />
    <Corner transform="translate(156 0) scale(-1 1)" />
    <Corner transform="translate(0 68) scale(1 -1)" />
    <Corner transform="translate(156 68) scale(-1 -1)" />
  </svg>
);
