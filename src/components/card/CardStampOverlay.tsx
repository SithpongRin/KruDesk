import React, { useMemo, useRef, useState } from 'react';
import type { CardTemplate } from '../../types/template';
import { computeFrontCardStampMetrics } from '../../services/CardCanvasRenderer';
import {
  STAMP_OPACITY,
  clampStampOffsetMm,
  clampStampScale,
  computeCardStampBox,
  type SealImage,
} from '../../utils/directorSeal';

export interface CardStampTransformValue {
  scale: number;
  offsetXMm: number;
  offsetYMm: number;
}

interface CardStampOverlayProps {
  template: CardTemplate;
  stamp: SealImage;
  value: CardStampTransformValue;
  onChange: (next: CardStampTransformValue) => void;
  onCommit?: (finalValue: CardStampTransformValue) => void;
  compact?: boolean;
}

type DragState =
  | {
      kind: 'move';
      pointerId: number;
      startX: number;
      startY: number;
      startOffsetXMm: number;
      startOffsetYMm: number;
      startScale: number;
      cardWidthPx: number;
      cardHeightPx: number;
    }
  | {
      kind: 'resize';
      pointerId: number;
      startX: number;
      centerX: number;
      centerY: number;
      startDist: number;
      hasLayoutBox: boolean;
      startScale: number;
      startOffsetXMm: number;
      startOffsetYMm: number;
    };

