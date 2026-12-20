import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bot, Send, Settings, X } from 'lucide-react';
import clsx from 'clsx';
import { db, setSetting } from '../../db/database';
import { setStudentAttendance } from '../../db/attendanceRepo';
import { setStudentScore } from '../../db/scoresRepo';
import { useAppStore } from '../../store/useAppStore';
import { TypingDots } from '../../components/common/TypingDots';
import { AppleButton } from '../../components/common/AppleButton';
import { AI_ASSISTANT_SETTING_KEY, AI_HANDOFF_SETTING_KEY } from '../../services/sync/syncCodec';
import { isAiAssistantConfig, type AiAssistantConfig } from '../settings/AiAssistantCard';
import { formatKhmerDate, toLocalDateKey } from '../../lib/khmerDate';
import {
  AiProviderError,
  defaultModelFor,
  generateAiReply,
  modelsFor,
  type AiChatMessage,
} from './aiProvider';
import { buildAttendanceContext } from './attendanceContext';
import { buildHolidaysContext, khmerWeekday } from './holidaysContext';
import { buildScoresContext } from './scoresContext';
import { formatAiReply } from './formatAiReply';
import {
  extractActionBlock,
  resolveActions,
  type Clarification,
  type ProposedAction,
} from './aiActions';
import {
  attendanceStatusLabel,
  parseAttendanceIntent,
  type AttendanceIntent,
} from './attendanceIntent';
import {
  parseScoreIntent,
  scoreTargetLabel,
  type ScoreIntent,
} from './scoreIntent';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
}

const NO_KEY_TEXT =
  'មិនទាន់មាន API key ទេ។ សូមបញ្ចូល API key ក្នុង «ការកំណត់ → ជំនួយការ AI» ជាមុនសិន។';
const PROVIDER_ERROR_TEXT =
  'មានបញ្ហាក្នុងការទាក់ទងសេវាកម្ម AI។ សូមពិនិត្យ API key របស់អ្នក ឬព្យាយាមម្ដងទៀតនៅពេលក្រោយ។';

/** Maps a provider failure to a short Khmer line (generic text as fallback). Never logs the key. */
export function providerErrorMessage(err: unknown): string {
  if (err instanceof AiProviderError) {
    if (err.status === 400 || err.status === 401 || err.status === 403) {
      return 'key មិនត្រឹមត្រូវ ឬគ្មានសិទ្ធិប្រើ';
    }
    if (err.status === 404) {
      return 'ម៉ូដែលនេះរកមិនឃើញ (សាកប្ដូរម៉ូដែល)';
    }
    if (err.status === 429) {
      return 'អស់កូតា/លើសកំណត់ សាកពេលក្រោយ';
    }
    return PROVIDER_ERROR_TEXT;
  }
  if (err instanceof TypeError) {
    return 'មិនអាចភ្ជាប់ទៅសេវាកម្ម AI បានទេ';
  }
  return PROVIDER_ERROR_TEXT;
}

/** How many recent messages travel with each request as conversation history. */
const MAX_CONTEXT_MESSAGES = 8;
/** How many recent messages are kept in the device-local handoff note. */
const MAX_HANDOFF_MESSAGES = 6;

/** When the visible conversation reaches this many messages (~12 turns), auto-handoff and start fresh. */
const AUTO_HANDOFF_MESSAGE_LIMIT = 24;

/** One-tap questions shown when the chat opens empty (Quick start). */
const QUICK_START_QUESTIONS = [
  'សិស្សណាឈប់ច្រើនជាងគេ?',
  'សិស្សណាពិន្ទុខ្ពស់ជាងគេ?',
  'សិស្សណាខ្លះធ្លាក់?',
  'សង្ខេបការសិក្សាសិស្សប្រចាំខែ',
];

/** Maps the on-screen messages to provider messages, dropping failed turns. */
function toApiHistory(messages: ChatMessage[]): AiChatMessage[] {
  return messages
    .filter((m) => !m.error)
    .slice(-MAX_CONTEXT_MESSAGES)
    .map((m) => ({ role: m.role, text: m.text }));
}

/**
 * First-pass handoff: stores the last few messages as a compact note so the
 * chat continues from last time. A future task can replace this with an
 * AI-written summary.
 */
