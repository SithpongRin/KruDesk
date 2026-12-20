import React, { useEffect, useState } from 'react';
import type { Profile, SchoolClass, Student, Subject } from '../types/domain';
import { getActiveStudentsOrdered } from '../lib/attendance';
import { collapseGroupedSubjects, isSubjectActive, sortSubjects } from '../lib/grading';
import { toArabicNumerals, toKhmerNumerals } from '../utils/khmerNumerals';
import { OneLineFit, formatAcademicYearKm, formatMinistryProvince } from './DocumentHeader';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { FitText, paginateByRowHeight } from './FitText';
import { RotatedHeaderText } from './RotatedHeaderText';
import { usePrintLayoutStore } from '../store/usePrintLayoutStore';
import { getAssetUrl } from '../utils/assets';

interface SubjectScoreEntrySheetProps {
  cls: SchoolClass;
  students: Student[];
  profile: Profile;
  useKhmerDigits?: boolean;
  signOptions?: DocumentSignOptions;
  subjectName?: string;
}

const MOUL_FONT = "'Moul', 'Khmer OS Muol Light', serif";
const BATTAMBANG_FONT = "'Battambang', 'Khmer OS Battambang', sans-serif";

/** School-year months in order (Cambodian school year: November → August). */
export const SCORE_ENTRY_MONTHS = [
  'វិច្ឆិកា',
  'ធ្នូ',
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
] as const;

// A4 portrait (297mm) minus 5mm top + 6mm bottom padding, inline compact header, 12mm month header row,
// the signature block and the 1-line max-score legend: what is left for the student rows on one page.
const AVAILABLE_ROWS_HEIGHT_MM = 215;
const MIN_ROW_MM = 4.1;
const MAX_ROW_MM = 8.5;
/** Rows per page that still stay readable (4.1 mm each): more than this goes onto page 2. */
export const MAX_ONE_PAGE_STUDENTS = Math.floor(AVAILABLE_ROWS_HEIGHT_MM / MIN_ROW_MM);
/** Row height used when the list has to run onto more pages (comfortable to write in). */
const MULTI_PAGE_ROW_MM = 5.2;
const HEADER_ROW_MM = 12;
export const SCORE_ENTRY_BODY_LINE_HEIGHT = 1.25;
/** Required clear space above + below the tallest Khmer ink stack inside each row (>= 0.3mm each side). */
const MIN_INK_CLEARANCE_MM = 0.6;
/** Fallback ink height (mm) per 1pt of Battambang Bold for tall Khmer stacks (e.g. ទ្បៀង, សុវណ្ណនី) when canvas is unavailable (jsdom). */
const FALLBACK_KHMER_INK_MM_PER_PT = 0.55;
const TALL_KHMER_SAMPLES = ['ស្រីលក្ខណ៍', 'ស្រ៊ិន', 'ទ្បៀង', 'សុវណ្ណនី', 'កក់ម៉េងគួង'] as const;

/**
 * Measures the real ink height (actualBoundingBoxAscent + actualBoundingBoxDescent) per 1pt
 * in the print font on the tallest Khmer stacks, falling back to the measured Battambang Bold ratio.
 */
export function getKhmerInkMmPerPt(): number {
  if (typeof document === 'undefined') return FALLBACK_KHMER_INK_MM_PER_PT;
  try {
    // Only measure via canvas once Battambang Bold has actually loaded; otherwise a taller
    // system fallback font would shrink the computed font size on first render.
    const fontLoaded =
      typeof document.fonts?.check === 'function' && document.fonts.check("bold 10pt 'Battambang'");
    if (!fontLoaded) return FALLBACK_KHMER_INK_MM_PER_PT;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return FALLBACK_KHMER_INK_MM_PER_PT;
    // Measure at 100pt to avoid CSS-pixel integer rounding in actualBoundingBox*.
    ctx.font = `bold 100pt ${BATTAMBANG_FONT}`;
    const pxPerMmAt100Pt = (96 / 25.4) * 100;
    let maxInkMmPerPt = 0;
    for (const sample of TALL_KHMER_SAMPLES) {
      const m = ctx.measureText(sample);
      const inkPx = (m.actualBoundingBoxAscent ?? 0) + (m.actualBoundingBoxDescent ?? 0);
      if (inkPx > 0) {
        maxInkMmPerPt = Math.max(maxInkMmPerPt, inkPx / pxPerMmAt100Pt);
      }
    }
    if (maxInkMmPerPt > 0.2) return maxInkMmPerPt;
  } catch {
    // jsdom or restricted canvas: use fallback ratio
  }
  return FALLBACK_KHMER_INK_MM_PER_PT;
}

