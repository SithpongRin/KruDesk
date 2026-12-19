import React, { useLayoutEffect, useRef, useState } from 'react';
import type { ClassCommittee, ClassCommitteeMember, Profile, SchoolClass } from '../types/domain';
import { toKhmerNumerals } from '../utils/khmerNumerals';
import { DocumentHeader, formatAcademicYearKm } from './DocumentHeader';
import { DocumentSignature, type DocumentSignOptions } from './DocumentSignature';
import { KHMER_LINE_HEIGHT, khmerRowHeightMm } from './FitText';
import {
  COMMITTEE_KIND_LABEL,
  COMMITTEE_MONTHS,
  memberDisplayName,
  resolveIntro,
} from '../lib/classCommittee';

const MOUL = "'Moul', 'Khmer OS Muol Light', serif";
const BATTAMBANG = "'Battambang', 'Khmer OS Battambang', sans-serif";
const NAVY = '#0b2a6b';
const BLUE = '#1f5fa8';
const GREEN = '#0f8a3c';
const PURPLE = '#5b2a86';
const RED = '#e11d1d';
const SKY = '#00b0f0';

export interface ClassCommitteeSheetProps {
  cls: SchoolClass;
  profile: Profile;
  committee: ClassCommittee;
  signOptions?: DocumentSignOptions;
}

/** One A4 page that shrinks its content (never grows) so it can never spill onto a 4th page. */
const FitPage: React.FC<{
  children: React.ReactNode;
  deps: unknown[];
  isLast: boolean;
  page: number;
}> = ({ children, deps, isLast, page }) => {
  const pageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(1);
  useLayoutEffect(() => {
    const el = pageRef.current;
    const content = contentRef.current;
    if (!el || !content) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const available =
        el.clientHeight - parseFloat(cs.paddingTop || '0') - parseFloat(cs.paddingBottom || '0');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return (
    <div
      ref={pageRef}
      data-print-page
      data-committee-page={page}
      data-fit-scale={String(fitScale)}
      className="relative overflow-hidden bg-white"
      style={{
        width: '210mm',
        height: '297mm',
        padding: '12mm 14mm 10mm 14mm',
        boxSizing: 'border-box',
        color: '#000000',
        fontFamily: BATTAMBANG,
        pageBreakAfter: isLast ? 'auto' : 'always',
      }}
    >
      <div
        ref={contentRef}
        style={{
          width: '182mm',
          ...(fitScale < 1 ? { transform: `scale(${fitScale})`, transformOrigin: 'top center' } : undefined),
        }}
      >
        {children}
      </div>
    </div>
  );
};

const Arrow: React.FC<{ heightMm: number }> = ({ heightMm }) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
    <div style={{ width: '1.2mm', height: `${heightMm - 3}mm`, background: NAVY }} />
    <div
      style={{
        width: 0,
        height: 0,
        borderLeft: '2.2mm solid transparent',
        borderRight: '2.2mm solid transparent',
        borderTop: `3mm solid ${NAVY}`,
      }}
    />
  </div>
);

const OrgBox: React.FC<{
  group: string;
  name: string;
  role: string;
  widthMm?: number;
  heightMm: number;
  data: string;
  fontPt?: number;
}> = ({ group, name, role, widthMm, heightMm, data, fontPt = 9.5 }) => (
  <div
    data-org-box={data}
    style={{
      width: widthMm ? `${widthMm}mm` : undefined,
      flex: widthMm ? undefined : 1,
      minWidth: 0,
      height: `${heightMm}mm`,
      boxSizing: 'border-box',
      border: `0.35mm solid ${NAVY}`,
      borderRadius: '1.2mm',
      background: 'linear-gradient(180deg, #f4f8ff 0%, #ffffff 45%)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      alignItems: 'center',
      textAlign: 'center',
      padding: '3mm 1.5mm 3mm',
      lineHeight: KHMER_LINE_HEIGHT,
    }}
  >
    <div style={{ fontFamily: MOUL, fontSize: `${fontPt}pt`, color: '#000000', lineHeight: 1.8 }}>{group}</div>
    <div style={{ width: '100%' }}>
      <div style={{ fontFamily: MOUL, fontSize: `${fontPt}pt`, color: PURPLE, lineHeight: 1.8, minHeight: '1.8em' }}>
        {name || ' '}
      </div>
      <div style={{ fontFamily: MOUL, fontSize: `${fontPt}pt`, color: GREEN, lineHeight: 1.8 }}>{role || ' '}</div>
    </div>
  </div>
);

const MemberDetail: React.FC<{
  index: number;
  member: ClassCommitteeMember;
  profile: Profile;
}> = ({ index, member, profile }) => {
  const name = memberDisplayName(member, profile);
  const labelStyle: React.CSSProperties = { fontFamily: MOUL, color: NAVY };
  return (
    <div style={{ marginBottom: '3mm', breakInside: 'avoid', lineHeight: KHMER_LINE_HEIGHT }} data-committee-member="">
      <div style={{ display: 'grid', gridTemplateColumns: '40mm 1fr', columnGap: '1mm' }}>
        <div style={{ ...labelStyle, fontSize: '11pt' }}>
          <span style={{ color: RED }}>{toKhmerNumerals(index + 1)}-</span>ឈ្មោះ៖
        </div>
        <div style={{ display: 'flex', gap: '8mm', fontSize: '11pt' }}>
          <span style={{ fontFamily: MOUL, color: NAVY, minWidth: '44mm' }}>{name || '……………………'}</span>
          <span style={{ color: NAVY }}>ភេទ {member.gender || '……'}</span>
          <span style={{ color: NAVY }}>អាយុ៖ {member.age ? `${toKhmerNumerals(member.age)} ឆ្នាំ` : '……… ឆ្នាំ'}</span>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '40mm 1fr', columnGap: '1mm', fontSize: '11pt' }}>
        <div style={{ ...labelStyle, paddingLeft: '5mm' }}>
          ជា <span style={{ color: PURPLE }}>{member.role}</span>
        </div>
        <div style={{ color: NAVY }}>{member.responsibility}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '40mm 1fr', columnGap: '1mm', fontSize: '11pt' }}>
        <div style={{ ...labelStyle, paddingLeft: '5mm', whiteSpace: 'nowrap' }}>មុខងារបច្ចុប្បន្ន៖</div>
        <div style={{ fontFamily: MOUL, color: PURPLE, fontSize: '10pt' }}>{member.occupation}</div>
      </div>
    </div>
  );
};

