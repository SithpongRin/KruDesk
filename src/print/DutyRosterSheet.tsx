import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DutyRosterEntry, Profile, SchoolClass, Student } from '../types/domain';
import { toKhmerNumerals } from '../utils/khmerNumerals';
import { DocumentHeader } from './DocumentHeader';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { parseDutyLine } from '../lib/dutyRoster';
import { KHMER_LINE_HEIGHT, khmerRowHeightMm } from './FitText';

const MOUL = "'Moul', 'Khmer OS Muol Light', serif";
const BATTAMBANG = "'Battambang', 'Khmer OS Battambang', sans-serif";
const BORDER = '1px solid #000000';

export interface DutyRosterSheetProps {
  cls: SchoolClass;
  profile: Profile;
  entries: DutyRosterEntry[];
  students: Student[];
  signOptions?: DocumentSignOptions;
}

/** Duty text line by line; a bullet line hangs so wrapped text lines up after the bullet. */
const DutyLines: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return <>{' '}</>;
  return (
    <>
      {text.split('\n').map((line, i) => {
        const { bullet, text: body } = parseDutyLine(line);
        if (!bullet) {
          return (
            <div key={i} data-duty-line="" style={{ minHeight: '1em', whiteSpace: 'pre-wrap' }}>
              {line}
            </div>
          );
        }
        return (
          <div key={i} data-duty-line="" data-duty-bullet={bullet} style={{ display: 'flex', gap: '1.5mm' }}>
            <span style={{ flex: 'none' }}>{bullet}</span>
            <span style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-wrap' }}>{body}</span>
          </div>
        );
      })}
    </>
  );
};

export const DutyRosterSheet: React.FC<DutyRosterSheetProps> = ({
  cls,
  profile,
  entries,
  students,
  signOptions,
}) => {
  const studentMap = useMemo(() => {
    const map = new Map<number, Student>();
    for (const s of students) if (s.id !== undefined) map.set(s.id, s);
    return map;
  }, [students]);

  // Long duty text wraps to a few lines, so the font eases down when the list is long.
  const rowFontPt = entries.length > 14 ? 9 : entries.length > 10 ? 10 : 11;
  const minRowMm = khmerRowHeightMm(rowFontPt);

  // Safety net: if a very long list would run past the page, shrink it to fit one A4 page.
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
  }, [cls, profile, entries, students, signOptions]);

  const cell: React.CSSProperties = {
    border: BORDER,
    padding: '0.6mm 1.6mm',
    lineHeight: KHMER_LINE_HEIGHT,
    height: `${minRowMm}mm`,
    verticalAlign: 'middle',
  };
  const headCell: React.CSSProperties = {
    ...cell,
    fontFamily: MOUL,
    fontWeight: 400,
    fontSize: `${Math.min(rowFontPt, 10)}pt`,
    textAlign: 'center',
    padding: '1.2mm 1.6mm',
  };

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
          padding: '14mm 14mm 12mm 14mm',
          boxSizing: 'border-box',
          color: '#000000',
          fontFamily: BATTAMBANG,
        }}
      >
        <div
          ref={contentRef}
          style={{
            width: '182mm',
            ...(fitScale < 1
              ? { transform: `scale(${fitScale})`, transformOrigin: 'top center' }
              : undefined),
          }}
        >
          <DocumentHeader profile={profile} />

          <h2
            className="text-center font-normal m-0"
            style={{ fontFamily: MOUL, fontSize: '12pt', margin: '3mm 0 4mm', lineHeight: 1.8 }}
          >
            បំណែងចែកភារកិច្ចថ្នាក់ទី {cls.name}
          </h2>

          <table
            data-duty-roster-table=""
            className="w-full border-collapse"
            style={{
              tableLayout: 'fixed',
              border: BORDER,
              fontFamily: BATTAMBANG,
              fontSize: `${rowFontPt}pt`,
            }}
          >
            <colgroup>
              <col style={{ width: '11mm' }} />
              <col style={{ width: '38mm' }} />
              <col style={{ width: '14mm' }} />
              <col style={{ width: '32mm' }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th style={headCell}>ល.រ</th>
                <th style={headCell}>ឈ្មោះ</th>
                <th style={headCell}>ភេទ</th>
                <th style={headCell}>តួនាទី/មុខងារ</th>
                <th style={headCell}>ភារកិច្ចទទួលខុសត្រូវ</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e, idx) => {
                const st = e.studentId !== null ? studentMap.get(e.studentId) : undefined;
                return (
                  <tr key={`duty-${idx}`} style={{ breakInside: 'avoid' }}>
                    <td style={{ ...cell, textAlign: 'center' }}>{toKhmerNumerals(idx + 1)}</td>
                    <td style={cell}>{st?.nameKm ?? ' '}</td>
                    <td style={{ ...cell, textAlign: 'center' }}>{st?.gender ?? ' '}</td>
                    <td style={{ ...cell, textAlign: 'center' }}>{e.role || ' '}</td>
                    <td style={{ ...cell, textAlign: 'left' }}><DutyLines text={e.duty} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div style={{ marginTop: '8mm' }}>
            <DocumentSignature
              profile={profile}
              signOptions={signOptions}
              teacherTitle="គ្រូបន្ទុកថ្នាក់"
              gapMm={20}
              fontSizePt={10}
              color="#000000"
              ptMm={1}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