const TABLE_WIDTH_MM = 190; // A4 portrait (210mm) minus 10mm left + 10mm right padding
const NO_COL_MM = 8;
const NOTE_COL_MM = 22;
export const NAME_COL_MIN_MM = 29;
export const NAME_COL_MAX_MM = 60;
const NAME_CELL_MARGIN_MM = 5.5;
export const HEADER_MONTH_FONT_PT = 9.5;

/**
 * Body font size (pt) for names and row numbers: derived from the real Khmer ink height
 * (`actualBoundingBoxAscent + actualBoundingBoxDescent`) so >= 0.3mm clear space remains above and below.
 */
export function scoreEntryBodyFontPt(rowMm: number): number {
  const inkMmPerPt = getKhmerInkMmPerPt();
  const maxPt = (rowMm - MIN_INK_CLEARANCE_MM) / inkMmPerPt;
  return Math.max(6.5, Math.min(10, Math.floor(maxPt * 10) / 10));
}

/**
 * Formats each active subject (or grouped subject such as ខ្មែរ: សរសេរតាមអាន + តែងសេចក្ដី)
 * with its configured max score for the bottom-edge legend.
 */
export function buildSubjectMaxScoreLegend(
  subjects: Subject[],
  fmt: (v: number | string) => string
): string[] {
  const active = sortSubjects(subjects).filter(isSubjectActive);
  return collapseGroupedSubjects(active).map((item) => {
    if (item.isGroup && item.parts.length > 0) {
      const partsText = item.parts.map((p) => `${p.name} ${fmt(p.maxScore)}`).join(' · ');
      return `${item.name}៖ ${partsText}`;
    }
    return `${item.name}៖ ${fmt(item.maxScore)}`;
  });
}

const KHMER_ZERO_WIDTH_MARK = /[\u17B7-\u17BD\u17C6\u17C9-\u17D1\u17D3\u17DD]/;
const KHMER_SPACING_VOWEL = /[\u17B6\u17BE-\u17C5\u17C7\u17C8]/;
const KHMER_BASE_CHAR = /[\u1780-\u17B5\u17D4-\u17DC\u17E0-\u17E9]/;

/** Estimates single-line rendered width (mm) of a Khmer/Latin student name in bold Battambang. */
export function estimateNameWidthMm(text: string | undefined | null, fontPt: number): number {
  const s = (text ?? '').trim();
  if (!s || fontPt <= 0) return 0;
  let em = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\u17D2') {
      // Coeng + subscript consonant stack vertically under the base consonant.
      if (i + 1 < s.length) i++;
      continue;
    }
    if (KHMER_ZERO_WIDTH_MARK.test(ch)) continue;
    if (/\s/.test(ch)) {
      em += 0.35;
    } else if (KHMER_SPACING_VOWEL.test(ch)) {
      em += 0.5;
    } else if (KHMER_BASE_CHAR.test(ch)) {
      em += 0.72;
    } else {
      em += 0.62;
    }
  }
  return em * fontPt * 0.3528;
}

/**
 * Computes column widths (mm) for the score fill-in table:
 * fits the longest student name plus a small margin, and distributes freed width
 * equally across the 10 score entry month columns.
 */
