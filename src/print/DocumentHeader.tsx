import React from 'react';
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
      className={`${showEmblem ? 'relative mb-[16mm]' : compact ? 'mb-1.5' : spacious ? 'mb-3' : 'mb-2.5'}`}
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
          className="absolute left-0 top-0 text-center leading-normal text-[11pt]"
          style={{ fontFamily: "'Moul', 'Khmer OS Muol Light', serif", width: '68mm' }}
        >
          <img
            data-moeys-emblem
            src={getMoeysEmblemUrl()}
            alt=""
            style={{ height: '20mm', width: 'auto' }}
            className="mx-auto mb-0.5 object-contain"
          />
          <div>មន្ទីរអប់រំ យុវជន និងកីឡា {formatMinistryProvince(profile.province)}</div>
          <div>{profile.schoolName}</div>
        </div>
      ) : (
        <div
          className={`text-left ${spacious ? 'leading-relaxed' : 'leading-normal'} ${
            compact ? 'text-[9.5pt] mt-0.5' : spacious ? 'text-[10pt] mt-2' : 'text-[10pt] mt-1'
          }`}
          style={{ fontFamily: "'Moul', 'Khmer OS Muol Light', serif" }}
        >
          <div>មន្ទីរអប់រំ យុវជន និងកីឡា {formatMinistryProvince(profile.province)}</div>
          <div>{profile.schoolName}</div>
        </div>
      )}
    </div>
  );
};
