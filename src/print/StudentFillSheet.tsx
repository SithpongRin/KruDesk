import React from 'react';
import type { Profile, SchoolClass, Student } from '../types/domain';
import { toArabicNumerals, toKhmerNumerals } from '../utils/khmerNumerals';
import { FILL_SHEET_MONTHS, FILL_SHEET_SUBJECTS } from '../lib/studentFillSheet';
import { DocumentHeader } from './DocumentHeader';
import { RotatedHeaderText } from './RotatedHeaderText';

const MOUL = "'Moul', 'Khmer OS Muol Light', serif";
const BATTAMBANG = "'Battambang', 'Khmer OS Battambang', sans-serif";

export interface StudentFillSheetProps {
  cls: SchoolClass;
  profile: Profile;
  /** One landscape A4 page is rendered per student. */
  students: Student[];
  useKhmerDigits?: boolean;
  /** One sheet with every header field empty (dotted lines to write on), whatever `students` holds. */
  blank?: boolean;
}

const cell: React.CSSProperties = { border: '0.3mm solid #000', padding: 0, textAlign: 'center', verticalAlign: 'middle' };
const dashedLeft: React.CSSProperties = { borderLeft: '0.3mm dashed #000' };

const Dots: React.FC<{ w?: number; children?: React.ReactNode }> = ({ w = 28, children }) => (
  <span
    style={{
      display: 'inline-block',
      minWidth: `${w}mm`,
      borderBottom: '0.3mm dotted #000',
      textAlign: 'center',
      lineHeight: 1.7,
      padding: '0 1.5mm',
    }}
  >
    {children ?? '\u00A0'}
  </span>
);

/** A value filled from the roster is printed plain; only fields left empty keep the dotted line. */
const Field: React.FC<{ w: number; value?: string; attr: string }> = ({ w, value, attr }) =>
  value ? (
    <span {...{ [attr]: '' }} style={{ padding: '0 1.5mm', lineHeight: 1.7 }}>
      {value}
    </span>
  ) : (
    <Dots w={w} />
  );

/** The class / name / birth-date line: the only part of the sheet that changes from student to student. */
const FillHeaderRow: React.FC<{
  cls: SchoolClass;
  student: Student;
  fmt: (v: string | number) => string;
  blank?: boolean;
}> = ({ cls, student, fmt, blank }) => (
    <div data-fill-dynamic className="flex items-end justify-between" style={{ marginBottom: '2mm', lineHeight: 1.7 }}>
      <span>
        <b>ថ្នាក់ទី៖</b> <Field w={22} attr="data-fill-class" value={blank ? '' : cls.name} />
      </span>
      <span>
        <b>សិស្សឈ្មោះ៖</b> <Field w={55} attr="data-fill-name" value={blank ? '' : student.nameKm} />
      </span>
      <span>
        <b>ភេទ៖</b> <Dots w={16} />
      </span>
      <span>
        <b>ថ្ងៃ ខែ ឆ្នាំកំណើត៖</b> <Field w={34} attr="data-fill-dob" value={blank || !student.dateOfBirth ? '' : fmt(student.dateOfBirth)} />
      </span>
      <span>
        <b>លេខទូរស័ព្ទ៖</b> <Dots w={34} />
      </span>
    </div>
);

