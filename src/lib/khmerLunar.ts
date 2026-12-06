/**
 * Pure Khmer Chhankitek (ចន្ទគតិ) lunisolar calendar conversion utilities.
 *
 * Ported from the MIT-licensed `@thyrith/momentkh` library (by Thyrith Sor,
 * based on Phylypo Tum's Khmer calendar algorithm). Standard Khmer spelling is
 * used for month/sak names (e.g. កត្តិក, សប្តស័ក).
 */

import { toKhmerNumerals } from '../utils/khmerNumerals';

export type LunarPhase = 'កើត' | 'រោច';

export interface KhmerLunarDate {
  weekday: string;
  day: number;
  phase: LunarPhase;
  month: string;
  animalYear: string;
  sak: string;
  beYear: number;
}

const MONTH_INDEX_MIGASIR = 0;
const MONTH_INDEX_CHEIT = 4;
const MONTH_INDEX_PISAKH = 5;
const MONTH_INDEX_JESTH = 6;
const MONTH_INDEX_SRAP = 8;
const MONTH_INDEX_KADEUK = 11;
const MONTH_INDEX_PATHAMASADH = 12;
const MONTH_INDEX_TUTIYASADH = 13;

const LUNAR_MONTH_NAMES: readonly string[] = [
  'មិគសិរ',
  'បុស្ស',
  'មាឃ',
  'ផល្គុន',
  'ចេត្រ',
  'ពិសាខ',
  'ជេស្ឋ',
  'អាសាឍ',
  'ស្រាពណ៍',
  'ភទ្របទ',
  'អស្សុជ',
  'កត្តិក',
  'បឋមាសាឍ',
  'ទុតិយាសាឍ',
];

const ANIMAL_YEAR_NAMES: readonly string[] = [
  'ជូត',
  'ឆ្លូវ',
  'ខាល',
  'ថោះ',
  'រោង',
  'ម្សាញ់',
  'មមី',
  'មមែ',
  'វក',
  'រកា',
  'ច',
  'កុរ',
];

const SAK_NAMES: readonly string[] = [
  'សំរឹទ្ធិស័ក',
  'ឯកស័ក',
  'ទោស័ក',
  'ត្រីស័ក',
  'ចត្វាស័ក',
  'បញ្ចស័ក',
  'ឆស័ក',
  'សប្តស័ក',
  'អដ្ឋស័ក',
  'នព្វស័ក',
];

const WEEKDAY_NAMES: readonly string[] = [
  'អាទិត្យ',
  'ចន្ទ',
  'អង្គារ',
  'ពុធ',
  'ព្រហស្បតិ៍',
  'សុក្រ',
  'សៅរ៍',
];

const MOON_PHASE_NAMES: readonly LunarPhase[] = ['កើត', 'រោច'];

// Verified astronomical Maha Sangkran overrides from momentkh for non-standard years.
const KH_NEW_YEAR_MOMENTS: Record<number, { day: number; month: number; hour: number; minute: number }> = {
  1879: { day: 12, month: 4, hour: 11, minute: 36 },
  1897: { day: 13, month: 4, hour: 2, minute: 0 },
  2011: { day: 14, month: 4, hour: 13, minute: 12 },
  2012: { day: 14, month: 4, hour: 19, minute: 11 },
  2013: { day: 14, month: 4, hour: 2, minute: 12 },
  2014: { day: 14, month: 4, hour: 8, minute: 7 },
  2015: { day: 14, month: 4, hour: 14, minute: 2 },
  2024: { day: 13, month: 4, hour: 22, minute: 17 },
};

