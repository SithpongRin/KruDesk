import type { SchoolClass, Student } from '../../types/domain';
import { toArabicNumerals } from '../../utils/khmerNumerals';

/** Zero-width characters that Khmer text often carries (word separators) but nobody sees. */
const INVISIBLE_RE = /[​-‍⁠﻿]/g;

/** Comparison form: Arabic digits, no spaces, no zero-width chars, lower case. */
export function normalizeText(value: string): string {
  return toArabicNumerals(value).replace(INVISIBLE_RE, '').replace(/\s+/g, '').toLowerCase();
}

/**
 * Class comparison key: like normalizeText but without the «ថ្នាក់ទី» / «ថ្នាក់» / «class»
 * prefix, so «ថ្នាក់ទី 9A», «ថ្នាក់ ៩A» and «9A» are the same class.
 */
export function classKey(value: string): string {
  return normalizeText(value).replace(/^(ថ្នាក់ទី|ថ្នាក់|class|grade)/, '');
}

const QUESTION_MARKERS = ['តើ', 'ប៉ុន្មាន', 'ណា', 'អ្វី', 'ឬ', 'មែនទេ', 'អត់'] as const;
/** Status words that legitimately contain a question marker («អត់»). */
const ACTION_WORDS = ['អត់ច្បាប់', 'អត់មក'] as const;

/**
 * True when the message is a question rather than an imperative edit request.
 * Class/student names and action words are removed first, so a name such as
 * «សុខណា» (contains ណា) or «អត់ច្បាប់» never makes an action look like a question.
 */
export function looksLikeQuestion(
  message: string,
  known: { classes?: SchoolClass[]; students?: Student[] } = {}
): boolean {
  const trimmed = message.trim();
  if (trimmed.endsWith('?') || trimmed.endsWith('？')) return true;
  let rest = normalizeText(message);
  const names = [
    ...(known.classes ?? []).map((c) => c.name),
    ...(known.students ?? []).flatMap((s) => [s.nameKm, s.nameEn ?? '', s.studentId ?? '']),
    ...ACTION_WORDS,
  ]
    .map(normalizeText)
    .filter((n) => n.length >= 2)
    .sort((a, b) => b.length - a.length);
  for (const n of names) rest = rest.split(n).join('|');
  return QUESTION_MARKERS.some((m) => rest.includes(m));
}