function buildHandoffNote(messages: ChatMessage[]): string {
  return messages
    .filter((m) => !m.error)
    .slice(-MAX_HANDOFF_MESSAGES)
    .map((m) => (m.role === 'user' ? 'គ្រូ: ' : 'AI: ') + m.text)
    .join('\n');
}

/** Floating AI chat dock: a FAB that opens a chat panel backed by the provider set in Settings. */
const CONFIRM_WORDS = ['យល់ព្រម', 'បាទ', 'ចាស', 'ok', 'OK', 'Ok'];
const CANCEL_WORDS = ['បោះបង់', 'ទេ', 'មិនយល់ព្រម'];

export const AiAssistant: React.FC = () => {
  const { addToast, setActiveView, selectedClassId, selectedMonth } = useAppStore();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingAttendance, setPendingAttendance] = useState<AttendanceIntent | null>(null);
  const [pendingScore, setPendingScore] = useState<ScoreIntent | null>(null);
  const [pendingBatch, setPendingBatch] = useState<ProposedAction[] | null>(null);
  const [pendingAsk, setPendingAsk] = useState<{ queue: Clarification[]; base: ProposedAction[] } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const todayKey = toLocalDateKey(new Date());

  const row = useLiveQuery(() => db.settings.get(AI_ASSISTANT_SETTING_KEY), []);
  const config: AiAssistantConfig | undefined = isAiAssistantConfig(row?.value)
    ? row.value
    : undefined;

  const handoffRow = useLiveQuery(() => db.settings.get(AI_HANDOFF_SETTING_KEY), []);
  const handoffNote: string | undefined =
    typeof handoffRow?.value === 'string' ? handoffRow.value : undefined;

  const classes = useLiveQuery(() => db.classes.toArray(), []);
  const students = useLiveQuery(() => db.students.toArray(), []);
  const attendance = useLiveQuery(() => db.attendance.toArray(), []);
  const attendanceSessions = useLiveQuery(() => db.attendanceSessions.toArray(), []);
  const monthlyScores = useLiveQuery(() => db.monthlyScores.toArray(), []);
  const semesterExams = useLiveQuery(() => db.semesterExams.toArray(), []);
  const holidays = useLiveQuery(() => db.holidays.toArray(), []);

  const dataContext = useMemo(() => {
    const shared = {
      classes: classes ?? [],
      students: students ?? [],
    };
    const attendanceText = buildAttendanceContext(
      {
        ...shared,
        attendance: attendance ?? [],
        attendanceSessions: attendanceSessions ?? [],
      },
      { selectedClassId, selectedMonth }
    );
    const scoresText = buildScoresContext(
      {
        ...shared,
        monthlyScores: monthlyScores ?? [],
        semesterExams: semesterExams ?? [],
      },
      { selectedClassId, selectedMonth }
    );
    const holidaysText = buildHolidaysContext(holidays ?? [], todayKey);
    return [attendanceText, scoresText, holidaysText].filter(Boolean).join('\n\n');
  }, [
    classes,
    students,
    attendance,
    attendanceSessions,
    monthlyScores,
    semesterExams,
    holidays,
    todayKey,
    selectedClassId,
    selectedMonth,
  ]);

  const providerLabel = config
    ? config.provider === 'gemini'
      ? 'Google Gemini'
      : 'DeepSeek'
    : 'មិនបានកំណត់';

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, sending]);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    if (!config) {
      addToast({ type: 'error', title: NO_KEY_TEXT });
      return;
    }
    // Typing «យល់ព្រម» / «បោះបង់» answers the open AI proposal just like the buttons do.
    if (pendingBatch) {
      const answer = text.replace(/[\s។!.]+$/g, '');
      if (CONFIRM_WORDS.includes(answer)) {
        setInput('');
        await confirmBatch();
        return;
      }
      if (CANCEL_WORDS.includes(answer)) {
        setInput('');
        cancelBatch();
        return;
      }
    }
    // A bare «យល់ព្រម» with nothing open must not reach the provider (it would invent a confirmation).
    if (
      !pendingBatch &&
      !pendingAttendance &&
      !pendingScore &&
      !pendingAsk &&
      CONFIRM_WORDS.includes(text.replace(/[\s។!.]+$/g, ''))
    ) {
      setInput('');
      setMessages([
        ...messages,
        { role: 'user', text },
        { role: 'assistant', text: 'មិនមានការកែប្រែណាមួយត្រូវបញ្ជាក់ទេ។ សូមប្រាប់ខ្ញុំថាចង់កែអ្វី។' },
      ]);
      return;
    }
    if (pendingAttendance) setPendingAttendance(null);
    if (pendingScore) setPendingScore(null);
    if (pendingBatch) setPendingBatch(null);
    if (pendingAsk) setPendingAsk(null);

    // Attendance-action requests are handled locally with a confirm-before-write card.
    const intent = parseAttendanceIntent(
      text,
      { classes: classes ?? [], students: students ?? [] },
      { selectedClassId, today: todayKey }
    );
    if (intent) {
      setMessages([...messages, { role: 'user', text }]);
      setInput('');
      setPendingAttendance(intent);
      return;
    }

    // Score-edit requests are handled the same way: confirm before any write.
    const scoreIntent = parseScoreIntent(
      text,
      { classes: classes ?? [], students: students ?? [] },
      { selectedClassId, selectedMonth }
    );
    if (scoreIntent) {
      setMessages([...messages, { role: 'user', text }]);
      setInput('');
      setPendingScore(scoreIntent);
      return;
    }

    const withUser: ChatMessage[] = [...messages, { role: 'user', text }];
    setMessages(withUser);
    setInput('');
    setSending(true);
    try {
      const reply = await generateAiReply(
        config,
        toApiHistory(withUser),
        handoffNote,
        dataContext || undefined
      );
      // The provider may propose edits; they only ever become a confirm card.
      const parsed = extractActionBlock(reply);
      const resolved = resolveActions(
        parsed.raw,
        { classes: classes ?? [], students: students ?? [] },
        { selectedClassId, selectedMonth, today: todayKey }
      );
      let shown = parsed.text;
      if (parsed.raw.length > 0 && !shown) shown = 'សូមពិនិត្យការកែប្រែខាងក្រោម។';
      if (resolved.skipped > 0) {
        const why = resolved.reasons.length > 0 ? ' មូលហេតុ៖ ' + resolved.reasons.slice(0, 3).join('; ') + '។' : '';
        shown += `\n\n(មិនអាចផ្គូផ្គងការកែប្រែ ${resolved.skipped} ចំណុចបានទេ ដូច្នេះរំលង។${why})`;
      }
      if (parsed.raw.length > 0 && resolved.actions.length === 0) {
        // Never leave the provider's «please press យល់ព្រម» when there is nothing to confirm.
        if (shown.includes('យល់ព្រម')) shown = '';
        shown +=
          resolved.clarifications.length > 0
            ? (shown ? '\n\n' : '') + 'ខ្ញុំមិនទាន់ច្បាស់ សូមជ្រើសរើសខាងក្រោម។'
            : (shown ? '\n\n' : '') + 'មិនមានអ្វីត្រូវរក្សាទុកទេ។ សូមសាកម្ដងទៀតដោយប្រើឈ្មោះថ្នាក់ និងសិស្សឲ្យត្រូវនឹងបញ្ជី។';
      }
      if (resolved.clarifications.length > 0) {
        setPendingAsk({ queue: resolved.clarifications, base: resolved.actions });
      } else if (resolved.actions.length > 0) {
        setPendingBatch(resolved.actions);
      }
      const withReply: ChatMessage[] = [...withUser, { role: 'assistant', text: shown }];
      const handoff = buildHandoffNote(withReply);
      if (withReply.length >= AUTO_HANDOFF_MESSAGE_LIMIT) {
        // The thread lives on in the handoff note; clear the screen so context stays small.
        await setSetting<string>(AI_HANDOFF_SETTING_KEY, handoff);
        setMessages([]);
      } else {
        setMessages(withReply);
        await setSetting<string>(AI_HANDOFF_SETTING_KEY, handoff);
      }
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: providerErrorMessage(err), error: true },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSend = () => void send(input);

  /** Save a handoff from the recent messages, then clear the visible conversation. */
  const handleStartFresh = async () => {
    if (sending) return;
    if (messages.length > 0) {
      await setSetting<string>(AI_HANDOFF_SETTING_KEY, buildHandoffNote(messages));
    }
    setMessages([]);
    setInput('');
  };

  /** Saves the chosen model to the same device-local aiAssistant setting. */
  const handleModelChange = async (model: string) => {
    if (!config) return;
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, { ...config, model });
  };

  /** Writes the confirmed attendance change (only ever called from the confirm card). */
  const confirmAttendance = async () => {
    const intent = pendingAttendance;
    if (!intent) return;
    setPendingAttendance(null);
    try {
      await setStudentAttendance({
        classId: intent.classId,
        studentRef: intent.studentRef,
        date: intent.date,
        status: intent.status,
      });
      const text = `បានកត់ត្រាវត្តមាន៖ ${intent.studentName} (ថ្នាក់ទី ${
        intent.className
      }) ថ្ងៃ ${formatKhmerDate(intent.date)} — ${attendanceStatusLabel(intent.status)}។`;
      const withConfirm: ChatMessage[] = [...messages, { role: 'assistant', text }];
      setMessages(withConfirm);
      await setSetting<string>(AI_HANDOFF_SETTING_KEY, buildHandoffNote(withConfirm));
      addToast({ type: 'success', title: 'បានរក្សាទុកវត្តមាន' });
    } catch {
      addToast({ type: 'error', title: 'មិនអាចរក្សាទុកវត្តមានបានទេ' });
    }
  };

  const cancelAttendance = () => {
    setPendingAttendance(null);
    const withCancel: ChatMessage[] = [
      ...messages,
      { role: 'assistant', text: 'បានបោះបង់ការកត់ត្រាវត្តមាន។' },
    ];
    setMessages(withCancel);
    void setSetting<string>(AI_HANDOFF_SETTING_KEY, buildHandoffNote(withCancel));
  };

  /** Writes the confirmed score change (only ever called from the score confirm card). */
  const confirmScore = async () => {
    const intent = pendingScore;
    if (!intent) return;
    setPendingScore(null);
    try {
      await setStudentScore({
        classId: intent.classId,
        studentRef: intent.studentRef,
        subjectId: intent.subjectId,
        value: intent.value,
        target: intent.target,
        month: intent.month,
        semester: intent.semester,
      });
      const text = `បានកត់ត្រាពិន្ទុ៖ ${intent.studentName} (ថ្នាក់ទី ${
        intent.className
      }) — ${intent.subjectName} = ${intent.value} (${scoreTargetLabel(intent)})។`;
      const withConfirm: ChatMessage[] = [...messages, { role: 'assistant', text }];
      setMessages(withConfirm);
      await setSetting<string>(AI_HANDOFF_SETTING_KEY, buildHandoffNote(withConfirm));
      addToast({ type: 'success', title: 'បានរក្សាទុកពិន្ទុ' });
    } catch {
      addToast({ type: 'error', title: 'មិនអាចរក្សាទុកពិន្ទុបានទេ' });
    }
  };

  const cancelScore = () => {
    setPendingScore(null);
    const withCancel: ChatMessage[] = [
      ...messages,
      { role: 'assistant', text: 'បានបោះបង់ការកត់ត្រាពិន្ទុ។' },
    ];
    setMessages(withCancel);
    void setSetting<string>(AI_HANDOFF_SETTING_KEY, buildHandoffNote(withCancel));
  };

  /** Writes every confirmed AI-proposed change (only ever called from the batch confirm card). */
  const confirmBatch = async () => {
    const batch = pendingBatch;
    if (!batch) return;
    setPendingBatch(null);
    let saved = 0;
    for (const action of batch) {
      try {
        if (action.kind === 'holiday') {
          const existing = await db.holidays.where('date').equals(action.date).first();
          if (existing?.id !== undefined) {
            await db.holidays.update(existing.id, { label: action.label });
          } else {
            await db.holidays.add({ date: action.date, label: action.label });
          }
        } else if (action.kind === 'attendance') {
          await setStudentAttendance({
            classId: action.intent.classId,
            studentRef: action.intent.studentRef,
            date: action.intent.date,
            status: action.intent.status,
          });
        } else {
          await setStudentScore({
            classId: action.intent.classId,
            studentRef: action.intent.studentRef,
            subjectId: action.intent.subjectId,
            value: action.intent.value,
            target: action.intent.target,
            month: action.intent.month,
            semester: action.intent.semester,
          });
        }
        saved++;
      } catch {
        // counted below as not saved
      }
    }
    const failed = batch.length - saved;
    const text =
      failed === 0
        ? `បានរក្សាទុកការកែប្រែ ${saved} ចំណុច។`
        : `បានរក្សាទុក ${saved} ចំណុច ហើយមិនអាចរក្សាទុក ${failed} ចំណុចបានទេ។`;
    const withConfirm: ChatMessage[] = [...messages, { role: 'assistant', text }];
    setMessages(withConfirm);
    await setSetting<string>(AI_HANDOFF_SETTING_KEY, buildHandoffNote(withConfirm));
    addToast(
      failed === 0
        ? { type: 'success', title: 'បានរក្សាទុកការកែប្រែ' }
        : { type: 'error', title: 'មានចំណុចខ្លះមិនអាចរក្សាទុកបានទេ' }
    );
  };

  /** The teacher tapped a choice: re-resolve the fixed proposal, then ask the next question or show the confirm card. */
  const answerAsk = (option: Clarification['options'][number]) => {
    if (!pendingAsk) return;
    const res = resolveActions(
      [option.raw],
      { classes: classes ?? [], students: students ?? [] },
      { selectedClassId, selectedMonth, today: todayKey }
    );
    const base = [...pendingAsk.base, ...res.actions];
    const queue = [...res.clarifications, ...pendingAsk.queue.slice(1)];
    if (queue.length > 0) {
      setPendingAsk({ queue, base });
      return;
    }
    setPendingAsk(null);
    if (base.length > 0) setPendingBatch(base);
    else
      setMessages([
        ...messages,
        { role: 'assistant', text: 'មិនមានអ្វីត្រូវរក្សាទុកទេ។' },
      ]);
  };

  const cancelAsk = () => {
    setPendingAsk(null);
    setMessages([...messages, { role: 'assistant', text: 'បានបោះបង់ការកែប្រែ។' }]);
  };

  const cancelBatch = () => {
    setPendingBatch(null);
    const withCancel: ChatMessage[] = [
      ...messages,
      { role: 'assistant', text: 'បានបោះបង់ការកែប្រែ។' },
    ];
    setMessages(withCancel);
    void setSetting<string>(AI_HANDOFF_SETTING_KEY, buildHandoffNote(withCancel));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'បិទជំនួយការ AI' : 'បើកជំនួយការ AI'}
        className="fixed z-40 right-4 md:right-8 bottom-24 md:bottom-8 w-14 h-14 rounded-full bg-[#0071e3] text-white shadow-[0_10px_30px_rgba(0,113,227,0.35)] hover:bg-[#0077ed] active:scale-95 transition-all duration-150 flex items-center justify-center"
      >
        {open ? <X size={22} /> : <Bot size={22} />}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="ជំនួយការ AI"
          className="fixed z-40 right-4 md:right-8 bottom-40 md:bottom-24 w-[min(92vw,400px)] motion-pop-in"
        >
          <div className="ui-modal ui-ai-panel rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.18)] border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1c1c1e] overflow-hidden flex flex-col max-h-[70vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-[#1c1c1e]/90 backdrop-blur-md shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#0071e3]/10 text-[#0071e3] flex items-center justify-center shrink-0">
                  <Bot size={16} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                    ជំនួយការ AI
                  </div>
                  <div className="text-[11px] text-[#86868b] dark:text-[#98989d] truncate">
                    {providerLabel}
                  </div>
                  {config && (
                    <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                      <label
                        htmlFor="ai-chat-model"
                        className="text-[11px] text-[#86868b] dark:text-[#98989d] shrink-0"
                      >
                        ម៉ូដែល
                      </label>
                      <select
                        id="ai-chat-model"
                        value={config.model ?? defaultModelFor(config.provider)}
                        onChange={(e) => void handleModelChange(e.target.value)}
                        className="text-[11px] max-w-[150px] rounded-md bg-[#f5f5f7] dark:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.1] px-1 py-0.5 text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                      >
                        {modelsFor(config.provider).map((m) => (
                          <option key={m} value={m} className="dark:bg-[#1c1c1e]">
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {messages.length > 0 && !sending && (
                  <button
                    type="button"
                    onClick={() => void handleStartFresh()}
                    className="text-xs font-medium text-[#0071e3] hover:text-[#0077ed] px-2 py-1 rounded-full bg-[#0071e3]/10 hover:bg-[#0071e3]/15 transition-colors"
                  >
                    ចាប់ផ្តើមថ្មី
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="បិទ"
                  className="w-8 h-8 rounded-full bg-[#f5f5f7] hover:bg-[#e8e8ed] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] flex items-center justify-center text-[#6e6e73] hover:text-[#1d1d1f] dark:text-[#98989d] dark:hover:text-white transition-colors shrink-0"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {messages.length === 0 && !sending && (
                <div className="px-1 py-2 space-y-3">
                  <p className="text-center text-xs text-[#86868b] dark:text-[#98989d]">
                    {handoffNote
                      ? 'បន្តពីការសន្ទនាមុន។ សួរបន្តបាន។'
                      : 'សួរសំណួរអំពីការបង្រៀន សិស្ស ឬការគ្រប់គ្រងថ្នាក់រៀន។'}
                  </p>
                  <p className="text-[11px] font-semibold text-[#6e6e73] dark:text-[#98989d]">
                    ចាប់ផ្ដើមរហ័ស
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_START_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void send(q)}
                        className="text-xs text-left px-3 py-2 rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-[#0071e3] hover:text-white hover:border-transparent active:scale-95 transition-all"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}
                >
                  {m.role === 'user' || m.error ? (
                    <div
                      className={clsx(
                        'motion-message-in max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words',
                        m.role === 'user'
                          ? 'bg-[#0071e3] text-white rounded-br-md'
                          : 'bg-[#fdecec] dark:bg-red-500/10 text-[#d70015] dark:text-red-300 rounded-bl-md'
                      )}
                    >
                      {m.text}
                    </div>
                  ) : (
                    <div
                      className="motion-message-in max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm break-words bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] rounded-bl-md ai-reply"
                      dangerouslySetInnerHTML={{ __html: formatAiReply(m.text) }}
                    />
                  )}
                </div>
              ))}
              {pendingAttendance && (
                <div className="flex justify-start">
                  <div className="motion-message-in max-w-[90%] rounded-2xl rounded-bl-md border border-[#0071e3]/30 bg-[#eef5ff] dark:bg-blue-500/10 p-3 space-y-2">
                    <p className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      បញ្ជាក់ការកត់ត្រាវត្តមាន
                    </p>
                    <p className="text-xs text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {pendingAttendance.studentName} · ថ្នាក់ទី {pendingAttendance.className}
                    </p>
                    <p className="text-xs text-[#6e6e73] dark:text-[#d1d1d6]">
                      ថ្ងៃ {formatKhmerDate(pendingAttendance.date)} —{' '}
                      {attendanceStatusLabel(pendingAttendance.status)}
                    </p>
                    <div className="flex gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void confirmAttendance()}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#0071e3] text-white hover:bg-[#0077ed] active:scale-95 transition-all"
                      >
                        យល់ព្រម
                      </button>
                      <button
                        type="button"
                        onClick={cancelAttendance}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.1] dark:border-white/[0.12] hover:bg-[#f5f5f7] dark:hover:bg-white/[0.14] active:scale-95 transition-all"
                      >
                        បោះបង់
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {pendingScore && (
                <div className="flex justify-start">
                  <div className="motion-message-in max-w-[90%] rounded-2xl rounded-bl-md border border-[#34c759]/30 bg-[#edf9f0] dark:bg-emerald-500/10 p-3 space-y-2">
                    <p className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      បញ្ជាក់ការកត់ត្រាពិន្ទុ
                    </p>
                    <p className="text-xs text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {pendingScore.studentName} · ថ្នាក់ទី {pendingScore.className}
                    </p>
                    <p className="text-xs text-[#6e6e73] dark:text-[#d1d1d6]">
                      {pendingScore.subjectName} = {pendingScore.value} —{' '}
                      {scoreTargetLabel(pendingScore)}
                    </p>
                    <div className="flex gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void confirmScore()}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#34c759] text-white hover:bg-[#28a745] active:scale-95 transition-all"
                      >
                        យល់ព្រម
                      </button>
                      <button
                        type="button"
                        onClick={cancelScore}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.1] dark:border-white/[0.12] hover:bg-[#f5f5f7] dark:hover:bg-white/[0.14] active:scale-95 transition-all"
                      >
                        បោះបង់
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {pendingAsk && pendingAsk.queue[0] && (
                <div className="flex justify-start" data-testid="ai-ask-card">
                  <div className="motion-message-in max-w-[90%] rounded-2xl rounded-bl-md border border-[#0071e3]/30 bg-[#eef5ff] dark:bg-blue-500/10 p-3 space-y-2">
                    <p className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {pendingAsk.queue[0].question}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {pendingAsk.queue[0].options.map((opt, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => answerAsk(opt)}
                          className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-white/[0.08] text-[#0071e3] border border-[#0071e3]/30 hover:bg-[#0071e3] hover:text-white active:scale-95 transition-all"
                        >
                          {opt.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={cancelAsk}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.1] dark:border-white/[0.12] active:scale-95 transition-all"
                      >
                        បោះបង់
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {pendingBatch && (
                <div className="flex justify-start" data-testid="ai-batch-card">
                  <div className="motion-message-in max-w-[90%] rounded-2xl rounded-bl-md border border-[#ff9500]/30 bg-[#fff6e9] dark:bg-orange-500/10 p-3 space-y-2">
                    <p className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      បញ្ជាក់ការកែប្រែ ({pendingBatch.length})
                    </p>
                    <ul className="space-y-1 text-xs text-[#1d1d1f] dark:text-[#f5f5f7] max-h-48 overflow-y-auto">
                      {pendingBatch.map((a, i) => (
                        <li key={i}>
                          {a.kind === 'holiday'
                            ? `ថ្ងៃឈប់សម្រាក ${formatKhmerDate(a.date)} (ថ្ងៃ${khmerWeekday(a.date)})៖ ${a.label}`
                            : a.kind === 'attendance'
                            ? `${a.intent.studentName} (ថ្នាក់ទី ${a.intent.className}) — វត្តមាន ${formatKhmerDate(
                                a.intent.date
                              )}៖ ${attendanceStatusLabel(a.intent.status)}`
                            : `${a.intent.studentName} (ថ្នាក់ទី ${a.intent.className}) — ${a.intent.subjectName} = ${
                                a.intent.value
                              } (${scoreTargetLabel(a.intent)})`}
                        </li>
                      ))}
                    </ul>
                    <div className="flex gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void confirmBatch()}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[#0071e3] text-white hover:bg-[#0077ed] active:scale-95 transition-all"
                      >
                        យល់ព្រម
                      </button>
                      <button
                        type="button"
                        onClick={cancelBatch}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.1] dark:border-white/[0.12] hover:bg-[#f5f5f7] dark:hover:bg-white/[0.14] active:scale-95 transition-all"
                      >
                        បោះបង់
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {sending && (
                <div className="flex justify-start">
                  <div className="motion-message-in bg-[#f5f5f7] dark:bg-white/[0.08] rounded-2xl rounded-bl-md px-4 py-3">
                    <TypingDots className="text-[#86868b]" />
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] bg-[#fafafc] dark:bg-[#161618] shrink-0">
              {config ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="សួរអ្វីមួយ…"
                    aria-label="សំណួរទៅកាន់ AI"
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full text-sm bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                  />
                  <AppleButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    icon={<Send size={14} />}
                    disabled={sending || !input.trim()}
                  >
                    ផ្ញើ
                  </AppleButton>
                </form>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-[#86868b] dark:text-[#98989d]">{NO_KEY_TEXT}</p>
                  <AppleButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Settings size={14} />}
                    onClick={() => {
                      setOpen(false);
                      setActiveView('settings');
                    }}
                  >
                    បើកការកំណត់
                  </AppleButton>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