export function computeSubjectScoreEntryColWidths(
  students: Pick<Student, 'nameKm'>[],
  fontPt: number
) {
  const longestMm = students.reduce(
    (max, s) => Math.max(max, estimateNameWidthMm(s.nameKm, fontPt)),
    0
  );
  const nameColMm =
    Math.round(
      Math.min(NAME_COL_MAX_MM, Math.max(NAME_COL_MIN_MM, longestMm + NAME_CELL_MARGIN_MM)) * 10
    ) / 10;
  const monthColMm =
    Math.round(
      ((TABLE_WIDTH_MM - NO_COL_MM - nameColMm - NOTE_COL_MM) / SCORE_ENTRY_MONTHS.length) * 100
    ) / 100;
  return { noColMm: NO_COL_MM, nameColMm, monthColMm, noteColMm: NOTE_COL_MM };
}

function clampRowMm(value: number): number {
  return Math.floor((Math.min(MAX_ROW_MM, Math.max(MIN_ROW_MM, value)) - 0.001) * 100) / 100;
}

export const SubjectScoreEntrySheet: React.FC<SubjectScoreEntrySheetProps> = ({
  cls,
  students,
  profile,
  useKhmerDigits = false,
  signOptions,
  subjectName,
}) => {
  const fmt = (val: number | string) =>
    useKhmerDigits ? toKhmerNumerals(val) : toArabicNumerals(String(val));

  // Re-measure real Khmer ink height once web fonts (Battambang Bold) finish loading.
  const [, setFontsReadyTick] = useState(0);
  useEffect(() => {
    let active = true;
    document.fonts?.ready?.then(() => {
      if (active) setFontsReadyTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeStudents = getActiveStudentsOrdered(students);
  const maleCount = activeStudents.filter((s) => s.gender === 'ប្រុស').length;
  const femaleCount = activeStudents.filter((s) => s.gender === 'ស្រី').length;

  const trimmedSubject = subjectName?.trim() ?? '';

  // Never attach the homeroom teacher's saved signature image onto a subject-teacher sheet.
  const effectiveSignOptions = signOptions
    ? { ...signOptions, teacherSignature: undefined }
    : undefined;

  // «បង្រួមដាក់ក្នុង ១ ទំព័រ»: every row on one page, scaled to fit by fitPageToOnePage.
  const fitOnePage = usePrintLayoutStore((s) => s.fitOnePage);
  const total = activeStudents.length;
  const fitsOnePage = total <= MAX_ONE_PAGE_STUDENTS;

  // Normal class: one page, row height + font shrink to fit. Too many students: page 2 at 5 mm rows.
  const rowMm = fitsOnePage
    ? clampRowMm(AVAILABLE_ROWS_HEIGHT_MM / Math.max(1, total))
    : fitOnePage
      ? MIN_ROW_MM
      : MULTI_PAGE_ROW_MM;
  const splitPages = paginateByRowHeight<Student>({
    items: activeStudents,
    maxRowsPerPage: MAX_ONE_PAGE_STUDENTS,
    nonLastPageBudgetMm: AVAILABLE_ROWS_HEIGHT_MM,
    lastPageBudgetMm: AVAILABLE_ROWS_HEIGHT_MM,
    getRowHeightMm: () => rowMm,
  });
  const pages = fitOnePage ? [{ items: activeStudents, startIndex: 0 }] : splitPages;

  const isDense = rowMm < 6;
  const nameBasePt = scoreEntryBodyFontPt(rowMm);
  const cellPadY = isDense ? 'py-0' : 'py-0.5';
  const signGapMm = total > 36 ? 6 : 18;
  const signFontPt = total > 36 ? 9 : 9.5;
  const colWidths = computeSubjectScoreEntryColWidths(activeStudents, nameBasePt);
  const legendEntries = buildSubjectMaxScoreLegend(cls.subjects, fmt);

  const renderTable = (items: Student[], startIndex: number) => (
    <table
      className="w-full table-fixed border-collapse"
      style={{ fontSize: `${nameBasePt}pt`, lineHeight: SCORE_ENTRY_BODY_LINE_HEIGHT }}
    >
      <colgroup>
        <col style={{ width: `${colWidths.noColMm}mm` }} />
        <col style={{ width: `${colWidths.nameColMm}mm` }} />
        {SCORE_ENTRY_MONTHS.map((m) => (
          <col key={m} style={{ width: `${colWidths.monthColMm}mm` }} />
        ))}
        <col style={{ width: `${colWidths.noteColMm}mm` }} />
      </colgroup>
      <thead>
        <tr className="bg-slate-100" style={{ height: `${HEADER_ROW_MM}mm` }}>
          <th className="border border-black px-0.5 py-1 text-center whitespace-nowrap">ល.រ</th>
          <th className="border border-black px-1.5 py-1 text-left whitespace-nowrap">គោត្តនាម និងនាម</th>
          {SCORE_ENTRY_MONTHS.map((m) => (
            <th key={m} className="border border-black p-0 text-center" data-month-header={m}>
              <RotatedHeaderText
                text={m}
                heightMm={HEADER_ROW_MM}
                widthMm={Math.max(7, colWidths.monthColMm - 1.5)}
                fontSizePt={HEADER_MONTH_FONT_PT}
              />
            </th>
          ))}
          <th className="border border-black px-1 py-1 text-center whitespace-nowrap">ផ្សេងៗ</th>
        </tr>
      </thead>
      <tbody>
        {items.map((student, idx) => (
          <tr key={student.id ?? student.studentId ?? idx} style={{ height: `${rowMm}mm` }}>
            <td className={`border border-black px-0.5 ${cellPadY} text-center whitespace-nowrap`}>
              {fmt(startIndex + idx + 1)}
            </td>
            <td className={`border border-black px-1.5 ${cellPadY} font-bold`}>
              <FitText
                text={student.nameKm}
                basePt={nameBasePt}
                minPt={4.8}
                wrapMinPt={4.8}
                maxLines={1}
                lineHeight={SCORE_ENTRY_BODY_LINE_HEIGHT}
              />
            </td>
            {SCORE_ENTRY_MONTHS.map((m) => (
              <td key={m} className={`border border-black ${cellPadY}`} />
            ))}
            <td className={`border border-black px-1 ${cellPadY}`} />
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div className="bg-white text-black font-battambang">
      {pages.map((page, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const isLastPage = pageIdx === pages.length - 1;
        return (
          <div
            // Mode in the key: switching «១ ទំព័រ» remounts the page, dropping fit styles/data-fit-scale.
            key={`${fitOnePage ? 'fit' : 'flow'}-${pageIdx}`}
            data-print-page
            style={{
              width: '210mm',
              height: '297mm',
              padding: '5mm 10mm 7mm',
              boxSizing: 'border-box',
              backgroundColor: '#ffffff',
              color: '#000000',
              fontFamily: BATTAMBANG_FONT,
              pageBreakAfter: !isLastPage ? 'always' : 'auto',
              display: 'flex',
              flexDirection: 'column',
            }}
            data-can-fit-one-page={!fitOnePage && pages.length > 1 ? '1' : undefined}
          >
            <div data-fit-body className={fitOnePage ? 'flex flex-col' : 'flex flex-col flex-1'}>
              <div>
                {isFirstPage ? (
                  <>
                    {/* Compact inline top header: school block left, centered Kingdom motto */}
                    <div
                      className="grid items-start mb-0.5"
                      style={{ gridTemplateColumns: '1fr auto 1fr' }}
                    >
                      <div
                        className="text-left leading-snug pt-0.5"
                        style={{ fontFamily: MOUL_FONT }}
                      >
                        <OneLineFit widthMm={64} basePt={8.5}>
                          មន្ទីរអប់រំ យុវជន និងកីឡា {formatMinistryProvince(profile.province)}
                        </OneLineFit>
                        <OneLineFit widthMm={64} basePt={8.5}>
                          {profile.schoolName}
                        </OneLineFit>
                      </div>

                      <div className="text-center leading-tight px-1">
                        <div style={{ fontFamily: MOUL_FONT }} className="text-[9.5pt]">
                          ព្រះរាជាណាចក្រកម្ពុជា
                        </div>
                        <div style={{ fontFamily: MOUL_FONT }} className="text-[9pt] mt-0.5">
                          ជាតិ សាសនា ព្រះមហាក្សត្រ
                        </div>
                        <div className="flex justify-center mt-0.5">
                          <img
                            src={getAssetUrl('images/flourishes/flourish_1_clean.png')}
                            alt=""
                            className="h-2.5 w-auto object-contain"
                            style={{ filter: 'grayscale(1) brightness(0.25)' }}
                          />
                        </div>
                      </div>

                      <div />
                    </div>

                    {/* Title + academic year on one line */}
                    <div className="text-center mb-0.5">
                      <h2
                        style={{ fontFamily: MOUL_FONT }}
                        className="text-[10pt] font-normal whitespace-nowrap"
                      >
                        បញ្ជីពិន្ទុសិស្សថ្នាក់ទី {cls.name} — ឆ្នាំសិក្សា{' '}
                        {formatAcademicYearKm(cls.academicYear)}
                      </h2>
                    </div>

                    {/* Subject line on the same row as the boy/girl/total box */}
                    <div className="flex items-center justify-between mb-0.5">
                      <div className="text-[9.5pt]">
                        មុខវិជ្ជា៖{' '}
                        {trimmedSubject ? (
                          <strong>{trimmedSubject}</strong>
                        ) : (
                          <span>……………………………</span>
                        )}
                      </div>

                      <table className="border-collapse text-[8pt]">
                        <thead>
                          <tr>
                            <th className="border border-black px-1.5 py-0 font-bold bg-slate-100">
                              ប្រុស
                            </th>
                            <th className="border border-black px-1.5 py-0 font-bold bg-slate-100">
                              ស្រី
                            </th>
                            <th className="border border-black px-1.5 py-0 font-bold bg-slate-100">
                              សរុប
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="border border-black px-1.5 py-0 text-center font-bold">
                              {fmt(maleCount)}
                            </td>
                            <td className="border border-black px-1.5 py-0 text-center font-bold">
                              {fmt(femaleCount)}
                            </td>
                            <td className="border border-black px-1.5 py-0 text-center font-bold">
                              {fmt(total)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <div className="text-[10pt] mb-2" style={{ fontFamily: MOUL_FONT }}>
                    បញ្ជីពិន្ទុសិស្សថ្នាក់ទី {cls.name}
                    {trimmedSubject ? ` — ${trimmedSubject}` : ''}
                  </div>
                )}

                {renderTable(page.items, page.startIndex)}
              </div>

              {isLastPage ? (
                <>
                  <div style={{ marginTop: total > 36 ? '0.5mm' : '2.5mm' }}>
                    <DocumentSignature
                      profile={profile}
                      signOptions={effectiveSignOptions}
                      teacherTitle="គ្រូមុខវិជ្ជា"
                      teacherName=""
                      hideTeacherSignature
                      fontSizePt={signFontPt}
                      gapMm={signGapMm}
                      ptMm={total > 36 ? 0 : undefined}
                      middle={
                        pages.length > 1 && (
                          <div className="text-[8.5pt] text-slate-500">
                            ទំព័រ {fmt(pageIdx + 1)} / {fmt(pages.length)}
                          </div>
                        )
                      }
                    />
                  </div>
                  {legendEntries.length > 0 && (
                    <div
                      data-max-score-legend
                      className="mt-auto pt-0.5 border-t border-slate-300 text-[5.8pt] leading-tight text-slate-800 whitespace-nowrap overflow-hidden"
                    >
                      <span className="font-bold">ពិន្ទុអតិបរមា៖ </span>
                      {legendEntries.join(' · ')}
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-auto text-center text-[8.5pt] text-slate-500 pt-2">
                  ទំព័រ {fmt(pageIdx + 1)} / {fmt(pages.length)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
