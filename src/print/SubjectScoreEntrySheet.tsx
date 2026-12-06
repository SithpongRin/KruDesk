import React from 'react';
import type { Profile, SchoolClass, Student } from '../types/domain';
import { getActiveStudentsOrdered } from '../lib/attendance';
import { toArabicNumerals, toKhmerNumerals } from '../utils/khmerNumerals';
import { AcademicYearLine, DocumentHeader } from './DocumentHeader';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { FitText, paginateByRowHeight } from './FitText';
import { usePrintLayoutStore } from '../store/usePrintLayoutStore';

interface SubjectScoreEntrySheetProps {
  cls: SchoolClass;
  students: Student[];
  profile: Profile;
  useKhmerDigits?: boolean;
  signOptions?: DocumentSignOptions;
  subjectName?: string;
  periodLabel?: string;
}

const ROW_HEIGHT_MM = 7.5;
const MOUL_FONT = "'Moul', 'Khmer OS Muol Light', serif";
const BATTAMBANG_FONT = "'Battambang', 'Khmer OS Battambang', sans-serif";

export const SubjectScoreEntrySheet: React.FC<SubjectScoreEntrySheetProps> = ({
  cls,
  students,
  profile,
  useKhmerDigits = false,
  signOptions,
  subjectName,
  periodLabel,
}) => {
  const fmt = (val: number | string) =>
    useKhmerDigits ? toKhmerNumerals(val) : toArabicNumerals(String(val));
  const fmtHdr = (val: number | string) => toKhmerNumerals(val);

  const activeStudents = getActiveStudentsOrdered(students);
  const maleCount = activeStudents.filter((s) => s.gender === 'ប្រុស').length;
  const femaleCount = activeStudents.filter((s) => s.gender === 'ស្រី').length;

  const trimmedSubject = subjectName?.trim() ?? '';
  const trimmedPeriod = periodLabel?.trim() ?? '';

  // Never attach the homeroom teacher's saved signature image onto a subject-teacher sheet.
  const effectiveSignOptions = signOptions
    ? { ...signOptions, teacherSignature: undefined }
    : undefined;

  // «បង្រួមដាក់ក្នុង ១ ទំព័រ»: every row on one page, scaled to fit by fitPageToOnePage.
  const fitOnePage = usePrintLayoutStore((s) => s.fitOnePage);
  const splitPages = paginateByRowHeight<Student>({
    items: activeStudents,
    maxRowsPerPage: 34,
    nonLastPageBudgetMm: 255,
    lastPageBudgetMm: 215,
    firstPageExtraOverheadMm: 52,
    getRowHeightMm: () => ROW_HEIGHT_MM,
  });
  const pages = fitOnePage ? [{ items: activeStudents, startIndex: 0 }] : splitPages;

  return (
    <div className="bg-white text-black font-battambang">
      {pages.map((page, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        return (
          <div
            // Mode in the key: switching «១ ទំព័រ» remounts the page, dropping fit styles/data-fit-scale.
            key={`${fitOnePage ? 'fit' : 'flow'}-${pageIdx}`}
            data-print-page
            style={{
              width: '210mm',
              height: '297mm',
              padding: '9mm 10mm',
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
                {pageIdx === 0 && (
                  <>
                    <DocumentHeader profile={profile} compact />

                    <div
                      className="grid items-start mb-1.5"
                      style={{ gridTemplateColumns: '1fr auto 1fr' }}
                    >
                      <div />
                      <div className="text-center">
                        <h2
                          style={{ fontFamily: MOUL_FONT }}
                          className="text-[11pt] font-normal"
                        >
                          បញ្ជីពិន្ទុសិស្ស
                        </h2>
                        <div className="text-[10pt] mt-0.5">
                          ថ្នាក់ទី <strong>{cls.name}</strong>
                        </div>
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

                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[10.5pt] mb-2">
                      <div>
                        មុខវិជ្ជា៖{' '}
                        {trimmedSubject ? (
                          <strong>{trimmedSubject}</strong>
                        ) : (
                          <span>……………………………</span>
                        )}
                      </div>
                      <div>
                        ខែ/ឆមាស៖{' '}
                        {trimmedPeriod ? (
                          <strong>{trimmedPeriod}</strong>
                        ) : (
                          <span>……………………</span>
                        )}
                      </div>
                      <div>
                        ពិន្ទុពេញ៖ <span>…………</span>
                      </div>
                    </div>
                  </>
                )}

                <table className="w-full table-fixed border-collapse text-[9.5pt]">
                  <colgroup>
                    <col style={{ width: '10mm' }} />
                    <col style={{ width: '91mm' }} />
                    <col style={{ width: '12mm' }} />
                    <col style={{ width: '32mm' }} />
                    <col style={{ width: '45mm' }} />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-black px-1 py-1 text-center whitespace-nowrap">
                        ល.រ
                      </th>
                      <th className="border border-black px-2 py-1 text-left">
                        គោត្តនាម និងនាម
                      </th>
                      <th className="border border-black px-1 py-1 text-center whitespace-nowrap">
                        ភេទ
                      </th>
                      <th className="border border-black px-1 py-1 text-center">
                        ពិន្ទុ
                      </th>
                      <th className="border border-black px-2 py-1 text-left">
                        ផ្សេងៗ
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((s, idx) => (
                      <tr
                        key={s.id ?? s.studentId ?? idx}
                        style={{ height: `${ROW_HEIGHT_MM}mm` }}
                      >
                        <td className="border border-black px-1 py-0.5 text-center whitespace-nowrap">
                          {fmt(page.startIndex + idx + 1)}
                        </td>
                        <td className="border border-black px-2 py-0.5 font-bold">
                          <FitText text={s.nameKm} basePt={9.5} minPt={6.5} lineHeight={1.2} />
                        </td>
                        <td className="border border-black px-1 py-0.5 text-center whitespace-nowrap">
                          {s.gender}
                        </td>
                        <td className="border border-black px-1 py-0.5" />
                        <td className="border border-black px-2 py-0.5" />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isLastPage ? (
                <div style={{ marginTop: '3mm' }}>
                  <DocumentSignature
                    profile={profile}
                    signOptions={effectiveSignOptions}
                    teacherTitle="គ្រូមុខវិជ្ជា"
                    teacherName=""
                    hideTeacherSignature
                    fontSizePt={9.5}
                    gapMm={20}
                    middle={
                      pages.length > 1 && (
                        <div className="text-[8.5pt] text-slate-500">
                          ទំព័រ {fmtHdr(pageIdx + 1)} / {fmtHdr(pages.length)}
                        </div>
                      )
                    }
                  />
                </div>
              ) : (
                <div className="mt-auto text-center text-[8.5pt] text-slate-500 pt-2">
                  ទំព័រ {fmtHdr(pageIdx + 1)} / {fmtHdr(pages.length)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
