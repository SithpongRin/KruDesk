import React, { useRef } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DEFAULT_STAMP_SCALE,
  MAX_STAMP_SCALE,
  MIN_STAMP_SCALE,
  clampStampOffsetMm,
  clampStampScale,
} from '../../utils/directorSeal';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import type { CardStampTransformValue } from './CardStampOverlay';

interface CardStampControlsProps {
  value: CardStampTransformValue;
  onChange: (next: CardStampTransformValue) => void;
  useKhmerNumerals?: boolean;
  /** Optional prefix test id so multiple instances on a page stay distinguishable. */
  testIdPrefix?: string;
}

const NUDGE_STEP_MM = 1;

export const CardStampControls: React.FC<CardStampControlsProps> = ({
  value,
  onChange,
  useKhmerNumerals = false,
  testIdPrefix = 'card-stamp',
}) => {
  const latestRef = useRef(value);
  latestRef.current = value;

  const fmt = (v: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(v) : toArabicNumerals(String(v));

  const scalePct = Math.round(value.scale * 100);

  const applyUpdate = (
    updater: (cur: CardStampTransformValue) => CardStampTransformValue
  ) => {
    const next = updater(latestRef.current);
    latestRef.current = next;
    onChange(next);
  };

  const stepScale = (delta: number) => {
    applyUpdate((cur) => ({
      ...cur,
      scale: clampStampScale(Math.round((cur.scale + delta) * 100) / 100),
    }));
  };

  const nudge = (dxMm: number, dyMm: number) => {
    applyUpdate((cur) => ({
      ...cur,
      offsetXMm: clampStampOffsetMm(Math.round((cur.offsetXMm + dxMm) * 100) / 100),
      offsetYMm: clampStampOffsetMm(Math.round((cur.offsetYMm + dyMm) * 100) / 100),
    }));
  };

  const reset = () => {
    applyUpdate(() => ({
      scale: DEFAULT_STAMP_SCALE,
      offsetXMm: 0,
      offsetYMm: 0,
    }));
  };

  const isDefault =
    Math.abs(value.scale - DEFAULT_STAMP_SCALE) < 0.001 &&
    Math.abs(value.offsetXMm) < 0.01 &&
    Math.abs(value.offsetYMm) < 0.01;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {/* Zoom controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="បង្រួមត្រានាយក"
          data-testid={`${testIdPrefix}-zoom-out`}
          onClick={() => stepScale(-0.1)}
          disabled={value.scale <= MIN_STAMP_SCALE}
          className="p-1.5 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.15] disabled:opacity-40 text-[#1d1d1f] dark:text-[#f5f5f7]"
        >
          <ZoomOut size={14} />
        </button>
        <input
          type="range"
          aria-label="ទំហំត្រានាយក"
          data-testid={`${testIdPrefix}-scale-slider`}
          min={MIN_STAMP_SCALE}
          max={MAX_STAMP_SCALE}
          step={0.02}
          value={value.scale}
          onChange={(e) => {
            const nextScale = clampStampScale(Number(e.target.value));
            applyUpdate((cur) => ({ ...cur, scale: nextScale }));
          }}
          className="w-24 sm:w-32 accent-[#dc2626] cursor-pointer"
        />
        <button
          type="button"
          aria-label="ពង្រីកត្រានាយក"
          data-testid={`${testIdPrefix}-zoom-in`}
          onClick={() => stepScale(0.1)}
          disabled={value.scale >= MAX_STAMP_SCALE}
          className="p-1.5 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.15] disabled:opacity-40 text-[#1d1d1f] dark:text-[#f5f5f7]"
        >
          <ZoomIn size={14} />
        </button>
        <span
          data-testid={`${testIdPrefix}-scale-label`}
          className="min-w-[2.9rem] text-center text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md bg-[#dc2626]/10 text-[#dc2626]"
        >
          {fmt(scalePct)}%
        </span>
      </div>

      {/* Directional nudge controls */}
      <div className="flex items-center gap-1 pl-1 border-l border-black/[0.08] dark:border-white/[0.1]">
        <button
          type="button"
          aria-label="រំកិលត្រាទៅឆ្វេង"
          title="រំកិលទៅឆ្វេង (1mm)"
          data-testid={`${testIdPrefix}-nudge-left`}
          onClick={() => nudge(-NUDGE_STEP_MM, 0)}
          className="p-1.5 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.15] text-[#1d1d1f] dark:text-[#f5f5f7]"
        >
          <ArrowLeft size={13} />
        </button>
        <button
          type="button"
          aria-label="រំកិលត្រាឡើងលើ"
          title="រំកិលឡើងលើ (1mm)"
          data-testid={`${testIdPrefix}-nudge-up`}
          onClick={() => nudge(0, -NUDGE_STEP_MM)}
          className="p-1.5 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.15] text-[#1d1d1f] dark:text-[#f5f5f7]"
        >
          <ArrowUp size={13} />
        </button>
        <button
          type="button"
          aria-label="រំកិលត្រាចុះក្រោម"
          title="រំកិលចុះក្រោម (1mm)"
          data-testid={`${testIdPrefix}-nudge-down`}
          onClick={() => nudge(0, NUDGE_STEP_MM)}
          className="p-1.5 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.15] text-[#1d1d1f] dark:text-[#f5f5f7]"
        >
          <ArrowDown size={13} />
        </button>
        <button
          type="button"
          aria-label="រំកិលត្រាទៅស្ដាំ"
          title="រំកិលទៅស្ដាំ (1mm)"
          data-testid={`${testIdPrefix}-nudge-right`}
          onClick={() => nudge(NUDGE_STEP_MM, 0)}
          className="p-1.5 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.15] text-[#1d1d1f] dark:text-[#f5f5f7]"
        >
          <ArrowRight size={13} />
        </button>
      </div>

      <button
        type="button"
        onClick={reset}
        disabled={isDefault}
        data-testid={`${testIdPrefix}-reset`}
        title="កំណត់ទំហំ និងទីតាំងត្រាដើមវិញ"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-black/[0.08] dark:hover:bg-white/[0.15] disabled:opacity-40 text-[#1d1d1f] dark:text-[#f5f5f7]"
      >
        <RotateCcw size={12} />
        <span>កំណត់ដើម</span>
      </button>
    </div>
  );
};
