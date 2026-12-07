import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import type { BranchCommittee, Profile, SchoolClass, Student } from '../types/domain';
import { resolveFlourishUrl } from '../utils/flourishDataUris';
import { PHOTO_3X4_HEIGHT_MM, PHOTO_3X4_WIDTH_MM } from '../utils/cardSizes';
import { toKhmerNumerals } from '../utils/khmerNumerals';
import {
  STAMP_OPACITY,
  clampStampOffsetMm,
  clampStampScale,
  computeDirectorStampBox,
  computeSignatureBox,
  type SealImage,
} from '../utils/directorSeal';
import {
  APPROVER_LINE,
  DIRECTOR_TITLE,
  formatDocumentGregorianDate,
  formatDocumentLunarLine,
  type DocumentSignOptions,
} from './DocumentSignature';
import { FitText } from './FitText';

const MOUL = "'Moul', 'Khmer OS Muol Light', serif";
const BATTAMBANG = "'Battambang', 'Khmer OS Battambang', sans-serif";
const BORDER_COLOR = '#000000';
const TEXT_COLOR = '#000000';
const RED_ACCENT = '#dc2626';

export interface BranchCommitteeSheetProps {
  cls: SchoolClass;
  profile: Profile;
  committee: BranchCommittee;
  students: Student[];
  teacherPhoto?: SealImage;
  signOptions?: DocumentSignOptions;
  /** Draw the page double border (default true). Margins stay the same when false. */
  showBorder?: boolean;
}

/** Printer-safe page padding (mm). Most printers cannot print the outer ~4-6 mm. */
export const PAD_TOP = 10.5;
export const PAD_X = 11;
export const PAD_BOTTOM = 10.5;
/** Outer border offset from paper edge (mm); inner line sits 1.5 mm further in. */
export const BORDER_OUTER_MM = 6.5;
export const BORDER_INNER_MM = BORDER_OUTER_MM + 1.5;

export function formatBranchProvinceLine(province?: string): string {
  const trimmed = (province ?? '').trim();
  if (!trimmed) return 'ខេត្ត ...............';
  if (trimmed === 'ភ្នំពេញ' || trimmed === 'រាជធានីភ្នំពេញ' || trimmed === 'រាជធានី ភ្នំពេញ') {
    return 'រាជធានីភ្នំពេញ';
  }
  if (trimmed.startsWith('រាជធានី')) {
    return trimmed;
  }
  const clean = trimmed.replace(/^ខេត្ត\s*/, '').trim();
  return clean ? `ខេត្ត ${clean}` : 'ខេត្ត ...............';
}

const SilhouetteSvg: React.FC = () => (
  <svg viewBox="0 0 64 80" className="w-full h-full bg-slate-100 text-slate-400">
    <circle cx="32" cy="27" r="12.5" fill="currentColor" />
    <path d="M10 74C10 56 20 47 32 47C44 47 54 56 54 74Z" fill="currentColor" />
  </svg>
);

const PersonPhotoBox: React.FC<{
  photoBlob?: Blob;
  photoDataUrl?: string;
  alt: string;
  widthMm: number;
  heightMm: number;
}> = ({ photoBlob, photoDataUrl, alt, widthMm, heightMm }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photoBlob) {
      setBlobUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(photoBlob);
    setBlobUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [photoBlob]);

  const src = photoDataUrl || blobUrl;

  return (
    <div
      className="bg-white overflow-hidden"
      style={{
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        border: `1.8px solid ${BORDER_COLOR}`,
        boxSizing: 'border-box',
      }}
    >
      {src ? (
        <img src={src} alt={alt} className="w-full h-full object-cover" />
      ) : (
        <SilhouetteSvg />
      )}
    </div>
  );
};

