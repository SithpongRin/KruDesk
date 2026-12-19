import React, { useEffect, useState } from 'react';
import { getSetting, setSetting } from '../../db/database';
import { AppleDatePicker } from './AppleDatePicker';
import { formatKhmerMonthYear, toLocalDateKey } from '../../lib/khmerDate';
import { formatKhmerLunarLine, getKhmerLunarDate } from '../../lib/khmerLunar';
import type { DocumentSignOptions } from '../../print/DocumentSignature';
import {
  DEFAULT_STAMP_SCALE,
  clampStampOffsetMm,
  clampStampScale,
  isSealImage,
  type SealImage,
} from '../../utils/directorSeal';
import { AppleModal } from './AppleModal';
import { AppleButton } from './AppleButton';

interface DocumentSignDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  month: string;
  onConfirm: (options: DocumentSignOptions) => void | Promise<void>;
  confirmLabel?: string;
  intent?: 'export' | 'print';
  /** Hide the «ដាក់ហត្ថលេខាគ្រូ» toggle when printing sheets for another teacher. */
  hideTeacherSignature?: boolean;
  children?: React.ReactNode;
}

function computeLunarText(dateKey: string, isHandwritten: boolean): string {
  const safeKey =
    dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : toLocalDateKey();
  try {
    return formatKhmerLunarLine(getKhmerLunarDate(safeKey), { handwritten: isHandwritten });
  } catch {
    return '';
  }
}

