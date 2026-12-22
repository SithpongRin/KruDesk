import React, { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { getKhmerMonthName } from '../../lib/khmerDate';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import type { AttendanceYear, PresenceLevel, YearCell } from './attendanceYear';

interface AttendanceYearGraphProps {
  className: string;
  year: AttendanceYear;
  useKhmerNumerals: boolean;
  onOpenDay: (dateKey: string) => void;
}

/** Clear inner panel, shared with the "today" panel beside the graph */
export const DASHBOARD_PANEL_CLASS =
  'rounded-[20px] border border-black/[0.05] bg-black/[0.025] text-[#1d1d1f] dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-[#f5f5f7] [html[data-ui=glass]:not(.dark)_&]:border-white/70 [html[data-ui=glass]:not(.dark)_&]:bg-white/50';

const WEEKDAY_SHORT = ['អា', 'ច', 'អ', 'ពុ', 'ព្រ', 'សុ', 'ស'];

// Classes, not inline styles: ~230 squares render at once
const LEVEL_CLASS: Record<PresenceLevel, string> = {
  1: 'bg-[linear-gradient(160deg,#cdeedb,#b4e4c8)] shadow-[inset_0_0_0_1px_rgba(20,110,65,0.14)] dark:bg-[linear-gradient(160deg,#2b8a74,#1b6656)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]',
  2: 'bg-[linear-gradient(160deg,#8fe0b0,#6fcf97)] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] dark:bg-[linear-gradient(160deg,#2fb583,#1d8f63)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]',
  3: 'bg-[linear-gradient(160deg,#45c883,#2bae6a)] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:bg-[linear-gradient(160deg,#4fe09c,#27b874)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]',
  4: 'bg-[linear-gradient(160deg,#1fa463,#0f8049)] shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_5px_rgba(15,128,73,0.4)] dark:bg-[linear-gradient(160deg,#b6ffd6,#56eda2)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_0_7px_rgba(110,255,180,0.5)]',
};
const UNTAKEN_CLASS = 'bg-[#465062]/[0.28] dark:bg-white/[0.24]';
const HOLIDAY_CLASS = 'border border-[#465062]/[0.35] dark:border-white/[0.28]';
const FUTURE_CLASS = 'bg-[#465062]/[0.08] dark:bg-white/[0.055]';
const TODAY_CLASS =
  '!shadow-[0_0_0_2px_#1f62ad,0_0_10px_2px_rgba(47,128,216,0.4)] dark:!shadow-[0_0_0_2px_#ffffff,0_0_14px_3px_rgba(255,255,255,0.55)]';

function cellClass(cell: YearCell): string {
  const base =
    cell.state === 'future'
      ? FUTURE_CLASS
      : cell.state === 'holiday'
        ? HOLIDAY_CLASS
        : cell.level
          ? LEVEL_CLASS[cell.level]
          : UNTAKEN_CLASS;
  return clsx(
    'aspect-square w-full rounded-[2px] xl:rounded-[3px]',
    base,
    cell.isToday && TODAY_CLASS
  );
}

const cellPlace = (cell: YearCell) => ({ gridColumn: cell.col + 2, gridRow: cell.row + 2 });

const isOpenable = (cell: YearCell) => cell.state === 'taken' || cell.state === 'untaken';

/** GitHub-style year of roll calls: one square per school day, click = open that day's roll call. */
export const AttendanceYearGraph = React.memo<AttendanceYearGraphProps>(function AttendanceYearGraph({
  className,
  year,
  useKhmerNumerals,
  onOpenDay,
}) {
  const fmtNum = (val: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val));
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const openable = useMemo(() => year.cells.filter(isOpenable), [year]);
  const todayCell = year.cells.find((c) => c.isToday);
  const tipCell = year.cells.find((c) => c.dateKey === activeKey) ?? todayCell;
  // One Tab stop for the whole graph; the arrow keys move between days
  const tabKey = (tipCell && isOpenable(tipCell) ? tipCell : openable[openable.length - 1])?.dateKey;

  const dayLabel = (cell: YearCell) => {
    const [, m, d] = cell.dateKey.split('-').map(Number);
    return `${cell.isToday ? 'ថ្ងៃនេះ ' : ''}${fmtNum(d)} ${getKhmerMonthName(m)}`;
  };
  const detail = (cell: YearCell) => {
    if (cell.state === 'holiday') return cell.holidayLabel || 'ថ្ងៃឈប់';
    if (cell.state !== 'taken') return 'មិនទាន់ហៅឈ្មោះ';
    if (cell.total === 0) return 'មិនទាន់មានសិស្ស';
    return `មករៀន ${fmtNum(cell.present)}/${fmtNum(cell.total)} • អវត្តមាន ${fmtNum(cell.absent)}`;
  };

  const handleKeyDown = (e: React.KeyboardEvent, cell: YearCell) => {
    const [dCol, dRow] =
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    if (!dCol && !dRow) return;
    e.preventDefault();
    // Skip over holidays and gaps: nearest openable day in that direction
    const next = openable
      .filter((c) =>
        dCol
          ? c.row === cell.row && (c.col - cell.col) * dCol > 0
          : c.col === cell.col && (c.row - cell.row) * dRow > 0
      )
      .sort(
        (a, b) =>
          Math.abs(a.col - cell.col) + Math.abs(a.row - cell.row) -
          (Math.abs(b.col - cell.col) + Math.abs(b.row - cell.row))
      )[0];
    if (next) {
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${next.dateKey}"]`)?.focus();
    }
  };

  const tipOnLeft = tipCell ? tipCell.col > year.weeks / 2 : false;
  const tipFromBottom = tipCell ? tipCell.row >= year.weekdays.length / 2 : false;

  return (
    <div
      data-testid="attendance-year"
      className={clsx(DASHBOARD_PANEL_CLASS, 'px-3.5 py-3 xl:px-4 xl:py-3.5')}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[15px] font-semibold">វត្តមានថ្នាក់ទី {className}</h2>
        <div className="flex gap-4 text-[13px] text-[#565c67] dark:text-[#b4b9c4] whitespace-nowrap">
          <span data-testid="attendance-year-average">
            <b className="text-xl leading-tight font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
              {year.averagePct === null ? '—' : `${fmtNum(year.averagePct.toFixed(1))}%`}
            </b>{' '}
            មធ្យម
          </span>
          <span data-testid="attendance-year-days">
            <b className="text-xl leading-tight font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">{fmtNum(year.takenDays)}</b>{' '}
            ថ្ងៃបានហៅ
          </span>
        </div>
      </div>

      <div
        ref={gridRef}
        className="mt-1 grid gap-[2px] xl:gap-[3px] text-xs text-[#565c67] dark:text-[#b4b9c4]"
        style={{ gridTemplateColumns: `22px repeat(${year.weeks}, minmax(0, 13px))` }}
        onMouseLeave={() => setActiveKey(null)}
        onBlur={() => setActiveKey(null)}
      >
        {year.months.map(({ month, col }) => (
          <span
            key={`${month}-${col}`}
            className={clsx(
              'w-0 whitespace-nowrap leading-relaxed',
              todayCell && Number(todayCell.dateKey.slice(5, 7)) === month && 
                'font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]'
            )}
            style={{ gridColumn: col + 2, gridRow: 1 }}
          >
            {getKhmerMonthName(month)}
          </span>
        ))}
        {year.weekdays.map((weekday, row) =>
          row % 2 === 0 ? (
            <span
              key={weekday}
              className="h-0 self-center flex items-center"
              style={{ gridColumn: 1, gridRow: row + 2 }}
            >
              {WEEKDAY_SHORT[weekday]}
            </span>
          ) : null
        )}

        {year.cells.map((cell) =>
          isOpenable(cell) ? (
            <button
              key={cell.dateKey}
              type="button"
              data-date={cell.dateKey}
              data-state={cell.state}
              tabIndex={cell.dateKey === tabKey ? 0 : -1}
              aria-label={`${dayLabel(cell)} • ${detail(cell)}`}
              onClick={() => onOpenDay(cell.dateKey)}
              onMouseEnter={() => setActiveKey(cell.dateKey)}
              onFocus={() => setActiveKey(cell.dateKey)}
              onKeyDown={(e) => handleKeyDown(e, cell)}
              className={clsx(
                cellClass(cell),
                'transition-transform duration-150 hover:z-10 hover:scale-150 focus-visible:z-10 focus-visible:scale-150 hover:outline hover:outline-1 hover:outline-[#1f62ad] dark:hover:outline-white focus-visible:!outline focus-visible:!outline-1 focus-visible:!outline-[#1f62ad] dark:focus-visible:!outline-white motion-reduce:transition-none'
              )}
              style={cellPlace(cell)}
            />
          ) : (
            <span
              key={cell.dateKey}
              data-date={cell.dateKey}
              data-state={cell.state}
              onMouseEnter={() => setActiveKey(cell.state === 'holiday' ? cell.dateKey : null)}
              className={cellClass(cell)}
              style={cellPlace(cell)}
            />
          )
        )}

        {tipCell && (
          <div
            className="relative z-20 pointer-events-none"
            style={{ gridColumn: tipCell.col + 2, gridRow: tipCell.row + 2 }}
          >
            <div
              data-testid="attendance-year-tip"
              className={clsx(
                'absolute whitespace-nowrap rounded-[11px] px-3 py-1.5 text-[13px] leading-normal text-[#16243f]',
                tipOnLeft ? 'right-full mr-3' : 'left-full ml-3',
                tipFromBottom ? '-bottom-2.5' : '-top-2.5'
              )}
              style={{
                backgroundImage: 'linear-gradient(180deg, #ffffff, #eef4ff)',
                boxShadow: '0 0 0 1px rgba(30,41,70,0.08), 0 10px 24px -8px rgba(20,40,90,0.45)',
              }}
            >
              <span
                className={clsx(
                  'absolute h-2.5 w-2.5 rotate-45 bg-[#f7faff]',
                  tipOnLeft ? '-right-1' : '-left-1',
                  tipFromBottom ? 'bottom-2.5' : 'top-2.5'
                )}
              />
              <b className="font-bold">{dayLabel(tipCell)}</b>
              <br />
              {detail(tipCell)}
            </div>
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-[#565c67] dark:text-[#b4b9c4]">
        <span className="flex items-center gap-1.5">
          <i className={clsx('h-[11px] w-[11px] rounded-[3px]', UNTAKEN_CLASS)} />
          មិនទាន់ហៅ
        </span>
        <span className="flex items-center gap-1.5">
          <i className={clsx('h-[11px] w-[11px] rounded-[3px]', HOLIDAY_CLASS)} />
          ថ្ងៃឈប់
        </span>
        <span className="flex items-center gap-1">
          <span className="mr-1">មកតិច</span>
          {([1, 2, 3, 4] as const).map((level) => (
            <i key={level} className={clsx('h-[11px] w-[11px] rounded-[3px]', LEVEL_CLASS[level])} />
          ))}
          <span className="ml-1">មកគ្រប់</span>
        </span>
      </div>
    </div>
  );
});