const PageDoubleBorderSvg: React.FC = () => (
  <svg
    data-page-border
    className="absolute inset-0 w-full h-full pointer-events-none"
    viewBox="0 0 297 210"
    preserveAspectRatio="none"
  >
    <rect
      data-border-outer
      x={BORDER_OUTER_MM}
      y={BORDER_OUTER_MM}
      width={297 - 2 * BORDER_OUTER_MM}
      height={210 - 2 * BORDER_OUTER_MM}
      fill="none"
      stroke={BORDER_COLOR}
      strokeWidth="0.9"
    />
    <rect
      data-border-inner
      x={BORDER_INNER_MM}
      y={BORDER_INNER_MM}
      width={297 - 2 * BORDER_INNER_MM}
      height={210 - 2 * BORDER_INNER_MM}
      fill="none"
      stroke={BORDER_COLOR}
      strokeWidth="0.35"
    />
  </svg>
);

/** Downward red arrowhead with tip at (x, tipY). */
const DownArrowHead: React.FC<{ x: number; tipY: number }> = ({ x, tipY }) => (
  <polygon
    points={`${x},${tipY} ${x - 1.15},${tipY - 2.1} ${x + 1.15},${tipY - 2.1}`}
    fill={RED_ACCENT}
  />
);

/** Rightward red arrowhead with tip at (tipX, y). */
const RightArrowHead: React.FC<{ tipX: number; y: number }> = ({ tipX, y }) => (
  <polygon
    points={`${tipX},${y} ${tipX - 2.2},${y - 1.15} ${tipX - 2.2},${y + 1.15}`}
    fill={RED_ACCENT}
  />
);

