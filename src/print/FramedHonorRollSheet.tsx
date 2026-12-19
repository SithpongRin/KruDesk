import React from 'react';
import type { Profile, SchoolClass } from '../types/domain';
import { getKhmerMonthName, parseYearMonth } from '../lib/khmerDate';
import type { MonthlyResultRow } from '../lib/monthlyResults';
import { toKhmerNumerals } from '../utils/khmerNumerals';
import { DocumentHeader } from './DocumentHeader';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { FitText } from './FitText';
import { OrnateFrame } from './OrnateFrame';

interface Props {
  cls: SchoolClass;
  profile: Profile;
  month: string;
  items: MonthlyResultRow[];
  signOptions: DocumentSignOptions;
}

const FRAME_W = 78;
const FRAME_H = 34;
const MOUL = "'Moul', 'Khmer OS Muol Light', serif";

/** Left/top (mm) of each rank's rank-number block inside the 176 x 150 mm arrangement area. */
export const FRAMED_SLOTS: { left: number; top: number }[] = [
  { left: 49, top: 0 },
  { left: 0, top: 54 },
  { left: 98, top: 40 },
  { left: 0, top: 108 },
  { left: 98, top: 94 },
];

const FramedCard: React.FC<{ item: MonthlyResultRow; slot: number }> = ({ item, slot }) => {
  const pos = FRAMED_SLOTS[slot];
  return (
    <div
      data-framed-card
      className="absolute flex flex-col items-center"
      style={{ left: `${pos.left}mm`, top: `${pos.top}mm`, width: `${FRAME_W}mm` }}
    >
      <div
        data-framed-rank
        className="text-[#dc2626] leading-none"
        style={{ fontFamily: MOUL, fontSize: '24pt', height: '13mm' }}
      >
        {toKhmerNumerals(item.rank ?? slot + 1)}
      </div>
      <div className="relative" style={{ width: `${FRAME_W}mm`, height: `${FRAME_H}mm` }}>
        <OrnateFrame className="absolute inset-0 w-full h-full" />
        <div
          className="absolute inset-0 flex items-center justify-center text-center"
          style={{ padding: '5mm 8mm', color: '#1e3a5f', fontWeight: 700 }}
        >
          <div style={{ width: '100%' }}>
            <FitText text={item.student.nameKm} basePt={20} minPt={11} wrapMinPt={10} lineHeight={1.5} maxLines={2} />
          </div>
        </div>
      </div>
    </div>
  );
};

/** Second honor-roll layout: top 5 in ornate frames (1 top centre, 2/3 below, 4/5 under them). */
export const FramedHonorRollSheet: React.FC<Props> = ({ cls, profile, month, items, signOptions }) => {
  const { month: monthNum } = parseYearMonth(month);
  const top = items.slice(0, 5);
  return (
    <div className="bg-white text-black font-battambang">
      <div
        data-print-page
        data-honor-layout="framed"
        className="relative overflow-hidden"
        style={{
          width: '210mm',
          height: '297mm',
          padding: '14mm 17mm 12mm',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          color: '#1e3a8a',
          fontFamily: "'Battambang', 'Khmer OS Battambang', sans-serif",
        }}
      >
        <DocumentHeader profile={profile} color="#1e3a8a" />
        <div className="text-center leading-relaxed" style={{ marginTop: '-9mm', marginBottom: '4mm' }}>
          <div style={{ fontFamily: MOUL, fontSize: '15pt', color: '#2563a8' }}>តារាងកិត្តិយស</div>
          <div style={{ fontFamily: MOUL, fontSize: '12pt', color: '#6b3fa0' }}>
            ប្រចាំខែ {getKhmerMonthName(monthNum)} ថ្នាក់ទី {cls.name}
          </div>
        </div>

        <div className="relative mx-auto" style={{ width: '176mm', height: '158mm' }}>
          {top.map((it, i) => (
            <FramedCard key={it.student.id ?? it.student.studentId ?? i} item={it} slot={i} />
          ))}
        </div>

        <div style={{ marginTop: '6mm' }}>
          <DocumentSignature profile={profile} signOptions={signOptions} color="#1e3a8a" gapMm={20} fontSizePt={9.5} />
        </div>
      </div>
    </div>
  );
};
