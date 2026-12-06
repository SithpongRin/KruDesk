import React from 'react';
import type { Profile, SchoolClass, Student } from '../types/domain';
import { getActiveStudentsOrdered } from '../lib/attendance';
import { toArabicNumerals, toKhmerNumerals } from '../utils/khmerNumerals';
import { AcademicYearLine, DocumentHeader } from './DocumentHeader';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { FitText } from './FitText';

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

// A4 portrait (297mm) minus 16mm vertical padding, ~62mm header/fill-in/thead, and ~48mm signature block.
const AVAILABLE_ROWS_HEIGHT_MM = 164;
const MIN_ROW_MM = 5.2;
const MAX_ROW_MM = 8.5;

function clampRowMm(value: number): number {
  return Math.round(Math.min(MAX_ROW_MM, Math.max(MIN_ROW_MM, value)) * 100) / 100;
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

  const activeStudents = getActiveStudentsOrdered(students);
  const maleCount = activeStudents.filter((s) => s.gender === 'ប្រុស').length;
  const femaleCount = activeStudents.filter((s) => s.gender === 'ស្រី').length;

  const trimmedSubject = subjectName?.trim() ?? '';

  // Never attach the homeroom teacher's saved signature image onto a subject-teacher sheet.
  const effectiveSignOptions = signOptions
    ? { ...signOptions, teacherSignature: undefined }
    : undefined;

  const rowsPerHalf = Math.ceil(activeStudents.length / 2);
  const leftStudents = activeStudents.slice(0, rowsPerHalf);
  const rightStudents = activeStudents.slice(rowsPerHalf);

  const rowMm = clampRowMm(AVAILABLE_ROWS_HEIGHT_MM / Math.max(1, rowsPerHalf));
  const isDense = rowsPerHalf > 24;
  const nameBasePt = isDense ? 8.0 : 8.8;
  const cellPadY = isDense ? 'py-0' : 'py-0.5';
  const genderFontPt = isDense ? 7.8 : 8.3;
  const signGapMm = rowsPerHalf > 26 ? 16 : 20;

  const renderHalfHeaders = (isLeft: boolean) => (
    <>
      <th
        className={`border border-black px-0.5 py-1 text-center whitespace-nowrap ${
          !isLeft ? 'border-l-2' : ''
        }`}
      >
        ល.រ
      </th>
      <th className="border border-black px-1.5 py-1 text-left">គោត្តនាម និងនាម</th>
      <th className="border border-black px-0.5 py-1 text-center whitespace-nowrap">ភេទ</th>
      <th className="border border-black px-1 py-1 text-center whitespace-nowrap">ពិន្ទុ</th>
      <th
        className={`border border-black px-1 py-1 text-center whitespace-nowrap ${
          isLeft ? 'border-r-2' : ''
        }`}
      >
        ផ្សេងៗ
      </th>
    </>
  );

  const renderHalfCells = (student: Student | undefined, rowNumber: number, isLeft: boolean) => {
    if (!student) {
      return (
        <>
          <td
            className={`border border-black px-0.5 ${cellPadY} text-center whitespace-nowrap ${
              !isLeft ? 'border-l-2' : ''
            }`}
          />
          <td className={`border border-black px-1.5 ${cellPadY}`} />
          <td className={`border border-black px-0.5 ${cellPadY}`} />
          <td className={`border border-black px-1 ${cellPadY}`} />
          <td
            className={`border border-black px-1 ${cellPadY} ${isLeft ? 'border-r-2' : ''}`}
          />
        </>
      );
    }

    return (
      <>
        <td
          className={`border border-black px-0.5 ${cellPadY} text-center whitespace-nowrap ${
            !isLeft ? 'border-l-2' : ''
          }`}
        >
          {fmt(rowNumber)}
        </td>
        <td className={`border border-black px-1.5 ${cellPadY} font-bold`}>
          <FitText
            text={student.nameKm}
            basePt={nameBasePt}
            minPt={6.5}
            wrapMinPt={5.4}
            lineHeight={isDense ? 1.15 : 1.2}
          />
        </td>
        <td
          className={`border border-black px-0.5 ${cellPadY} text-center whitespace-nowrap`}
          style={{ fontSize: `${genderFontPt}pt` }}
        >
          {student.gender}
        </td>
        <td className={`border border-black px-1 ${cellPadY}`} />
        <td
          className={`border border-black px-1 ${cellPadY} ${isLeft ? 'border-r-2' : ''}`}
        />
      </>
    );
  };

  return (
    <div className="bg-white text-black font-battambang">
      <div
        data-print-page
        style={{
          width: '210mm',
          height: '297mm',
          padding: '8mm 10mm',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          color: '#000000',
          fontFamily: BATTAMBANG_FONT,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div>
          <DocumentHeader profile={profile} compact />

          <div
            className="grid items-start mb-1.5"
            style={{ gridTemplateColumns: '1fr auto 1fr' }}
          >
            <div />
            <div className="text-center">
              <h2
                style={{ fontFamily: MOUL_FONT }}
                className="text-[11pt] font-normal whitespace-nowrap"
              >
                បញ្ជីពិន្ទុសិស្សថ្នាក់ទី {cls.name}
              </h2>
              <AcademicYearLine academicYear={cls.academicYear} />
            </div>

            <div className="flex justify-end">
              <table className="border-collapse text-[8.5pt]">
                <thead>
                  <tr>
                    <th className="border border-black px-2 py-0.5 font-bold bg-slate-100">
                      ប្រុស
                    </th>
                    <th className="border border-black px-2 py-0.5 font-bold bg-slate-100">
                      ស្រី
                    </th>
                    <th className="border border-black px-2 py-0.5 font-bold bg-slate-100">
                      សរុប
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-black px-2 py-0.5 text-center font-bold">
                      {fmt(maleCount)}
                    </td>
                    <td className="border border-black px-2 py-0.5 text-center font-bold">
                      {fmt(femaleCount)}
                    </td>
                    <td className="border border-black px-2 py-0.5 text-center font-bold">
                      {fmt(activeStudents.length)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="text-[10.5pt] mb-2">
            មុខវិជ្ជា៖{' '}
            {trimmedSubject ? <strong>{trimmedSubject}</strong> : <span>……………………………</span>}
          </div>

          <table
            className="w-full table-fixed border-collapse"
            style={{ fontSize: `${isDense ? 8.0 : 8.8}pt` }}
          >
            <colgroup>
              <col style={{ width: '8mm' }} />
              <col style={{ width: '44mm' }} />
              <col style={{ width: '9mm' }} />
              <col style={{ width: '15mm' }} />
              <col style={{ width: '19mm' }} />
              <col style={{ width: '8mm' }} />
              <col style={{ width: '44mm' }} />
              <col style={{ width: '9mm' }} />
              <col style={{ width: '15mm' }} />
              <col style={{ width: '19mm' }} />
            </colgroup>
            <thead>
              <tr className="bg-slate-100">
                {renderHalfHeaders(true)}
                {renderHalfHeaders(false)}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rowsPerHalf }, (_, idx) => {
                const left = leftStudents[idx];
                const right = rightStudents[idx];
                return (
                  <tr key={left?.id ?? left?.studentId ?? idx} style={{ height: `${rowMm}mm` }}>
                    {renderHalfCells(left, idx + 1, true)}
                    {renderHalfCells(right, rowsPerHalf + idx + 1, false)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: '2.5mm' }}>
          <DocumentSignature
            profile={profile}
            signOptions={effectiveSignOptions}
            teacherTitle="គ្រូមុខវិជ្ជា"
            teacherName=""
            hideTeacherSignature
            fontSizePt={9.5}
            gapMm={signGapMm}
          />
        </div>
      </div>
    </div>
  );
};