const FillPage: React.FC<{
  cls: SchoolClass;
  profile: Profile;
  student: Student;
  fmt: (v: string | number) => string;
  blank?: boolean;
}> = ({ cls, profile, student, fmt, blank }) => {
  // 11 months + year-end level, each: plan (1 col) + actual (score, level)
  const groups = [...FILL_SHEET_MONTHS, 'កម្រិតពិន្ទុចុងឆ្នាំ'];
  let n = 3;
  const nums: number[][] = groups.map(() => [++n, ++n, ++n]);
  const rows = FILL_SHEET_SUBJECTS;
  return (
    <div
      data-print-page
      data-fill-sheet
      className="relative overflow-hidden bg-white"
      style={{
        width: '297mm',
        height: '210mm',
        padding: '8mm 10mm 7mm 10mm',
        boxSizing: 'border-box',
        color: '#000',
        fontFamily: BATTAMBANG,
        fontSize: '9pt',
        pageBreakAfter: 'always',
        breakAfter: 'page',
      }}
    >
      <DocumentHeader profile={profile} compact />
      <div className="text-center" style={{ fontFamily: MOUL, fontSize: '10.5pt', margin: '1mm 0 2mm' }}>
        ផែនការរៀនសូត្រសិក្សាប្រចាំឆ្នាំ របស់សិស្សម្នាក់ៗ
      </div>
      <FillHeaderRow cls={cls} student={student} fmt={fmt} blank={blank} />

      <table data-fill-grid style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: '8pt' }}>
        <colgroup>
          <col style={{ width: '25mm' }} />
          <col />
          <col />
          {groups.flatMap((_, g) => [<col key={`a${g}`} />, <col key={`b${g}`} />, <col key={`c${g}`} />])}
        </colgroup>
        <thead style={{ fontWeight: 700 }}>
          <tr style={{ height: '6mm' }}>
            <th rowSpan={3} style={cell}>មុខវិជ្ជា</th>
            <th rowSpan={2} colSpan={2} style={cell}>ពិន្ទុដើមឆ្នាំ</th>
            {groups.map((g) => (
              <th key={g} colSpan={3} style={cell}>{g}</th>
            ))}
          </tr>
          <tr style={{ height: '13mm' }}>
            {groups.map((g) => (
              <React.Fragment key={g}>
                <th style={cell}><RotatedHeaderText text="ផែនការ" heightMm={12} fontSizePt={7} /></th>
                <th colSpan={2} style={cell}><RotatedHeaderText text="ជាក់ស្តែង" heightMm={12} fontSizePt={7} /></th>
              </React.Fragment>
            ))}
          </tr>
          <tr style={{ height: '10mm' }}>
            <th style={cell}><RotatedHeaderText text="ពិន្ទុ" heightMm={9} fontSizePt={7} /></th>
            <th style={cell}><RotatedHeaderText text="និទ្ទេស" heightMm={9} fontSizePt={7} /></th>
            {groups.map((g) => (
              <React.Fragment key={g}>
                <th style={cell}><RotatedHeaderText text="និទ្ទេស" heightMm={9} fontSizePt={7} /></th>
                <th style={{ ...cell }}><RotatedHeaderText text="ពិន្ទុ" heightMm={9} fontSizePt={7} /></th>
                <th style={{ ...cell, ...dashedLeft }}><RotatedHeaderText text="និទ្ទេស" heightMm={9} fontSizePt={7} /></th>
              </React.Fragment>
            ))}
          </tr>
          <tr style={{ height: '4.5mm', fontWeight: 400, fontSize: '6.5pt' }}>
            <td style={cell}>{fmt(1)}</td>
            <td style={cell}>{fmt(2)}</td>
            <td style={cell}>{fmt(3)}</td>
            {nums.flatMap((triple, g) =>
              triple.map((v, i) => (
                <td key={`${g}-${i}`} style={i === 2 ? { ...cell, ...dashedLeft } : cell}>{fmt(v)}</td>
              ))
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((subj) => (
            <tr key={subj} data-fill-row style={{ height: '8.4mm' }}>
              <td style={{ ...cell, textAlign: 'left', padding: '0 1.2mm', fontStyle: 'italic', whiteSpace: 'nowrap' }}>{subj}</td>
              <td style={cell} />
              <td style={{ ...cell, ...dashedLeft }} />
              {groups.flatMap((g) => [
                <td key={`${g}-p`} style={cell} />,
                <td key={`${g}-s`} style={cell} />,
                <td key={`${g}-l`} style={{ ...cell, ...dashedLeft }} />,
              ])}
            </tr>
          ))}
        </tbody>
      </table>

      <div
        data-fill-footer
        className="flex justify-between items-start"
        style={{ marginTop: '3mm', lineHeight: 1.7 }}
      >
        <div className="text-center" style={{ width: '70mm' }}>
          <div>បានឃើញ និង ឯកភាព</div>
          <div style={{ fontFamily: MOUL, fontSize: '9pt' }}>គ្រូបន្ទុកថ្នាក់</div>
        </div>
        <div className="text-center" style={{ width: '70mm' }}>
          <div>ហត្ថលេខា ឬស្នាមមេដៃ</div>
          <div style={{ fontFamily: MOUL, fontSize: '9pt' }}>មាតា បិតា</div>
        </div>
        <div className="text-center" style={{ width: '120mm' }}>
          <div>
            ថ្ងៃ<Dots w={22} /> ខែ<Dots w={14} /> ឆ្នាំ<Dots w={18} /> ស័ក ព.ស <Dots w={14} />
          </div>
          <div>
            <Dots w={26} />, ថ្ងៃទី<Dots w={12} /> ខែ<Dots w={16} /> ឆ្នាំ<Dots w={16} />
          </div>
          <div style={{ fontFamily: MOUL, fontSize: '9pt' }}>
            ហត្ថលេខា (សិស្ស)
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Off-screen helper for the fast PDF export: just the changing header line of every student, same
 * fonts and width as on the sheet, so the big grid is rasterized once and not once per student.
 */
export const StudentFillStrips: React.FC<{
  cls: SchoolClass;
  students: Student[];
  useKhmerDigits?: boolean;
  blank?: boolean;
}> = ({ cls, students, useKhmerDigits = true, blank }) => {
  const fmt = (v: string | number) => (useKhmerDigits ? toKhmerNumerals(v) : toArabicNumerals(String(v)));
  return (
    <div className="text-black font-battambang">
      {students.map((s) => (
        <div
          key={s.id ?? s.studentId}
          data-fill-strip
          style={{ width: '277mm', color: '#000', fontFamily: BATTAMBANG, fontSize: '9pt' }}
        >
          <FillHeaderRow cls={cls} student={s} fmt={fmt} blank={blank} />
        </div>
      ))}
    </div>
  );
};

export const StudentFillSheet: React.FC<StudentFillSheetProps> = ({ cls, profile, students, useKhmerDigits = true, blank }) => {
  const fmt = (v: string | number) => (useKhmerDigits ? toKhmerNumerals(v) : toArabicNumerals(String(v)));
  return (
    <div className="bg-white text-black font-battambang">
      {students.map((s) => (
        <FillPage key={s.id ?? s.studentId} cls={cls} profile={profile} student={s} fmt={fmt} blank={blank} />
      ))}
    </div>
  );
};