function gregorianToJulianDay(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

function julianDayToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

function getAharkun(beYear: number): number {
  return Math.floor((beYear * 292207 + 499) / 800) + 4;
}

function getAharkunMod(beYear: number): number {
  return (beYear * 292207 + 499) % 800;
}

function getKromthupul(beYear: number): number {
  return 800 - getAharkunMod(beYear);
}

function getAvoman(beYear: number): number {
  return (getAharkun(beYear) * 11 + 25) % 692;
}

function getBodithey(beYear: number): number {
  const aharkun = getAharkun(beYear);
  return (Math.floor((aharkun * 11 + 25) / 692) + aharkun + 29) % 30;
}

function isKhmerSolarLeap(beYear: number): boolean {
  return getKromthupul(beYear) <= 207;
}

function isKhmerLeapDayByCalculation(beYear: number): boolean {
  const avoman = getAvoman(beYear);
  if (avoman === 0 && getAvoman(beYear - 1) === 137) return true;
  if (isKhmerSolarLeap(beYear)) return avoman < 127;
  if (avoman === 137 && getAvoman(beYear + 1) === 0) return false;
  return avoman < 138;
}

function isKhmerLeapMonth(beYear: number): boolean {
  const bodithey = getBodithey(beYear);
  const boditheyNext = getBodithey(beYear + 1);
  if (bodithey === 25 && boditheyNext === 5) return false;
  return (bodithey === 24 && boditheyNext === 6) || bodithey >= 25 || bodithey < 6;
}

/**
 * 0 = regular (354 days)
 * 1 = អធិកមាស leap month (384 days)
 * 2 = ចន្ទ្រាធិមាស leap day (355 days)
 */
function getLeapType(beYear: number): 0 | 1 | 2 {
  if (isKhmerLeapMonth(beYear)) return 1;
  if (isKhmerLeapDayByCalculation(beYear)) return 2;
  if (isKhmerLeapMonth(beYear - 1)) {
    let previousYear = beYear - 1;
    while (true) {
      if (isKhmerLeapDayByCalculation(previousYear)) return 2;
      previousYear -= 1;
      if (!isKhmerLeapMonth(previousYear)) return 0;
    }
  }
  return 0;
}

function getNumberOfDaysInKhmerMonth(monthIndex: number, beYear: number): number {
  const leapType = getLeapType(beYear);
  if (monthIndex === MONTH_INDEX_JESTH && leapType === 2) return 30;
  if (monthIndex === MONTH_INDEX_PATHAMASADH || monthIndex === MONTH_INDEX_TUTIYASADH) {
    return leapType === 1 ? 30 : 0;
  }
  return monthIndex % 2 === 0 ? 29 : 30;
}

function getNumberOfDaysInKhmerYear(beYear: number): number {
  const leapType = getLeapType(beYear);
  if (leapType === 1) return 384;
  if (leapType === 2) return 355;
  return 354;
}

function nextMonthOf(monthIndex: number, beYear: number): number {
  const leapType = getLeapType(beYear);
  if (monthIndex === MONTH_INDEX_JESTH && leapType === 1) return MONTH_INDEX_PATHAMASADH;
  if (monthIndex === MONTH_INDEX_KADEUK) return MONTH_INDEX_MIGASIR;
  if (monthIndex === MONTH_INDEX_PATHAMASADH) return MONTH_INDEX_TUTIYASADH;
  if (monthIndex === MONTH_INDEX_TUTIYASADH) return MONTH_INDEX_SRAP;
  return monthIndex + 1;
}

function getMaybeBEYear(year: number, month: number): number {
  return month <= 4 ? year + 543 : year + 544;
}

function getAharkunJs(jsYear: number): number {
  return Math.floor((jsYear * 292207 + 373) / 800) + 1;
}

function getAvomanJs(jsYear: number): number {
  return (getAharkunJs(jsYear) * 11 + 650) % 692;
}

function getKromthupulJs(jsYear: number): number {
  return 800 - ((292207 * jsYear + 373) % 800);
}

function getBoditheyJs(jsYear: number): number {
  const aharkun = getAharkunJs(jsYear);
  return (aharkun + Math.floor((11 * aharkun + 650) / 692)) % 30;
}

function isAdhikameasJs(jsYear: number): boolean {
  const bodithey = getBoditheyJs(jsYear);
  const boditheyNext = getBoditheyJs(jsYear + 1);
  if (bodithey === 24 && boditheyNext === 6) return true;
  if (bodithey === 25 && boditheyNext === 5) return false;
  return bodithey > 24 || bodithey < 6;
}

function isChantrathimeasJs(jsYear: number): boolean {
  const avoman = getAvomanJs(jsYear);
  const avomanNext = getAvomanJs(jsYear + 1);
  const avomanPrev = getAvomanJs(jsYear - 1);
  const isSolarLeap = getKromthupulJs(jsYear) <= 207;

  if (avoman === 0 && avomanPrev === 137) return true;
  if (isSolarLeap) return avoman < 127;
  if (avoman === 137 && avomanNext === 0) return false;
  if (!isSolarLeap && avoman < 138) return true;
  return avomanPrev === 137 && avoman === 0;
}

function getSunInfo(jsYear: number, sotin: number): { angsar: number; libda: number } {
  const prevKromthupul = getKromthupulJs(jsYear - 1);
  const r2 = 800 * sotin + prevKromthupul;
  const reasey = Math.floor(r2 / 24350);
  const r3 = r2 % 24350;
  const angsar = Math.floor(r3 / 811);
  const r4 = r3 % 811;
  const libda = Math.floor(r4 / 14) - 3;
  const sunAverageAsLibda = 30 * 60 * reasey + 60 * angsar + libda;

  const s1 = 30 * 60 * 2 + 60 * 20;
  let leftOver = sunAverageAsLibda - s1;
  if (sunAverageAsLibda < s1) {
    leftOver += 30 * 60 * 12;
  }

  const kaen = Math.floor(leftOver / (30 * 60));
  let rs = -1;
  if (kaen <= 2) {
    rs = kaen;
  } else if (kaen <= 5) {
    rs = 30 * 60 * 6 - leftOver;
  } else if (kaen <= 8) {
    rs = leftOver - 30 * 60 * 6;
  } else {
    rs = 30 * 60 * 11 + 60 * 29 + 60 - leftOver;
  }

  const lastReasey = Math.floor(rs / (30 * 60));
  const lastAngsar = Math.floor((rs % (30 * 60)) / 60);
  const lastLibda = rs % 60;

  let khan: number;
  let pouichalip: number;
  if (lastAngsar >= 15) {
    khan = 2 * lastReasey + 1;
    pouichalip = 60 * (lastAngsar - 15) + lastLibda;
  } else {
    khan = 2 * lastReasey;
    pouichalip = 60 * lastAngsar + lastLibda;
  }

  const chhayaSunMap = [
    { multiplicity: 35, chhaya: 0 },
    { multiplicity: 32, chhaya: 35 },
    { multiplicity: 27, chhaya: 67 },
    { multiplicity: 22, chhaya: 94 },
    { multiplicity: 13, chhaya: 116 },
    { multiplicity: 5, chhaya: 129 },
  ];
  const chhayaSun = khan <= 5 ? chhayaSunMap[khan] : { multiplicity: 0, chhaya: 134 };
  const pholAsLibda = Math.floor((pouichalip * chhayaSun.multiplicity) / 900) + chhayaSun.chhaya;

  const sunInaugurationAsLibda =
    kaen <= 5 ? sunAverageAsLibda - pholAsLibda : sunAverageAsLibda + pholAsLibda;

  return {
    angsar: Math.floor((sunInaugurationAsLibda % (30 * 60)) / 60),
    libda: sunInaugurationAsLibda % 60,
  };
}

function getNewYearInfoInternal(jsYear: number) {
  const has366Prev = getKromthupulJs(jsYear - 1) <= 207;
  const sotins = has366Prev ? [363, 364, 365, 366] : [362, 363, 364, 365];
  const newYearsDaySotins = sotins.map((s) => getSunInfo(jsYear, s));

  let timeOfNewYear = { hour: 0, minute: 0 };
  for (const sotin of newYearsDaySotins) {
    if (sotin.angsar === 0) {
      const minutes = 24 * 60 - sotin.libda * 24;
      timeOfNewYear = {
        hour: Math.floor(minutes / 60) % 24,
        minute: minutes % 60,
      };
      break;
    }
  }

  return { timeOfNewYear, newYearsDaySotins };
}

function computeLunarMonthAndDay(year: number, month: number, day: number): {
  monthIndex: number;
  dayNumber: number;
} {
  // Epoch: January 1, 1900 = ១កើត ខែបុស្ស (dayNumber 0, monthIndex 1)
  let epochJdn = gregorianToJulianDay(1900, 1, 1);
  const targetJdn = gregorianToJulianDay(year, month, day);

  let khmerMonth = 1;
  let diffDays = targetJdn - epochJdn;

  if (diffDays > 0) {
    while (true) {
      const epochGreg = julianDayToGregorian(epochJdn);
      const nextYearBE = getMaybeBEYear(epochGreg.year + 1, epochGreg.month);
      const daysInNextYear = getNumberOfDaysInKhmerYear(nextYearBE);
      if (diffDays > daysInNextYear) {
        diffDays -= daysInNextYear;
        epochJdn += daysInNextYear;
      } else {
        break;
      }
    }
  } else if (diffDays < 0) {
    while (diffDays < 0) {
      const epochGreg = julianDayToGregorian(epochJdn);
      const currentYearBE = getMaybeBEYear(epochGreg.year, epochGreg.month);
      const daysInCurrentYear = getNumberOfDaysInKhmerYear(currentYearBE);
      diffDays += daysInCurrentYear;
      epochJdn -= daysInCurrentYear;
    }
  }

  while (diffDays > 0) {
    const epochGreg = julianDayToGregorian(epochJdn);
    const currentBE = getMaybeBEYear(epochGreg.year, epochGreg.month);
    const daysInMonth = getNumberOfDaysInKhmerMonth(khmerMonth, currentBE);
    if (diffDays > daysInMonth) {
      diffDays -= daysInMonth;
      epochJdn += daysInMonth;
      khmerMonth = nextMonthOf(khmerMonth, currentBE);
    } else {
      break;
    }
  }

  let dayNumber = diffDays;
  const finalBE = getMaybeBEYear(year, month);
  const totalDaysInMonth = getNumberOfDaysInKhmerMonth(khmerMonth, finalBE);
  if (dayNumber >= totalDaysInMonth) {
    dayNumber = dayNumber % totalDaysInMonth;
    khmerMonth = nextMonthOf(khmerMonth, finalBE);
  }

  return { monthIndex: khmerMonth, dayNumber };
}

const pisakhaTransitionCache = new Map<number, number>();
const newYearCache = new Map<number, { newYearMs: number; lerngSakMs: number }>();

/** Timestamp (ms at 00:00) of ១រោច ខែពិសាខ (when Buddhist Era ព.ស. increments). */
function getPisakhaTransitionMs(ceYear: number): number {
  const cached = pisakhaTransitionCache.get(ceYear);
  if (cached !== undefined) return cached;

  for (let m = 4; m <= 6; m++) {
    const daysInMonth = new Date(ceYear, m, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const { monthIndex, dayNumber } = computeLunarMonthAndDay(ceYear, m, d);
      if (monthIndex === MONTH_INDEX_PISAKH && dayNumber === 15) {
        const ts = new Date(ceYear, m - 1, d, 0, 0, 0, 0).getTime();
        pisakhaTransitionCache.set(ceYear, ts);
        return ts;
      }
    }
  }

  const fallback = new Date(ceYear, 3, 15, 0, 0, 0, 0).getTime();
  pisakhaTransitionCache.set(ceYear, fallback);
  return fallback;
}

/** Maha Sangkran moment and Lerng Sak midnight timestamp for a given Gregorian year. */
function getNewYearTransitionsMs(ceYear: number): { newYearMs: number; lerngSakMs: number } {
  const cached = newYearCache.get(ceYear);
  if (cached !== undefined) return cached;

  const jsYear = ceYear - 638;
  const nyInfo = getNewYearInfoInternal(jsYear);

  let bodithey = getBoditheyJs(jsYear);
  if (isAdhikameasJs(jsYear - 1) && isChantrathimeasJs(jsYear - 1)) {
    bodithey = (bodithey + 1) % 30;
  }

  const lunarDateLerngSak = {
    day: bodithey >= 6 ? bodithey - 1 : bodithey,
    month: bodithey >= 6 ? MONTH_INDEX_CHEIT : MONTH_INDEX_PISAKH,
  };

  const numberNewYearDays = nyInfo.newYearsDaySotins[0].angsar === 0 ? 4 : 3;
  const khEpoch = computeLunarMonthAndDay(ceYear, 4, 17);
  const diffFromEpoch =
    (khEpoch.monthIndex - 4) * 29 +
    khEpoch.dayNumber -
    ((lunarDateLerngSak.month - 4) * 29 + lunarDateLerngSak.day);
  const daysToSubtract = diffFromEpoch + numberNewYearDays - 1;

  const epochJdn = gregorianToJulianDay(ceYear, 4, 17);
  let newYearJdn = epochJdn - daysToSubtract;
  let timeOfNewYear = nyInfo.timeOfNewYear;

  const override = KH_NEW_YEAR_MOMENTS[ceYear];
  if (override) {
    timeOfNewYear = { hour: override.hour, minute: override.minute };
    newYearJdn = gregorianToJulianDay(ceYear, override.month, override.day);
  }

  const newYearDate = julianDayToGregorian(newYearJdn);
  const newYearMs = new Date(
    newYearDate.year,
    newYearDate.month - 1,
    newYearDate.day,
    timeOfNewYear.hour,
    timeOfNewYear.minute
  ).getTime();

  const lerngSakDate = julianDayToGregorian(newYearJdn + numberNewYearDays - 1);
  const lerngSakMs = new Date(
    lerngSakDate.year,
    lerngSakDate.month - 1,
    lerngSakDate.day,
    0,
    0,
    0
  ).getTime();

  const res = { newYearMs, lerngSakMs };
  newYearCache.set(ceYear, res);
  return res;
}

function parseInputDate(input: Date | string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new Error('Invalid Date supplied to getKhmerLunarDate.');
    }
    return {
      year: input.getFullYear(),
      month: input.getMonth() + 1,
      day: input.getDate(),
      hour: input.getHours(),
      minute: input.getMinutes(),
      second: input.getSeconds(),
    };
  }

  const match = input.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) {
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid date string supplied to getKhmerLunarDate: "${input}"`);
    }
    return parseInputDate(parsed);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // For calendar date strings ('YYYY-MM-DD'), evaluate at 23:59:00 local time so Khmer New Year
  // (មហាសង្ក្រាន្ត) animal-year transitions on that date reflect the new animal year.
  return { year, month, day, hour: 23, minute: 59, second: 0 };
}

/**
 * Computes the Khmer Chhankitek lunar date for a Gregorian `Date` or `'YYYY-MM-DD'` string.
 */
export function getKhmerLunarDate(date: Date | string): KhmerLunarDate {
  const { year, month, day, hour, minute, second } = parseInputDate(date);
  const { monthIndex, dayNumber } = computeLunarMonthAndDay(year, month, day);

  const dayInPhase = dayNumber < 15 ? dayNumber + 1 : dayNumber - 15 + 1;
  const phase: LunarPhase = MOON_PHASE_NAMES[dayNumber < 15 ? 0 : 1];

  const inputMs = new Date(year, month - 1, day, hour, minute, second).getTime();
  const pisakhaMs = getPisakhaTransitionMs(year);
  const beYear = inputMs >= pisakhaMs ? year + 544 : year + 543;

  let jsYear = beYear - 1182;
  let animalYearIndex = (((beYear + 4) % 12) + 12) % 12;

  const { newYearMs, lerngSakMs } = getNewYearTransitionsMs(year);
  if (inputMs >= newYearMs && inputMs <= pisakhaMs) {
    animalYearIndex = (animalYearIndex + 1) % 12;
  }
  if (inputMs >= lerngSakMs && inputMs <= pisakhaMs) {
    jsYear += 1;
  }

  const sakIndex = ((jsYear % 10) + 10) % 10;
  const jdn = gregorianToJulianDay(year, month, day);
  const weekdayIndex = (jdn + 1) % 7;

  return {
    weekday: WEEKDAY_NAMES[weekdayIndex],
    day: dayInPhase,
    phase,
    month: LUNAR_MONTH_NAMES[monthIndex],
    animalYear: ANIMAL_YEAR_NAMES[animalYearIndex],
    sak: SAK_NAMES[sakIndex],
    beYear,
  };
}

/**
 * Formats a Khmer lunar date line using Khmer numerals:
 * - normal: `ថ្ងៃអាទិត្យ ១២រោច ខែកត្តិក ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០`
 * - handwritten (`{ handwritten: true }`): `ថ្ងៃ.........ខែ..........ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០`
 */
export function formatKhmerLunarLine(
  d: KhmerLunarDate,
  options?: { handwritten?: boolean }
): string {
  const beStr = toKhmerNumerals(d.beYear);
  if (options?.handwritten) {
    return `ថ្ងៃ.........ខែ..........ឆ្នាំ${d.animalYear} ${d.sak} ព.ស. ${beStr}`;
  }
  return `ថ្ងៃ${d.weekday} ${toKhmerNumerals(d.day)}${d.phase} ខែ${d.month} ឆ្នាំ${d.animalYear} ${d.sak} ព.ស. ${beStr}`;
}
