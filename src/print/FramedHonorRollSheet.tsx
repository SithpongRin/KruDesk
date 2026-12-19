import React from 'react';
import type { Profile, SchoolClass } from '../types/domain';
import { getKhmerMonthName, parseYearMonth } from '../lib/khmerDate';
import type { MonthlyResultRow } from '../lib/monthlyResults';
import { resolveDocumentBorder, type DocumentBorderImage } from '../utils/documentBorder';
import { toKhmerNumerals } from '../utils/khmerNumerals';
import { DocumentHeader } from './DocumentHeader';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { FitText } from './FitText';

interface Props {
  cls: SchoolClass;
  profile: Profile;
  month: string;
  items: MonthlyResultRow[];
  signOptions: DocumentSignOptions;
  /** Khmer frame drawn around each name (the teacher's choice); the gold kbach frame if absent. */
  frame?: DocumentBorderImage;
}

/** Every frame has the same size, so the rows line up. */
const FRAME_W = 72;
const FRAME_H = 49.5;
const ROW_GAP = 4;
const COL_GAP = 14;
const RANK_H = 8;
const MOUL = "'Moul', 'Khmer OS Muol Light', serif";

/** Which ranks (0-based) sit on each row: 1 / 2 3 / 4 5. */
export const FRAMED_ROWS: number[][] = [[0], [1, 2], [3, 4]];

const FramedCard: React.FC<{ item: MonthlyResultRow; slot: number; frame: DocumentBorderImage }> = ({
  item,
  slot,
  frame,
}) => {
  const inner = frame.inner ?? { top: 0.1, right: 0.08, bottom: 0.1, left: 0.08 };
  return (
    <div data-framed-card className="flex flex-col items-center" style={{ width: `${FRAME_W}mm` }}>
      <div
        data-framed-rank
        className="text-[#dc2626] leading-none flex items-center justify-center"
        style={{ fontFamily: MOUL, fontSize: '18pt', height: `${RANK_H}mm` }}
      >
        {toKhmerNumerals(item.rank ?? slot + 1)}
      </div>
      <div className="relative" style={{ width: `${FRAME_W}mm`, height: `${FRAME_H}mm` }}>
        <img
          data-framed-image
          src={frame.dataUrl}
          alt=""
          className="absolute inset-0 w-full h-full pointer-events-none select-none"
          style={{ objectFit: 'fill' }}
        />
        <div
          className="absolute flex items-center justify-center text-center"
          style={{
            left: `${inner.left * FRAME_W + 1}mm`,
            right: `${inner.right * FRAME_W + 1}mm`,
            top: `${inner.top * FRAME_H}mm`,
            bottom: `${inner.bottom * FRAME_H}mm`,
            color: '#1e3a5f',
            fontWeight: 700,
          }}
        >
          <div style={{ width: '100%' }}>
            <FitText text={item.student.nameKm} basePt={18} minPt={10} wrapMinPt={10} lineHeight={1.5} maxLines={2} />
          </div>
        </div>
      </div>
    </div>
  );
};

/** Second honor-roll layout: top 5 in Khmer frames (1 on top, then 2 3 and 4 5, all the same size). */
export const FramedHonorRollSheet: React.FC<Props> = ({ cls, profile, month, items, signOptions, frame }) => {
  const { month: monthNum } = parseYearMonth(month);
  const top = items.slice(0, 5);
  const usedFrame = frame ?? resolveDocumentBorder('honorRollFramedBorder', undefined)!;
  return (
    <div className="bg-white text-black font-battambang">
      <div
        data-print-page
        data-honor-layout="framed"
        className="relative overflow-hidden"
        style={{
          width: '210mm',
          height: '297mm',
          padding: '12mm 17mm 10mm',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          color: '#1e3a8a',
          fontFamily: "'Battambang', 'Khmer OS Battambang', sans-serif",
        }}
      >
        <DocumentHeader profile={profile} color="#1e3a8a" />
        <div className="text-center leading-relaxed" style={{ marginTop: '-9mm', marginBottom: '3mm' }}>
          <div style={{ fontFamily: MOUL, fontSize: '15pt', color: '#2563a8' }}>តារាងកិត្តិយស</div>
          <div style={{ fontFamily: MOUL, fontSize: '12pt', color: '#6b3fa0' }}>
            ប្រចាំខែ {getKhmerMonthName(monthNum)} ថ្នាក់ទី {cls.name}
          </div>
        </div>

        <div data-framed-grid className="flex flex-col items-center" style={{ gap: `${ROW_GAP}mm` }}>
          {FRAMED_ROWS.map((row, r) => {
            const cards = row.filter((i) => top[i]);
            if (cards.length === 0) return null;
            return (
              <div key={r} data-framed-row className="flex justify-center" style={{ gap: `${COL_GAP}mm` }}>
                {cards.map((i) => (
                  <FramedCard key={top[i].student.id ?? top[i].student.studentId ?? i} item={top[i]} slot={i} frame={usedFrame} />
                ))}
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: '4mm' }}>
          <DocumentSignature profile={profile} signOptions={signOptions} color="#1e3a8a" gapMm={20} fontSizePt={9.5} />
        </div>
      </div>
    </div>
  );
};
