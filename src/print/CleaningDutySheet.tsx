import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CleaningDutyRoster, DutySession, Profile, SchoolClass, Student } from '../types/domain';
import {
  DUTY_SESSIONS,
  SESSION_LABELS,
  WEEKDAY_LABELS,
  getDisplayedWeekdays,
} from '../lib/cleaningDuty';
import { resolveFlourishUrl } from '../utils/flourishDataUris';
import { toKhmerNumerals } from '../utils/khmerNumerals';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { FitText } from './FitText';

const MOUL = "'Moul', 'Khmer OS Muol Light', serif";
const BATTAMBANG = "'Battambang', 'Khmer OS Battambang', sans-serif";
const BORDER_COLOR = '#000000';
const TEXT_COLOR = '#000000';

export interface CleaningDutySheetProps {
  cls: SchoolClass;
  profile: Profile;
  roster: CleaningDutyRoster;
  students: Student[];
  signOptions?: DocumentSignOptions;
}

export const CleaningDutySheet: React.FC<CleaningDutySheetProps> = ({
  cls,
  profile,
  roster,
  students,
  signOptions,
}) => {
  const studentMap = useMemo(() => {
    const map = new Map<number, Student>();
    for (const s of students) {
      if (s.id !== undefined) map.set(s.id, s);
    }
    return map;
  }, [students]);

  const displayedWeekdays = useMemo(() => getDisplayedWeekdays(roster), [roster]);

  const activeSessions = useMemo(
    () =>
      DUTY_SESSIONS.filter((session) => (roster.activeDays[session]?.length ?? 0) > 0).map(
        (session) => {
          const activeDaySet = new Set(roster.activeDays[session]);
          const maxCount = Math.max(
            1,
            ...roster.activeDays[session].map((day) => (roster.slots[session]?.[day] ?? []).length)
          );
          return { session, activeDaySet, rowCount: maxCount };
        }
      ),
    [roster]
  );

  // Compute total table rows (header + body across rendered sessions) to scale spacing cleanly
  const totalTableRows = useMemo(
    () => activeSessions.reduce((sum, s) => sum + 1 + s.rowCount, 0),
    [activeSessions]
  );

  const compactLevel =
    totalTableRows > 24 ? 3 : totalTableRows > 18 ? 2 : totalTableRows > 14 ? 1 : 0;

  const rowFontPt = compactLevel === 3 ? 8.0 : compactLevel === 2 ? 8.8 : compactLevel === 1 ? 9.5 : 10.2;
  const headerFontPt = compactLevel >= 2 ? 8.8 : 9.5;
  const officerFontPt = compactLevel >= 2 ? 9.2 : 10.0;
  const cellPadY =
    compactLevel === 3
      ? '0.7mm'
      : compactLevel === 2
        ? '1.0mm'
        : compactLevel === 1
          ? '1.4mm'
          : '1.8mm';
  const sessionGapMm = compactLevel >= 2 ? 3.5 : 5.5;
  const sigGapMm = compactLevel === 3 ? 12 : compactLevel === 2 ? 14 : compactLevel === 1 ? 16 : 18;
  const sigFontPt = compactLevel >= 2 ? 8.8 : 9.5;

  // Auto-fit scale guard so large classes never overflow 1 A4 Portrait page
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
  }, [cls, profile, roster, students, signOptions]);

  const INNER_W_MM = 182; // 210mm - 14mm left - 14mm right
  const NUM_COL_MM = 11;
  const dayColWidth = `calc((100% - ${NUM_COL_MM}mm) / ${displayedWeekdays.length})`;

  const renderSessionTable = (
    session: DutySession,
    activeDaySet: Set<string>,
    rowCount: number
  ) => (
    <div key={session} style={{ marginTop: `${sessionGapMm}mm` }}>
      <div
        className="font-bold text-left"
        style={{
          fontFamily: MOUL,
          fontSize: `${headerFontPt + 0.5}pt`,
          color: TEXT_COLOR,
          marginBottom: '1.5mm',
        }}
      >
        {SESSION_LABELS[session]}
      </div>

      <table
        data-session-table={session}
        className="w-full border-collapse bg-white"
        style={{
          tableLayout: 'fixed',
          border: `1px solid ${BORDER_COLOR}`,
          color: TEXT_COLOR,
          fontFamily: BATTAMBANG,
          fontSize: `${rowFontPt}pt`,
        }}
      >
        <colgroup>
          <col style={{ width: `${NUM_COL_MM}mm` }} />
          {displayedWeekdays.map((day) => (
            <col key={day} style={{ width: dayColWidth }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th
              className="text-center font-normal align-middle"
              style={{
                fontFamily: MOUL,
                fontSize: `${headerFontPt}pt`,
                border: `1px solid ${BORDER_COLOR}`,
                padding: `${cellPadY} 1mm`,
              }}
            >
              ល.រ
            </th>
            {displayedWeekdays.map((day) => (
              <th
                key={day}
                className="text-center font-normal align-middle"
                style={{
                  fontFamily: MOUL,
                  fontSize: `${headerFontPt}pt`,
                  border: `1px solid ${BORDER_COLOR}`,
                  padding: `${cellPadY} 1mm`,
                }}
              >
                {WEEKDAY_LABELS[day]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rowCount }, (_, rowIdx) => (
            <tr key={`${session}-row-${rowIdx}`}>
              <td
                className="text-center align-middle"
                style={{
                  fontFamily: MOUL,
                  fontSize: `${headerFontPt}pt`,
                  border: `1px solid ${BORDER_COLOR}`,
                  padding: `${cellPadY} 1mm`,
                }}
              >
                {toKhmerNumerals(rowIdx + 1)}
              </td>
              {displayedWeekdays.map((day) => {
                const isDayActive = activeDaySet.has(day);
                const studentId = isDayActive ? roster.slots[session]?.[day]?.[rowIdx] : undefined;
                const student = studentId !== undefined ? studentMap.get(studentId) : undefined;
                return (
                  <td
                    key={day}
                    className="text-center align-middle"
                    style={{
                      border: `1px solid ${BORDER_COLOR}`,
                      padding: `${cellPadY} 1.2mm`,
                    }}
                  >
                    <FitText
                      text={student?.nameKm ?? '\u00A0'}
                      basePt={rowFontPt}
                      minPt={6}
                      wrapMinPt={5.5}
                      maxLines={1}
                      className="text-center"
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="bg-white text-black font-battambang">
      <div
        ref={pageRef}
        data-print-page
        data-fit-scale={String(fitScale)}
        className="relative overflow-hidden bg-white"
        style={{
          width: '210mm',
          height: '297mm',
          padding: '12mm 14mm 10mm 14mm',
          boxSizing: 'border-box',
          color: TEXT_COLOR,
          fontFamily: BATTAMBANG,
        }}
      >
        <div
          ref={contentRef}
          style={{
            width: `${INNER_W_MM}mm`,
            ...(fitScale < 1
              ? { transform: `scale(${fitScale})`, transformOrigin: 'top center' }
              : undefined),
          }}
        >
          {/* National Header */}
          <div className="text-center leading-snug">
            <div style={{ fontFamily: MOUL, fontSize: '11pt', color: TEXT_COLOR }}>
              ព្រះរាជាណាចក្រកម្ពុជា
            </div>
            <div className="mt-0.5" style={{ fontFamily: MOUL, fontSize: '10.5pt', color: TEXT_COLOR }}>
              ជាតិ សាសនា ព្រះមហាក្សត្រ
            </div>
            <div className="flex justify-center mt-0.5">
              <img
                src={resolveFlourishUrl('1')}
                alt=""
                data-flourish=""
                className="w-auto object-contain"
                style={{ height: '4.2mm', filter: 'grayscale(1) brightness(0)' }}
              />
            </div>
          </div>

          {/* School Name (Left, Moul) */}
          <div
            className="text-left mt-1"
            style={{ fontFamily: MOUL, fontSize: '10pt', color: TEXT_COLOR }}
          >
            {profile.schoolName}
          </div>

          {/* Document Title & Academic Year (Centered, Moul) */}
          <div className="text-center leading-snug mt-2">
            <h2
              className="font-normal m-0"
              style={{ fontFamily: MOUL, fontSize: '11.5pt', color: TEXT_COLOR }}
            >
              វេនសម្អាតថ្នាក់ទី {cls.name}
            </h2>
            <div
              className="mt-1"
              style={{ fontFamily: MOUL, fontSize: '10.5pt', color: TEXT_COLOR }}
            >
              ឆ្នាំសិក្សា {toKhmerNumerals(cls.academicYear)}
            </div>
          </div>

          {/* Officers Block (3 rows, 3 aligned columns) */}
          <div
            data-officers-block=""
            className="mt-3 space-y-1"
            style={{
              fontFamily: BATTAMBANG,
              fontSize: `${officerFontPt}pt`,
              color: TEXT_COLOR,
            }}
          >
            {roster.officers.map((officer, idx) => {
              const st = officer.studentId !== null ? studentMap.get(officer.studentId) : undefined;
              return (
                <div
                  key={`officer-row-${idx}`}
                  className="grid items-baseline"
                  style={{ gridTemplateColumns: '1.35fr 0.85fr 1.3fr', columnGap: '4mm' }}
                >
                  <div>- ឈ្មោះ: {st?.nameKm ?? '........................'}</div>
                  <div>{officer.roleLabel}</div>
                  <div>{officer.dutyLabel}</div>
                </div>
              );
            })}
          </div>

          {/* Session Tables */}
          {activeSessions.map(({ session, activeDaySet, rowCount }) =>
            renderSessionTable(session, activeDaySet, rowCount)
          )}

          {/* Bottom Signature Block */}
          <div style={{ marginTop: `${compactLevel >= 2 ? 4 : 6}mm` }}>
            <DocumentSignature
              profile={profile}
              signOptions={signOptions}
              gapMm={sigGapMm}
              fontSizePt={sigFontPt}
              color={TEXT_COLOR}
              ptMm={1}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
