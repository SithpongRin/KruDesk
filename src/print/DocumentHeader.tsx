import React, { useLayoutEffect, useRef, useState } from 'react';
import type { Profile } from '../types/domain';
import { getAssetUrl, getMoeysEmblemUrl } from '../utils/assets';
import { toKhmerNumerals } from '../utils/khmerNumerals';

export function formatMinistryProvince(province?: string): string {
  const trimmed = (province ?? '').trim();
  if (!trimmed) return 'ខេត្ត…………………';
  if (trimmed === 'ភ្នំពេញ' || trimmed === 'រាជធានីភ្នំពេញ') {
    return 'រាជធានីភ្នំពេញ';
  }
  if (trimmed.startsWith('ខេត្ត') || trimmed.startsWith('រាជធានី')) {
    return trimmed;
  }
  return `ខេត្ត${trimmed}`;
}

/** «២០២៥ - ២០២៦»: Khmer digits with a spaced dash, as on the school's documents. */
export function formatAcademicYearKm(academicYear: string): string {
  return toKhmerNumerals(academicYear.trim().replace(/\s*[-–]\s*/, ' - '));
}

/** «ឆ្នាំសិក្សា ២០២៥ - ២០២៦» line under a document title, in Moul like samples 01, 02, 05. */
export const AcademicYearLine: React.FC<{ academicYear: string; className?: string }> = ({
  academicYear,
  className = 'text-[10pt] mt-0.5',
}) => (
  <div className={className} style={{ fontFamily: "'Moul', 'Khmer OS Muol Light', serif" }}>
    ឆ្នាំសិក្សា {formatAcademicYearKm(academicYear)}
  </div>
);

/** One header line that never wraps: shrinks its font (never below `minPt`) until it fits `widthMm`. */
export const OneLineFit: React.FC<{
  children: React.ReactNode;
  widthMm: number;
  basePt: number;
  minPt?: number;
  className?: string;
}> = ({ children, widthMm, basePt, minPt = 6, className }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pt, setPt] = useState(basePt);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    el.style.fontSize = `${basePt}pt`;
    const avail = el.clientWidth;
    const need = el.scrollWidth;
    let next = basePt;
    if (avail > 0 && need > avail) next = Math.max(minPt, Math.floor(basePt * (avail / need) * 20) / 20);
    el.style.fontSize = `${next}pt`;
    setPt(next);
  };
  useLayoutEffect(() => {
    fit();
    let cancelled = false;
    document.fonts?.ready.then(() => !cancelled && fit());
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [children, widthMm, basePt]);
  return (
    <div
      ref={ref}
      data-oneline
      className={className}
      style={{ width: `${widthMm}mm`, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', fontSize: `${pt}pt` }}
    >
      {children}
    </div>
  );
};

interface DocumentHeaderProps {
  profile: Profile;
  compact?: boolean;
  color?: string;
  /** More space between the lines (honor roll, which has room to spare). */
  spacious?: boolean;
  /** Show the MOEYS emblem centred above the ministry/school block (certificates). */
  showEmblem?: boolean;
}

export const DocumentHeader: React.FC<DocumentHeaderProps> = ({
  profile,
  compact = false,
  color = '#000000',
  spacious = false,
  showEmblem = false,
}) => {
  return (
    <div
      className={`${showEmblem ? 'relative mb-[19mm]' : compact ? 'mb-1.5' : spacious ? 'mb-3' : 'mb-2.5'}`}
      style={{ color }}
    >
      <div className={`text-center ${spacious ? 'leading-relaxed' : 'leading-tight'}`}>
        <div
          style={{ fontFamily: "'Moul', 'Khmer OS Muol Light', serif" }}
          className={showEmblem ? 'text-[13.5pt]' : compact ? 'text-[10pt]' : 'text-[11pt]'}
        >
          ព្រះរាជាណាចក្រកម្ពុជា
        </div>
        <div
          style={{ fontFamily: "'Moul', 'Khmer OS Muol Light', serif" }}
          className={`${showEmblem ? 'text-[12.5pt]' : compact ? 'text-[9.5pt]' : 'text-[10.5pt]'} mt-0.5`}
        >
          ជាតិ សាសនា ព្រះមហាក្សត្រ
        </div>
        <div className="flex justify-center mt-0.5">
          <img
            src={getAssetUrl('images/flourishes/flourish_1_clean.png')}
            alt=""
            className="h-3 w-auto object-contain"
            // School documents use a small dark flourish; the image itself is blue.
            style={color === '#000000' ? { filter: 'grayscale(1) brightness(0.25)' } : undefined}
          />
        </div>
      </div>

      {/* Ministry + school in Moul, like the school's documents (samples 01, 02, 05). */}
      {showEmblem ? (
        <div
          className="absolute left-0 top-0 text-center leading-normal"
          style={{ fontFamily: "'Moul', 'Khmer OS Muol Light', serif", width: '76mm' }}
        >
          <img
            data-moeys-emblem
            src={getMoeysEmblemUrl()}
            alt=""
            style={{ height: '20mm', width: 'auto' }}
            className="mx-auto mb-[2.5mm] object-contain"
          />
          <OneLineFit widthMm={76} basePt={11}>
            មន្ទីរអប់រំ យុវជន និងកីឡា {formatMinistryProvince(profile.province)}
          </OneLineFit>
          <OneLineFit widthMm={76} basePt={11}>
            {profile.schoolName}
          </OneLineFit>
        </div>
      ) : (
        <div
          className={`text-left ${spacious ? 'leading-relaxed' : 'leading-normal'} ${
            compact ? 'text-[9.5pt] mt-0.5' : spacious ? 'text-[10pt] mt-2' : 'text-[10pt] mt-1'
          }`}
          style={{ fontFamily: "'Moul', 'Khmer OS Muol Light', serif" }}
        >
          <OneLineFit widthMm={80} basePt={compact ? 9.5 : 10}>
            មន្ទីរអប់រំ យុវជន និងកីឡា {formatMinistryProvince(profile.province)}
          </OneLineFit>
          <OneLineFit widthMm={80} basePt={compact ? 9.5 : 10}>
            {profile.schoolName}
          </OneLineFit>
        </div>
      )}
    </div>
  );
};
