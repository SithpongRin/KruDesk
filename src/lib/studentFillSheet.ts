/** Fixed layout of the student's yearly study-plan sheet (the school's printed form, landscape A4). */
export const FILL_SHEET_SUBJECTS = [
  'ភាសាខ្មែរ',
  'គណិតវិទ្យា',
  'រូបវិទ្យា',
  'គីមីវិទ្យា',
  'ជីវវិទ្យា',
  'ប្រវត្តិវិទ្យា',
  'ពលរដ្ឋវិជ្ជា',
  'ផែនដីវិទ្យា',
  'ភូមិវិទ្យា',
  'អង់គ្លេស',
  'អប់រំកាយ',
] as const;

/** Month columns, in the order printed on the form (school year starts in December on the sample). */
export const FILL_SHEET_MONTHS = [
  'ធ្នូ',
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
] as const;

/** Number of numbered columns: subject (1) + opening score (2) + 11 months × 3 + year-end level × 3. */
export const FILL_SHEET_COLUMN_COUNT = 1 + 2 + FILL_SHEET_MONTHS.length * 3 + 3;