export const ClassCommitteeSheet: React.FC<ClassCommitteeSheetProps> = ({
  cls,
  profile,
  committee,
  signOptions,
}) => {
  const chair = committee.members[0];
  const teacher = committee.members[1];
  const others = committee.members.slice(2);
  const intro = resolveIntro(committee, cls, profile);
  const deps = [cls, profile, committee, signOptions];

  const monthCols = Array.from({ length: COMMITTEE_MONTHS }, (_, i) => i + 1);
  const rowFontPt = committee.activities.length > 12 ? 9 : 10;
  const rowMm = khmerRowHeightMm(rowFontPt) + 1.5;
  const tdBase: React.CSSProperties = {
    border: `0.3mm solid ${NAVY}`,
    padding: '0.6mm 1.6mm',
    lineHeight: KHMER_LINE_HEIGHT,
    height: `${rowMm}mm`,
    verticalAlign: 'middle',
  };

  return (
    <div className="bg-white text-black font-battambang">
      {/* Page 1: organisation chart */}
      <FitPage page={1} isLast={false} deps={deps}>
        <DocumentHeader profile={profile} />
        <div className="text-center" style={{ marginTop: '4mm' }}>
          <h2 className="m-0 font-normal" style={{ fontFamily: MOUL, fontSize: '17pt', color: BLUE, lineHeight: 1.9 }}>
            គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន
          </h2>
          <div style={{ fontFamily: MOUL, fontSize: '15pt', color: RED, lineHeight: 1.9 }}>ថ្នាក់ទី {cls.name}</div>
          <div style={{ fontFamily: MOUL, fontSize: '14pt', color: BLUE, lineHeight: 1.9 }}>
            ឆ្នាំសិក្សា {formatAcademicYearKm(cls.academicYear)}
          </div>
          <div style={{ fontFamily: MOUL, fontSize: '14pt', color: BLUE, lineHeight: 1.9 }}>
            របនាសម្ព័ន្ធគណៈកម្មការថ្នាក់រៀន
          </div>
        </div>

        <div style={{ marginTop: '6mm', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <OrgBox
            data="chair"
            widthMm={52}
            heightMm={62}
            group={COMMITTEE_KIND_LABEL[chair.kind]}
            name={memberDisplayName(chair, profile)}
            role={chair.role}
          />
          <Arrow heightMm={11} />
          <OrgBox
            data="teacher"
            widthMm={52}
            heightMm={62}
            group={COMMITTEE_KIND_LABEL.teacher}
            name={memberDisplayName(teacher, profile)}
            role={teacher.role}
          />
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: '1.2mm', height: '6mm', background: NAVY }} />
          </div>
          <div style={{ width: `${Math.min(100, others.length * 19)}%`, height: '1.2mm', background: NAVY }} />
          <div style={{ width: '100%', display: 'flex', gap: '1mm' }}>
            {others.map((m, i) => (
              <div key={`arrow-${i}`} style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                <Arrow heightMm={8} />
              </div>
            ))}
          </div>
          <div style={{ width: '100%', display: 'flex', gap: '1mm' }}>
            {others.map((m, i) => (
              <OrgBox
                key={`box-${i}`}
                data="member"
                heightMm={52}
                fontPt={others.length > 6 ? 7 : others.length > 5 ? 8 : 9}
                group={COMMITTEE_KIND_LABEL[m.kind]}
                name={memberDisplayName(m, profile)}
                role={m.role}
              />
            ))}
          </div>
        </div>
      </FitPage>

      {/* Page 2: intro and member details */}
      <FitPage page={2} isLast={false} deps={deps}>
        <p
          data-committee-intro=""
          style={{
            margin: '8mm 0 8mm',
            textIndent: '12mm',
            fontSize: '11pt',
            lineHeight: 1.9,
            textAlign: 'justify',
            color: NAVY,
          }}
        >
          {intro}
        </p>
        <h3 style={{ fontFamily: MOUL, fontSize: '12pt', color: GREEN, margin: '0 0 3mm', lineHeight: 1.9, fontWeight: 400 }}>
          សមាសភាពគណៈកម្មការទាំង {toKhmerNumerals(committee.members.length)}រូប រួមមាន៖
        </h3>
        {committee.members.map((m, i) => (
          <MemberDetail key={`m-${i}`} index={i} member={m} profile={profile} />
        ))}
      </FitPage>

      {/* Page 3: yearly activity plan */}
      <FitPage page={3} isLast deps={deps}>
        <h3
          className="text-center"
          style={{ fontFamily: MOUL, fontSize: '14pt', color: GREEN, margin: '2mm 0 4mm', lineHeight: 1.9, fontWeight: 400 }}
        >
          តារាងផែនការសកម្មភាពប្រចាំឆ្នាំ
        </h3>
        <table
          data-committee-plan=""
          className="w-full border-collapse"
          style={{ tableLayout: 'fixed', border: `0.5mm solid ${NAVY}`, fontSize: `${rowFontPt}pt` }}
        >
          <colgroup>
            <col style={{ width: '70mm' }} />
            {monthCols.map((m) => (
              <col key={m} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                rowSpan={2}
                style={{ ...tdBase, fontFamily: MOUL, fontWeight: 400, color: BLUE, fontSize: '13pt', textAlign: 'center' }}
              >
                សកម្មភាព
              </th>
              <th
                colSpan={COMMITTEE_MONTHS}
                style={{ ...tdBase, fontFamily: MOUL, fontWeight: 400, color: BLUE, fontSize: '13pt', textAlign: 'center' }}
              >
                កាលវិភាគ
              </th>
            </tr>
            <tr>
              {monthCols.map((m) => (
                <th
                  key={m}
                  style={{ ...tdBase, fontFamily: MOUL, fontWeight: 400, color: PURPLE, textAlign: 'center', padding: '0.4mm' }}
                >
                  {toKhmerNumerals(m)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {committee.activities.map((a, idx) => (
              <tr key={`act-${idx}`} style={{ breakInside: 'avoid' }}>
                <td style={{ ...tdBase, color: PURPLE }}>
                  {toKhmerNumerals(idx + 1)}. {a.title}
                </td>
                {monthCols.map((m) => (
                  <td
                    key={m}
                    data-plan-cell={a.months.includes(m) ? 'on' : 'off'}
                    style={{ ...tdBase, padding: 0, background: a.months.includes(m) ? SKY : '#ffffff' }}
                  >
                    {' '}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginTop: '8mm' }}>
          <DocumentSignature
            profile={profile}
            signOptions={signOptions}
            approverTitle="គណៈកម្មការគ្រប់គ្រងសាលារៀន"
            teacherTitle="គ្រូបន្ទុកថ្នាក់"
            gapMm={22}
            fontSizePt={10}
            color="#000000"
            ptMm={1}
          />
        </div>
      </FitPage>
    </div>
  );
};