export const DocumentSignDialog: React.FC<DocumentSignDialogProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  month,
  onConfirm,
  confirmLabel,
  intent = 'export',
  hideTeacherSignature = false,
  children,
}) => {
  const resolvedConfirmLabel =
    confirmLabel ?? (intent === 'print' ? 'បោះពុម្ព' : 'បង្កើតឯកសារ');
  const [place, setPlace] = useState('');
  const [gregorianDate, setGregorianDate] = useState(() => toLocalDateKey());
  // Default: prefill today's Gregorian date; teacher can opt in to leave date blank for handwriting.
  const [handwrittenDate, setHandwrittenDate] = useState(false);
  const [lunarEditedManually, setLunarEditedManually] = useState(false);
  const [lunarDate, setLunarDate] = useState(() => computeLunarText(toLocalDateKey(), false));
  // Director's stamp/signature: only offered when uploaded in Settings; off unless ticked.
  const [seal, setSeal] = useState<{
    stamp?: SealImage;
    signature?: SealImage;
    teacher?: SealImage;
  }>({});
  const [teacherSign, setTeacherSign] = useState(false);
  const sealAvailable = Boolean(seal.stamp || seal.signature);
  const [directorSeal, setDirectorSeal] = useState(false);
  const [stampScale, setStampScale] = useState(DEFAULT_STAMP_SCALE);
  const [stampOffsetXMm, setStampOffsetXMm] = useState(0);
  const [stampOffsetYMm, setStampOffsetYMm] = useState(0);
  const [teacherScale, setTeacherScale] = useState(DEFAULT_STAMP_SCALE);
  const [teacherOffsetXMm, setTeacherOffsetXMm] = useState(0);
  const [teacherOffsetYMm, setTeacherOffsetYMm] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const today = toLocalDateKey();
    setGregorianDate(today);
    setHandwrittenDate(false);
    setLunarEditedManually(false);
    setLunarDate(computeLunarText(today, false));
    Promise.all([
      getSetting<string>('documentPlace'),
      getSetting<unknown>('directorStamp'),
      getSetting<unknown>('directorSignature'),
      getSetting<unknown>('teacherSignature'),
      getSetting<number>('directorStampScale'),
      getSetting<number>('directorStampOffsetXMm'),
      getSetting<number>('directorStampOffsetYMm'),
      getSetting<number>('teacherSignatureScale'),
      getSetting<number>('teacherSignatureOffsetXMm'),
      getSetting<number>('teacherSignatureOffsetYMm'),
    ])
      .then(
        ([
          savedPlace,
          stamp,
          signature,
          teacher,
          savedScale,
          savedOx,
          savedOy,
          savedTeacherScale,
          savedTeacherOx,
          savedTeacherOy,
        ]) => {
          if (cancelled) return;
          setSeal({
            ...(isSealImage(stamp) ? { stamp } : {}),
            ...(isSealImage(signature) ? { signature } : {}),
            ...(isSealImage(teacher) ? { teacher } : {}),
          });
          setDirectorSeal(false);
          setTeacherSign(false);
          setStampScale(clampStampScale(savedScale ?? DEFAULT_STAMP_SCALE));
          setStampOffsetXMm(clampStampOffsetMm(savedOx ?? 0));
          setStampOffsetYMm(clampStampOffsetMm(savedOy ?? 0));
          setTeacherScale(clampStampScale(savedTeacherScale ?? DEFAULT_STAMP_SCALE));
          setTeacherOffsetXMm(clampStampOffsetMm(savedTeacherOx ?? 0));
          setTeacherOffsetYMm(clampStampOffsetMm(savedTeacherOy ?? 0));
          if (savedPlace) setPlace(savedPlace);
        }
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await Promise.all([
        setSetting('documentPlace', place.trim()).catch(() => {}),
        setSetting('documentLunarDate', lunarDate.trim()).catch(() => {}),
      ]);
      await onConfirm({
        month,
        lunarDate: lunarDate.trim(),
        place: place.trim(),
        gregorianDate: handwrittenDate ? '' : gregorianDate || toLocalDateKey(),
        ...(directorSeal && seal.stamp
          ? {
              directorStamp: seal.stamp,
              stampScale,
              stampOffsetXMm,
              stampOffsetYMm,
            }
          : {}),
        ...(directorSeal && seal.signature ? { directorSignature: seal.signature } : {}),
        ...(teacherSign && seal.teacher
          ? {
              teacherSignature: seal.teacher,
              teacherSignatureScale: teacherScale,
              teacherSignatureOffsetXMm: teacherOffsetXMm,
              teacherSignatureOffsetYMm: teacherOffsetYMm,
            }
          : {}),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppleModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle ?? `ប្រចាំខែ ${formatKhmerMonthYear(month, true)}`}
      maxWidth="md"
      footer={
        <>
          <AppleButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={submitting}
          >
            បោះបង់
          </AppleButton>
          <AppleButton
            type="submit"
            form="doc-sign-form"
            variant="primary"
            size="sm"
            disabled={submitting}
          >
            {submitting ? 'កំពុងរៀបចំ...' : resolvedConfirmLabel}
          </AppleButton>
        </>
      }
    >
      <form id="doc-sign-form" onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="doc-sign-lunar"
              className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]"
            >
              ថ្ងៃខែចន្ទគតិ
            </label>
            <button
              type="button"
              onClick={() => {
                setLunarEditedManually(false);
                setLunarDate(computeLunarText(gregorianDate, handwrittenDate));
              }}
              className="text-[11px] font-medium text-[#0071e3] hover:underline"
            >
              គណនាឡើងវិញ
            </button>
          </div>
          <input
            id="doc-sign-lunar"
            type="text"
            value={lunarDate}
            onChange={(e) => {
              setLunarDate(e.target.value);
              setLunarEditedManually(true);
            }}
            placeholder="ឧ. ថ្ងៃ.............ខែ...............ឆ្នាំ មមី អដ្ឋស័ក ព.ស. ២៥៧០"
            className="w-full px-3 py-2 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
          />
          <p className="text-[11px] text-[#86868b] mt-1">
            គណនាដោយស្វ័យប្រវត្តិពីកាលបរិច្ឆេទសុរិយគតិ និងអាចកែសម្រួលបាន។ ទុកទទេ ដើម្បីបង្ហាញបន្ទាត់ចុចៗ។
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="doc-sign-place"
              className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] mb-1"
            >
              ទីកន្លែង
            </label>
            <input
              id="doc-sign-place"
              type="text"
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              placeholder="ឧ. ភ្នំពេញ ឬ ដំណាក់ព្រីង"
              className="w-full px-3 py-2 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
            />
          </div>

          <div>
            <label
              htmlFor="doc-sign-gregorian"
              className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] mb-1"
            >
              កាលបរិច្ឆេទសុរិយគតិ
            </label>
            <AppleDatePicker
              id="doc-sign-gregorian"
              aria-label="កាលបរិច្ឆេទសុរិយគតិ"
              disabled={handwrittenDate}
              value={gregorianDate}
              onChange={(nextDate) => {
                setGregorianDate(nextDate);
                if (!lunarEditedManually && nextDate) {
                  setLunarDate(computeLunarText(nextDate, handwrittenDate));
                }
              }}
              className="disabled:opacity-40 w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] cursor-pointer"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#1d1d1f] dark:text-[#f5f5f7] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={handwrittenDate}
            onChange={(e) => {
              const nextHandwritten = e.target.checked;
              setHandwrittenDate(nextHandwritten);
              if (!lunarEditedManually) {
                setLunarDate(computeLunarText(gregorianDate, nextHandwritten));
              }
            }}
            className="w-4 h-4 accent-[#0071e3]"
          />
          ទុកថ្ងៃទី និងខែទទេ ដើម្បីសរសេរដៃ (ឧ. «ថ្ងៃទី...........ខែ.........ឆ្នាំ ២០២៦»)
        </label>

        {sealAvailable && (
          <label className="flex items-center gap-2 text-xs text-[#1d1d1f] dark:text-[#f5f5f7] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={directorSeal}
              onChange={(e) => setDirectorSeal(e.target.checked)}
              className="w-4 h-4 accent-[#dc2626]"
            />
            ដាក់ត្រា និងហត្ថលេខានាយក (ប្រើតែពេលនាយកអនុញ្ញាត)
          </label>
        )}

        {!hideTeacherSignature && seal.teacher && (
          <label className="flex items-center gap-2 text-xs text-[#1d1d1f] dark:text-[#f5f5f7] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={teacherSign}
              onChange={(e) => setTeacherSign(e.target.checked)}
              className="w-4 h-4 accent-[#0071e3]"
            />
            ដាក់ហត្ថលេខាគ្រូ
          </label>
        )}

        {children}
      </form>
    </AppleModal>
  );
};