const CORNERS: Array<{
  id: 'nw' | 'ne' | 'sw' | 'se';
  posClass: string;
  cursorClass: string;
}> = [
  { id: 'nw', posClass: 'top-0 left-0 -translate-x-1/2 -translate-y-1/2', cursorClass: 'cursor-nwse-resize' },
  { id: 'ne', posClass: 'top-0 right-0 translate-x-1/2 -translate-y-1/2', cursorClass: 'cursor-nesw-resize' },
  { id: 'sw', posClass: 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2', cursorClass: 'cursor-nesw-resize' },
  { id: 'se', posClass: 'bottom-0 right-0 translate-x-1/2 translate-y-1/2', cursorClass: 'cursor-nwse-resize' },
];

function clampBetween(val: number, min: number, max: number): number {
  if (min > max) return (min + max) / 2;
  return Math.min(max, Math.max(min, val));
}

/**
 * Interactive overlay for the director's stamp on a front student card.
 * Uses the exact same `computeFrontCardStampMetrics` + `computeCardStampBox` geometry
 * as `CardCanvasRenderer` so on-screen placement matches 300 DPI PDF output 1:1.
 */
export const CardStampOverlay: React.FC<CardStampOverlayProps> = ({
  template,
  stamp,
  value,
  onChange,
  onCommit,
  compact = false,
}) => {
  const [interacting, setInteracting] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const latestRef = useRef<CardStampTransformValue>(value);
  latestRef.current = value;

  const metrics = useMemo(() => computeFrontCardStampMetrics(template), [template]);
  const aspectRatio = stamp.width > 0 && stamp.height > 0 ? stamp.width / stamp.height : 1;

  const box = computeCardStampBox({
    cardWidthMm: metrics.cardWidthMm,
    cardHeightMm: metrics.cardHeightMm,
    frameMm: metrics.frameMm,
    anchorMm: metrics.anchorMm,
    aspectRatio,
    scale: value.scale,
    offsetXMm: value.offsetXMm,
    offsetYMm: value.offsetYMm,
  });

  const emitChange = (next: CardStampTransformValue) => {
    latestRef.current = next;
    onChange(next);
  };

  const startMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const parentEl = boxRef.current?.parentElement;
    const pr = parentEl?.getBoundingClientRect();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events in JSDOM may not register active pointer ids.
    }
    dragRef.current = {
      kind: 'move',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetXMm: box.clampedOffsetXMm,
      startOffsetYMm: box.clampedOffsetYMm,
      startScale: box.scale,
      cardWidthPx: pr && pr.width > 0 ? pr.width : metrics.cardWidthMm * 5,
      cardHeightPx: pr && pr.height > 0 ? pr.height : metrics.cardHeightMm * 5,
    };
    setInteracting(true);
  };

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const br = boxRef.current?.getBoundingClientRect();
    const hasLayoutBox = Boolean(br && br.width > 0 && br.height > 0);
    const centerX = hasLayoutBox && br ? br.left + br.width / 2 : 0;
    const centerY = hasLayoutBox && br ? br.top + br.height / 2 : 0;
    const startDist = hasLayoutBox
      ? Math.max(10, Math.hypot(e.clientX - centerX, e.clientY - centerY))
      : 100;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore in JSDOM.
    }
    dragRef.current = {
      kind: 'resize',
      pointerId: e.pointerId,
      startX: e.clientX,
      centerX,
      centerY,
      startDist,
      hasLayoutBox,
      startScale: box.scale,
      startOffsetXMm: box.clampedOffsetXMm,
      startOffsetYMm: box.clampedOffsetYMm,
    };
    setInteracting(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.preventDefault();
    if (st.kind === 'move') {
      const dxMm = ((e.clientX - st.startX) / st.cardWidthPx) * metrics.cardWidthMm;
      const dyMm = ((e.clientY - st.startY) / st.cardHeightPx) * metrics.cardHeightMm;
      const nextBox = computeCardStampBox({
        cardWidthMm: metrics.cardWidthMm,
        cardHeightMm: metrics.cardHeightMm,
        frameMm: metrics.frameMm,
        anchorMm: metrics.anchorMm,
        aspectRatio,
        scale: st.startScale,
        offsetXMm: st.startOffsetXMm + dxMm,
        offsetYMm: st.startOffsetYMm + dyMm,
      });
      const clampedX = clampBetween(
        st.startOffsetXMm + dxMm,
        nextBox.minOffsetXMm,
        nextBox.maxOffsetXMm
      );
      const clampedY = clampBetween(
        st.startOffsetYMm + dyMm,
        nextBox.minOffsetYMm,
        nextBox.maxOffsetYMm
      );
      emitChange({
        scale: st.startScale,
        offsetXMm: clampStampOffsetMm(Math.round(clampedX * 100) / 100),
        offsetYMm: clampStampOffsetMm(Math.round(clampedY * 100) / 100),
      });
    } else {
      const nextRaw = st.hasLayoutBox
        ? st.startScale * (Math.hypot(e.clientX - st.centerX, e.clientY - st.centerY) / st.startDist)
        : st.startScale + (e.clientX - st.startX) / 120;
      const nextScale = clampStampScale(Math.round(nextRaw * 1000) / 1000);
      emitChange({
        scale: nextScale,
        offsetXMm: st.startOffsetXMm,
        offsetYMm: st.startOffsetYMm,
      });
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setInteracting(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore in JSDOM.
    }
    onCommit?.(latestRef.current);
  };

  return (
    <div
      ref={boxRef}
      data-testid="card-stamp-overlay"
      onPointerDown={startMove}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      title="អូសដើម្បីរំកិលទីតាំងត្រា ឬអូសជ្រុងដើម្បីពង្រីក/បង្រួម"
      className={`group absolute z-10 cursor-move rounded-sm transition-shadow ${
        interacting
          ? 'ring-2 ring-[#dc2626] bg-[#dc2626]/[0.04]'
          : compact
            ? 'ring-1 ring-dashed ring-[#dc2626]/55 hover:ring-2 hover:ring-[#dc2626]'
            : 'ring-1 ring-dashed ring-[#dc2626]/75 hover:ring-2 hover:ring-[#dc2626]'
      }`}
      style={{
        left: `${box.leftFrac * 100}%`,
        top: `${box.topFrac * 100}%`,
        width: `${box.widthFrac * 100}%`,
        height: `${box.heightFrac * 100}%`,
        touchAction: 'none',
      }}
    >
      <img
        src={stamp.dataUrl}
        alt="ត្រានាយក"
        draggable={false}
        className="w-full h-full object-contain pointer-events-none select-none mix-blend-multiply"
        style={{ opacity: STAMP_OPACITY }}
      />

      {CORNERS.map((corner) => (
        <div
          key={corner.id}
          data-testid={`card-stamp-handle-${corner.id}`}
          onPointerDown={startResize}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className={`absolute ${corner.posClass} ${corner.cursorClass} ${
            compact ? 'w-3.5 h-3.5 opacity-80 group-hover:opacity-100' : 'w-5 h-5'
          } flex items-center justify-center touch-none`}
        >
          <span
            className={`${
              compact ? 'w-2 h-2 border-[1.5px]' : 'w-2.5 h-2.5 border-2'
            } rounded-full bg-white border-[#dc2626] shadow-sm`}
          />
        </div>
      ))}
    </div>
  );
};