export const BranchCommitteeSheet: React.FC<BranchCommitteeSheetProps> = ({
  cls,
  profile,
  committee,
  students,
  teacherPhoto,
  signOptions,
  showBorder = true,
}) => {
  const studentMap = useMemo(() => {
    const map = new Map<number, Student>();
    for (const s of students) {
      if (s.id !== undefined) map.set(s.id, s);
    }
    return map;
  }, [students]);

  const savedLunar = useLiveQuery(
    () => (signOptions ? undefined : db.settings.get('documentLunarDate')),
    [signOptions]
  );
  const savedPlace = useLiveQuery(
    () => (signOptions ? undefined : db.settings.get('documentPlace')),
    [signOptions]
  );

  const president =
    committee.presidentId !== null ? studentMap.get(committee.presidentId) : undefined;
  const vp1 =
    committee.vicePresident1Id !== null ? studentMap.get(committee.vicePresident1Id) : undefined;
  const vp2 =
    committee.vicePresident2Id !== null ? studentMap.get(committee.vicePresident2Id) : undefined;

  const groups = committee.subBranches;
  const N = Math.max(2, groups.length);
  const leftCount = Math.ceil(N / 2);

  // Page inner geometry (297mm width minus PAD_X on both sides; 275mm with PAD_X = 11).
  const INNER_W = 297 - 2 * PAD_X;
  const COL_GAP = 2.2;
  const colW = (INNER_W - (N - 1) * COL_GAP) / N;
  const colCenterX = (idx: number) => idx * (colW + COL_GAP) + colW / 2;

  const leftMinX = colCenterX(0);
  const leftMaxX = colCenterX(leftCount - 1);
  const vp1CenterX = (leftMinX + leftMaxX) / 2;

  const rightMinX = leftCount < N ? colCenterX(leftCount) : vp1CenterX;
  const rightMaxX = leftCount < N ? colCenterX(N - 1) : vp1CenterX;
  const vp2CenterX = (rightMinX + rightMaxX) / 2;

  const presCenterX = INNER_W / 2;
  const teacherCenterX = Math.max(20, Math.min(27, leftMinX));

  // Same size as the photo on the student card (3x4, 27 x 35 mm)
  const PHOTO_W = PHOTO_3X4_WIDTH_MM;
  const PHOTO_H = PHOTO_3X4_HEIGHT_MM;

  // Vertical coordinates (mm) inside the hierarchy area
  const presPhotoTop = 0.5;
  const presPhotoBottom = presPhotoTop + PHOTO_H; // 35.5
  const teacherPhotoTop = 2.5;
  const teacherArrowY = presPhotoTop + PHOTO_H * 0.56; // hits the middle of both photos
  const presSplitY = presPhotoBottom + 2.4; // 37.9
  const vpPhotoTop = presSplitY + 2.9; // 40.8
  const vpPhotoBottom = vpPhotoTop + PHOTO_H; // 75.8
  const vpTextBottom = vpPhotoBottom + 10.5; // 86.3
  const groupBarY = vpTextBottom + 2.5; // 88.8
  const groupTopY = groupBarY + 3.8; // 92.6
  const HIER_H = groupTopY + 0.5;

  // Sub-branch table rows: pad all groups to the tallest group so all boxes align cleanly at bottom
  const maxGroupRows = Math.max(
    4,
    ...groups.map((g) => 2 + g.memberIds.length)
  );
  const extraMemberRows = Math.max(2, maxGroupRows - 2);

  // Auto-fit scale guard so large classes (many rows) never overflow 1 Landscape A4 page
  const pageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(1);

  useLayoutEffect(() => {
    const page = pageRef.current;
    const content = contentRef.current;
    if (!page || !content) return;
    const measure = () => {
      const cs = getComputedStyle(page);
      const available =
        page.clientHeight - parseFloat(cs.paddingTop || '0') - parseFloat(cs.paddingBottom || '0');
      const needed = content.offsetHeight;
      const next = needed > 0 && available > 0 ? Math.min(1, available / needed) : 1;
      setFitScale((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
    };
    measure();
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measure();
    });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(content);
    return () => {
      cancelled = true;
      ro?.disconnect();
    };
  }, [cls, profile, committee, students, teacherPhoto, signOptions]);

  const lunarLine = formatDocumentLunarLine(
    signOptions?.lunarDate ?? (savedLunar?.value as string | undefined) ?? ''
  );
  const gregorianLine = formatDocumentGregorianDate(
    signOptions?.place ?? (savedPlace?.value as string | undefined) ?? '',
    signOptions?.gregorianDate ?? ''
  );

  const sealGapMm = 11;
  const sealFontPt = 8.5;
  const stamp = signOptions?.directorStamp;
  const directorSignature = signOptions?.directorSignature;
  const teacherSignature = signOptions?.teacherSignature;
  const stampAspect =
    stamp && stamp.width > 0 && stamp.height > 0 ? stamp.width / stamp.height : 1;
  const stampBox = computeDirectorStampBox({
    gapMm: sealGapMm,
    fontSizePt: sealFontPt,
    combined: Boolean(stamp && !directorSignature),
    hasBottomName: false,
    aspectRatio: stampAspect,
    scale: signOptions?.stampScale,
    offsetXMm: signOptions?.stampOffsetXMm,
    offsetYMm: signOptions?.stampOffsetYMm,
  });
  const teacherSigAspect =
    teacherSignature && teacherSignature.width > 0 && teacherSignature.height > 0
      ? teacherSignature.width / teacherSignature.height
      : 2;
  const teacherSigBox = computeSignatureBox({
    gapMm: sealGapMm,
    aspectRatio: teacherSigAspect,
    scale: signOptions?.teacherSignatureScale,
    offsetXMm: signOptions?.teacherSignatureOffsetXMm,
    offsetYMm: signOptions?.teacherSignatureOffsetYMm,
  });

  // Compact row height when class is large so tables remain comfortable without shrinking too much
  const rowFontPt = maxGroupRows >= 10 ? 7.4 : maxGroupRows >= 9 ? 7.8 : 8.2;
  const cellPadY = maxGroupRows >= 10 ? '0.5mm' : maxGroupRows >= 9 ? '0.6mm' : '0.75mm';

  return (
    <div className="bg-white text-black font-battambang">
      <div
        ref={pageRef}
        data-print-page
        data-fit-scale={String(fitScale)}
        className="relative overflow-hidden bg-white"
        style={{
          width: '297mm',
          height: '210mm',
          padding: `${PAD_TOP}mm ${PAD_X}mm ${PAD_BOTTOM}mm ${PAD_X}mm`,
          boxSizing: 'border-box',
          color: TEXT_COLOR,
          fontFamily: BATTAMBANG,
        }}
      >
        {showBorder && <PageDoubleBorderSvg />}

        <div
          ref={contentRef}
          className="relative z-10"
          style={{
            width: `${INNER_W}mm`,
            ...(fitScale < 1
              ? { transform: `scale(${fitScale})`, transformOrigin: 'top center' }
              : undefined),
          }}
        >
          {/* Top Header Row: Left = Province/District/School, Center = Kingdom/Motto/Flourish/Title */}
          <div className="relative" style={{ minHeight: '22mm' }}>
            {/* Top-Left Location & School */}
            <div
              className="absolute left-0 top-0.5 leading-relaxed text-left"
              style={{ fontFamily: MOUL, fontSize: '8.5pt', color: TEXT_COLOR, maxWidth: '68mm' }}
            >
              <div>{formatBranchProvinceLine(profile.province)}</div>
              {profile.district?.trim() && <div>{profile.district.trim()}</div>}
              <div>{profile.schoolName}</div>
            </div>

            {/* Top-Center National Motto & Document Title */}
            <div className="text-center leading-tight pt-0.5">
              <div style={{ fontFamily: MOUL, fontSize: '10.5pt', color: TEXT_COLOR }}>
                ព្រះរាជាណាចក្រកម្ពុជា
              </div>
              <div
                className="mt-0.5"
                style={{ fontFamily: MOUL, fontSize: '9.5pt', color: TEXT_COLOR }}
              >
                ជាតិ សាសនា ព្រះមហាក្សត្រ
              </div>
              <div className="flex justify-center mt-0.5">
                {/* Same flourish as the student card (ក្បាច់ទី១), drawn black */}
                <img
                  src={resolveFlourishUrl('1')}
                  alt=""
                  data-flourish=""
                  className="w-auto object-contain"
                  style={{ height: '4.2mm', filter: 'grayscale(1) brightness(0)' }}
                />
              </div>
              <h2
                className="mt-0.5 font-normal"
                style={{ fontFamily: MOUL, fontSize: '12pt', color: TEXT_COLOR }}
              >
                រចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់ទី {cls.name}
              </h2>
            </div>
          </div>

          {/* Upper Hierarchy Diagram (Teacher + President + VP1 + VP2 + Red Connector Arrows) */}
          <div className="relative" style={{ width: `${INNER_W}mm`, height: `${HIER_H}mm` }}>
            {/* SVG Connector Lines & Red Arrowheads */}
            <svg
              className="absolute inset-0 pointer-events-none"
              style={{ width: `${INNER_W}mm`, height: `${HIER_H}mm` }}
              viewBox={`0 0 ${INNER_W} ${HIER_H}`}
              preserveAspectRatio="none"
            >
              {/* Teacher -> President horizontal red arrow */}
              <line
                x1={teacherCenterX + PHOTO_W / 2}
                y1={teacherArrowY}
                x2={presCenterX - PHOTO_W / 2 - 1.2}
                y2={teacherArrowY}
                stroke={RED_ACCENT}
                strokeWidth="0.48"
              />
              <RightArrowHead tipX={presCenterX - PHOTO_W / 2} y={teacherArrowY} />

              {/* President -> VP1 & VP2 */}
              <line
                x1={presCenterX}
                y1={presPhotoBottom}
                x2={presCenterX}
                y2={presSplitY}
                stroke={RED_ACCENT}
                strokeWidth="0.48"
              />
              <line
                x1={vp1CenterX}
                y1={presSplitY}
                x2={vp2CenterX}
                y2={presSplitY}
                stroke={RED_ACCENT}
                strokeWidth="0.48"
              />
              <line
                x1={vp1CenterX}
                y1={presSplitY}
                x2={vp1CenterX}
                y2={vpPhotoTop - 1.2}
                stroke={RED_ACCENT}
                strokeWidth="0.48"
              />
              <DownArrowHead x={vp1CenterX} tipY={vpPhotoTop} />
              <line
                x1={vp2CenterX}
                y1={presSplitY}
                x2={vp2CenterX}
                y2={vpPhotoTop - 1.2}
                stroke={RED_ACCENT}
                strokeWidth="0.48"
              />
              <DownArrowHead x={vp2CenterX} tipY={vpPhotoTop} />

              {/* VP1 -> Left Sub-branches */}
              <line
                x1={vp1CenterX}
                y1={vpTextBottom}
                x2={vp1CenterX}
                y2={groupBarY}
                stroke={RED_ACCENT}
                strokeWidth="0.48"
              />
              <line
                x1={leftMinX}
                y1={groupBarY}
                x2={leftMaxX}
                y2={groupBarY}
                stroke={RED_ACCENT}
                strokeWidth="0.48"
              />
              {Array.from({ length: leftCount }, (_, idx) => {
                const cx = colCenterX(idx);
                return (
                  <g key={`left-arr-${idx}`}>
                    <line
                      x1={cx}
                      y1={groupBarY}
                      x2={cx}
                      y2={groupTopY - 1.2}
                      stroke={RED_ACCENT}
                      strokeWidth="0.48"
                    />
                    <DownArrowHead x={cx} tipY={groupTopY} />
                  </g>
                );
              })}

              {/* VP2 -> Right Sub-branches */}
              {leftCount < N && (
                <>
                  <line
                    x1={vp2CenterX}
                    y1={vpTextBottom}
                    x2={vp2CenterX}
                    y2={groupBarY}
                    stroke={RED_ACCENT}
                    strokeWidth="0.48"
                  />
                  <line
                    x1={rightMinX}
                    y1={groupBarY}
                    x2={rightMaxX}
                    y2={groupBarY}
                    stroke={RED_ACCENT}
                    strokeWidth="0.48"
                  />
                  {Array.from({ length: N - leftCount }, (_, offset) => {
                    const cx = colCenterX(leftCount + offset);
                    return (
                      <g key={`right-arr-${offset}`}>
                        <line
                          x1={cx}
                          y1={groupBarY}
                          x2={cx}
                          y2={groupTopY - 1.2}
                          stroke={RED_ACCENT}
                          strokeWidth="0.48"
                        />
                        <DownArrowHead x={cx} tipY={groupTopY} />
                      </g>
                    );
                  })}
                </>
              )}
            </svg>

            {/* Teacher Block (Left) */}
            <div
              className="absolute flex flex-col items-center text-center"
              style={{
                left: `${teacherCenterX - 24}mm`,
                top: `${teacherPhotoTop}mm`,
                width: '48mm',
              }}
            >
              <PersonPhotoBox
                photoDataUrl={teacherPhoto?.dataUrl}
                alt={profile.teacherName}
                widthMm={PHOTO_W}
                heightMm={PHOTO_H}
              />
              <div
                className="mt-1 leading-snug"
                style={{ fontFamily: MOUL, fontSize: '8.5pt', color: TEXT_COLOR }}
              >
                {profile.teacherName}
              </div>
              <div
                className="leading-snug mt-0.5"
                style={{ fontFamily: MOUL, fontSize: '7.6pt', color: TEXT_COLOR }}
              >
                ទីប្រឹក្សា (គ្រូទទួលបន្ទុកថ្នាក់)
              </div>
            </div>

            {/* President Photo (Top Center) */}
            <div
              className="absolute flex flex-col items-center"
              style={{
                left: `${presCenterX - PHOTO_W / 2}mm`,
                top: `${presPhotoTop}mm`,
                width: `${PHOTO_W}mm`,
              }}
            >
              <PersonPhotoBox
                photoBlob={president?.photoBlob}
                alt={president?.nameKm ?? 'ប្រធានសាខា'}
                widthMm={PHOTO_W}
                heightMm={PHOTO_H}
              />
            </div>

            {/* President Name & Role (centered under the split line) */}
            <div
              className="absolute flex flex-col items-center text-center"
              style={{
                left: `${presCenterX - 30}mm`,
                top: `${presSplitY + 1.4}mm`,
                width: '60mm',
              }}
            >
              <div
                className="leading-snug"
                style={{ fontFamily: MOUL, fontSize: '9pt', color: TEXT_COLOR }}
              >
                {president?.nameKm ?? '....................'}
              </div>
              <div
                className="leading-snug mt-0.5"
                style={{ fontFamily: MOUL, fontSize: '8.5pt', color: RED_ACCENT }}
              >
                ប្រធានសាខា
              </div>
            </div>

            {/* Vice President 1 (Left) */}
            <div
              className="absolute flex flex-col items-center text-center"
              style={{
                left: `${vp1CenterX - 28}mm`,
                top: `${vpPhotoTop}mm`,
                width: '56mm',
              }}
            >
              <PersonPhotoBox
                photoBlob={vp1?.photoBlob}
                alt={vp1?.nameKm ?? 'អនុប្រធានទី ១'}
                widthMm={PHOTO_W}
                heightMm={PHOTO_H}
              />
              <div
                className="mt-1 leading-snug"
                style={{ fontFamily: MOUL, fontSize: '8.8pt', color: TEXT_COLOR }}
              >
                {vp1?.nameKm ?? '....................'}
              </div>
              <div
                className="leading-snug mt-0.5"
                style={{ fontFamily: MOUL, fontSize: '8.2pt', color: TEXT_COLOR }}
              >
                អនុប្រធានទី <span style={{ color: RED_ACCENT }}>១</span>
              </div>
            </div>

            {/* Vice President 2 (Right) */}
            <div
              className="absolute flex flex-col items-center text-center"
              style={{
                left: `${vp2CenterX - 28}mm`,
                top: `${vpPhotoTop}mm`,
                width: '56mm',
              }}
            >
              <PersonPhotoBox
                photoBlob={vp2?.photoBlob}
                alt={vp2?.nameKm ?? 'អនុប្រធានទី ២'}
                widthMm={PHOTO_W}
                heightMm={PHOTO_H}
              />
              <div
                className="mt-1 leading-snug"
                style={{ fontFamily: MOUL, fontSize: '8.8pt', color: TEXT_COLOR }}
              >
                {vp2?.nameKm ?? '....................'}
              </div>
              <div
                className="leading-snug mt-0.5"
                style={{ fontFamily: MOUL, fontSize: '8.2pt', color: TEXT_COLOR }}
              >
                អនុប្រធានទី <span style={{ color: RED_ACCENT }}>២</span>
              </div>
            </div>
          </div>

          {/* Sub-branches Grid (អនុសាខាទី ១ .. N) */}
          <div
            className="grid items-stretch"
            style={{
              gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))`,
              gap: `${COL_GAP}mm`,
            }}
          >
            {groups.map((group, idx) => {
              const leader = group.leaderId !== null ? studentMap.get(group.leaderId) : undefined;
              const deputy = group.deputyId !== null ? studentMap.get(group.deputyId) : undefined;
              const memberStudents = group.memberIds.map((id) => studentMap.get(id));

              return (
                <table
                  key={`sub-branch-${idx}`}
                  className="w-full border-collapse bg-white"
                  style={{
                    tableLayout: 'fixed',
                    border: `1.2px solid ${BORDER_COLOR}`,
                    color: '#111827',
                    fontSize: `${rowFontPt}pt`,
                  }}
                >
                  <colgroup>
                    <col style={{ width: '67%' }} />
                    <col style={{ width: '33%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th
                        colSpan={2}
                        className="text-center font-normal"
                        style={{
                          fontFamily: MOUL,
                          fontSize: '8.5pt',
                          color: TEXT_COLOR,
                          borderBottom: `1px solid ${BORDER_COLOR}`,
                          padding: '1mm 1mm',
                        }}
                      >
                        អនុសាខាទី {toKhmerNumerals(idx + 1)}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Row 1: ប្រធាន (Bold) */}
                    <tr>
                      <td
                        className="font-bold align-middle"
                        style={{
                          borderRight: `0.8px solid ${BORDER_COLOR}`,
                          borderBottom: `0.6px solid ${BORDER_COLOR}`,
                          padding: `${cellPadY} 1.2mm`,
                        }}
                      >
                        <FitText
                          text={leader?.nameKm ?? '\u00A0'}
                          basePt={rowFontPt}
                          minPt={6}
                          wrapMinPt={5.5}
                          maxLines={1}
                        />
                      </td>
                      <td
                        className="text-center font-bold align-middle whitespace-nowrap"
                        style={{
                          borderBottom: `0.6px solid ${BORDER_COLOR}`,
                          padding: `${cellPadY} 0.8mm`,
                          fontSize: `${Math.max(6.8, rowFontPt - 0.3)}pt`,
                        }}
                      >
                        ប្រធាន
                      </td>
                    </tr>

                    {/* Row 2: អនុប្រធាន */}
                    <tr>
                      <td
                        className="align-middle"
                        style={{
                          borderRight: `0.8px solid ${BORDER_COLOR}`,
                          borderBottom: `0.6px solid ${BORDER_COLOR}`,
                          padding: `${cellPadY} 1.2mm`,
                        }}
                      >
                        <FitText
                          text={deputy?.nameKm ?? '\u00A0'}
                          basePt={rowFontPt}
                          minPt={6}
                          wrapMinPt={5.5}
                          maxLines={1}
                        />
                      </td>
                      <td
                        className="text-center align-middle whitespace-nowrap"
                        style={{
                          borderBottom: `0.6px solid ${BORDER_COLOR}`,
                          padding: `${cellPadY} 0.6mm`,
                          fontSize: `${Math.max(6.4, rowFontPt - 0.6)}pt`,
                        }}
                      >
                        អនុប្រធាន
                      </td>
                    </tr>

                    {/* Rows 3+: សមាជិក (padded evenly across all sub-branches) */}
                    {Array.from({ length: extraMemberRows }, (_, mIdx) => {
                      const member = memberStudents[mIdx];
                      const isLastRow = mIdx === extraMemberRows - 1;
                      return (
                        <tr key={`m-${idx}-${mIdx}`}>
                          <td
                            className="align-middle"
                            style={{
                              borderRight: `0.8px solid ${BORDER_COLOR}`,
                              borderBottom: isLastRow ? 'none' : `0.6px solid ${BORDER_COLOR}`,
                              padding: `${cellPadY} 1.2mm`,
                            }}
                          >
                            <FitText
                              text={member?.nameKm ?? '\u00A0'}
                              basePt={rowFontPt}
                              minPt={6}
                              wrapMinPt={5.5}
                              maxLines={1}
                            />
                          </td>
                          <td
                            className="text-center align-middle whitespace-nowrap"
                            style={{
                              borderBottom: isLastRow ? 'none' : `0.6px solid ${BORDER_COLOR}`,
                              padding: `${cellPadY} 0.8mm`,
                              fontSize: `${Math.max(6.6, rowFontPt - 0.5)}pt`,
                            }}
                          >
                            សមាជិក
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              );
            })}
          </div>

          {/* Bottom 3-Column Footer Signatures (matching sample) */}
          <div
            className="grid items-start leading-snug"
            style={{
              gridTemplateColumns: '1fr 1.15fr 1.15fr',
              marginTop: '3mm',
              fontSize: `${sealFontPt}pt`,
              color: '#111827',
            }}
          >
            {/* Left: Director Approval + Interactive Seal Anchor */}
            <div className="text-center">
              {/* Text sits above the stamp (z-index), like on the student card */}
              <div className="relative" style={{ fontFamily: MOUL, zIndex: 1 }}>
                {APPROVER_LINE}
              </div>
              <div className="relative mt-0.5" style={{ fontFamily: MOUL, zIndex: 1 }}>
                {DIRECTOR_TITLE}
              </div>
              <div
                className="relative"
                style={{ height: `${sealGapMm}mm` }}
                data-director-seal-anchor=""
                data-gap-mm={String(sealGapMm)}
                data-font-pt={String(sealFontPt)}
                data-has-bottom-name="0"
                data-has-director-sig={directorSignature ? '1' : '0'}
                data-has-stamp={stamp ? '1' : '0'}
                data-stamp-scale={String(clampStampScale(signOptions?.stampScale))}
                data-stamp-offset-x={String(clampStampOffsetMm(signOptions?.stampOffsetXMm))}
                data-stamp-offset-y={String(clampStampOffsetMm(signOptions?.stampOffsetYMm))}
              >
                {stamp && (
                  <img
                    src={stamp.dataUrl}
                    alt=""
                    data-director-seal=""
                    className="absolute max-w-none pointer-events-none"
                    style={{
                      height: `${stampBox.heightMm}mm`,
                      width: `${stampBox.widthMm}mm`,
                      objectFit: 'contain',
                      left:
                        stampBox.offsetXMm !== 0
                          ? `calc(50% + ${stampBox.offsetXMm}mm)`
                          : '50%',
                      transform:
                        stamp && !directorSignature ? 'translateX(-40%)' : 'translateX(-50%)',
                      top: `${stampBox.topMm}mm`,
                      opacity: STAMP_OPACITY,
                      // Behind the text and multiplied, so dark text stays clear through the ink
                      zIndex: 0,
                      mixBlendMode: 'multiply',
                    }}
                  />
                )}
                {directorSignature && (
                  <img
                    src={directorSignature.dataUrl}
                    alt=""
                    className="absolute left-1/2 top-1/2 max-w-none pointer-events-none"
                    style={{
                      height: `${Math.max(8, sealGapMm * 0.9)}mm`,
                      width: 'auto',
                      transform: 'translate(-50%, -50%)',
                      zIndex: 2,
                    }}
                  />
                )}
              </div>
            </div>

            {/* Middle: Youth / Children Committee Teacher */}
            <div className="text-center">
              <div style={{ fontFamily: MOUL }}>បានពិនិត្យត្រឹមត្រូវ</div>
              <div className="mt-0.5" style={{ fontFamily: MOUL }}>
                គ្រូទទួលបន្ទុកការងារយុវជន/កុមារ
              </div>
            </div>

            {/* Right: Lunar Date, Place + Gregorian Date, Homeroom Teacher + Interactive Signature Anchor */}
            <div className="text-center">
              <div className="relative" style={{ zIndex: 1 }}>{lunarLine}</div>
              <div className="relative" style={{ zIndex: 1 }}>{gregorianLine}</div>
              <div className="relative mt-0.5" style={{ fontFamily: MOUL, zIndex: 1 }}>
                (ទីប្រឹក្សា) គ្រូទទួលបន្ទុកថ្នាក់
              </div>
              <div
                className="relative"
                style={{ height: `${sealGapMm}mm` }}
                data-teacher-sign-anchor=""
                data-gap-mm={String(sealGapMm)}
                data-font-pt={String(sealFontPt)}
                data-has-teacher-sig={teacherSignature ? '1' : '0'}
                data-teacher-scale={String(clampStampScale(signOptions?.teacherSignatureScale))}
                data-teacher-offset-x={String(
                  clampStampOffsetMm(signOptions?.teacherSignatureOffsetXMm)
                )}
                data-teacher-offset-y={String(
                  clampStampOffsetMm(signOptions?.teacherSignatureOffsetYMm)
                )}
              >
                {teacherSignature && (
                  <img
                    src={teacherSignature.dataUrl}
                    alt=""
                    data-teacher-signature=""
                    className="absolute max-w-none pointer-events-none"
                    style={{
                      height: `${teacherSigBox.heightMm}mm`,
                      width: `${teacherSigBox.widthMm}mm`,
                      objectFit: 'contain',
                      left:
                        teacherSigBox.offsetXMm !== 0
                          ? `calc(50% + ${teacherSigBox.offsetXMm}mm)`
                          : '50%',
                      transform: 'translateX(-50%)',
                      top: `${teacherSigBox.topMm}mm`,
                      opacity: 1,
                      zIndex: 0,
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
