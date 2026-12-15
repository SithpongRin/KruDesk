import type { Student } from '../../types/domain';

export interface ClassRoster {
  active: Student[];
  dropped: Student[];
  transferred: Student[];
}

const byOrder = (a: Student, b: Student) =>
  (a.order ?? 0) - (b.order ?? 0) || a.nameKm.localeCompare(b.nameKm);

/** Splits one class's students by status so the AI can tell the full roster apart from score/attendance rows. */
export function splitRoster(students: Student[], classId: number): ClassRoster {
  const roster: ClassRoster = { active: [], dropped: [], transferred: [] };
  for (const s of students) {
    if (s.classId !== classId) continue;
    if (s.status === 'dropped') roster.dropped.push(s);
    else if (s.status === 'transferred') roster.transferred.push(s);
    else roster.active.push(s);
  }
  roster.active.sort(byOrder);
  roster.dropped.sort(byOrder);
  roster.transferred.sort(byOrder);
  return roster;
}

export function rosterTotal(roster: ClassRoster): number {
  return roster.active.length + roster.dropped.length + roster.transferred.length;
}

export function rosterHeader(roster: ClassRoster): string {
  const parts = [`សិស្សសរុប ${rosterTotal(roster)} នាក់`, `សកម្ម ${roster.active.length}`];
  if (roster.dropped.length > 0) parts.push(`បោះបង់ ${roster.dropped.length}`);
  if (roster.transferred.length > 0) parts.push(`ផ្ទេរ ${roster.transferred.length}`);
  return parts.join(', ');
}

export function rosterListLines(roster: ClassRoster, max: number): string[] {
  const all = [...roster.active, ...roster.dropped, ...roster.transferred];
  const shown = all.slice(0, max);
  const lines = shown.map((st) => {
    const suffix =
      st.status === 'dropped' ? ' — បោះបង់' : st.status === 'transferred' ? ' — ផ្ទេរ' : '';
    return `    - ${st.nameKm} (${st.studentId})${suffix}`;
  });
  if (all.length > max) lines.push(`    (បានបង្ហាញតែ ${max}/${all.length} សិស្ស)`);
  return lines;
}
