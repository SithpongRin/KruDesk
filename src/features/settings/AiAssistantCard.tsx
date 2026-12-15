import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bot, Eye, EyeOff, KeyRound, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { db, setSetting } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { AI_ASSISTANT_SETTING_KEY } from '../../services/sync/syncCodec';
import {
  DEEPSEEK_MODEL,
  DEEPSEEK_MODELS,
  GEMINI_MODEL,
  GEMINI_MODELS,
} from '../ai/aiProvider';

export type AiProvider = 'gemini' | 'deepseek';

export interface AiAssistantConfig {
  provider: AiProvider;
  apiKey: string;
  /** Optional chosen model; when missing, aiProvider uses the provider default. */
  model?: string;
}

export function isAiAssistantConfig(value: unknown): value is AiAssistantConfig {
  if (typeof value !== 'object' || value === null) return false;
  const o = value as Record<string, unknown>;
  return (
    (o.provider === 'gemini' || o.provider === 'deepseek') &&
    typeof o.apiKey === 'string' &&
    (o.model === undefined || typeof o.model === 'string')
  );
}

function modelsFor(provider: AiProvider): readonly string[] {
  return provider === 'gemini' ? GEMINI_MODELS : DEEPSEEK_MODELS;
}

function defaultModelFor(provider: AiProvider): string {
  return provider === 'gemini' ? GEMINI_MODEL : DEEPSEEK_MODEL;
}

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length >= 8) return `••••••••${trimmed.slice(-4)}`;
  return '••••••••';
}

const PROVIDER_OPTIONS: Array<{ value: AiProvider; label: string }> = [
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'deepseek', label: 'DeepSeek' },
];

/** Settings → «ជំនួយការ AI»: teacher's own AI provider + API key, stored only on this device. */
export const AiAssistantCard: React.FC = () => {
  const { addToast } = useAppStore();
  const row = useLiveQuery(() => db.settings.get(AI_ASSISTANT_SETTING_KEY), []);
  const saved = isAiAssistantConfig(row?.value) ? row.value : undefined;

  const [editing, setEditing] = useState(false);
  const [provider, setProvider] = useState<AiProvider>(saved?.provider ?? 'gemini');
  const [model, setModel] = useState<string>(
    saved?.model ?? defaultModelFor(saved?.provider ?? 'gemini')
  );
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleEdit = () => {
    const nextProvider = saved?.provider ?? 'gemini';
    setProvider(nextProvider);
    setModel(saved?.model ?? defaultModelFor(nextProvider));
    setApiKey('');
    setShowKey(false);
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed) {
      addToast({ type: 'error', title: 'សូមបញ្ចូល API key' });
      return;
    }
    setIsSaving(true);
    try {
      await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
        provider,
        apiKey: trimmed,
        model,
      });
      setApiKey('');
      setShowKey(false);
      setEditing(false);
      addToast({
        type: 'success',
        title: 'បានរក្សាទុកការកំណត់ AI',
        message: 'គន្លឹះ API ត្រូវបានរក្សាទុកតែក្នុងឧបករណ៍នេះប៉ុណ្ណោះ។',
      });
    } catch {
      addToast({ type: 'error', title: 'មិនអាចរក្សាទុកបានទេ', message: 'សូមព្យាយាមម្ដងទៀត។' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async () => {
    await db.settings.delete(AI_ASSISTANT_SETTING_KEY);
    setProvider('gemini');
    setModel(defaultModelFor('gemini'));
    setApiKey('');
    setShowKey(false);
    setEditing(false);
    addToast({ type: 'info', title: 'បានលុបការកំណត់ AI' });
  };

  const savedLabel = saved
    ? PROVIDER_OPTIONS.find((p) => p.value === saved.provider)?.label ?? saved.provider
    : null;

  return (
    <AppleCard
      title={
        <span className="flex items-center gap-2">
          <Bot size={17} className="text-[#0071e3]" />
          <span>ជំនួយការ AI</span>
        </span>
      }
      subtitle="ជ្រើសរើសអ្នកផ្ដល់សេវា AI និងបញ្ចូល API key ផ្ទាល់ខ្លួន។ គន្លឹះត្រូវបានរក្សាទុកតែក្នុងឧបករណ៍នេះ មិនបញ្ជូនទៅ Cloud ទេ។"
    >
      {saved && !editing ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0071e3]/10 text-[#0071e3] flex items-center justify-center shrink-0">
                <KeyRound size={18} />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
                  {savedLabel}
                </div>
                <div className="text-xs text-[#86868b] dark:text-[#98989d] font-mono">
                  {maskKey(saved.apiKey)}
                </div>
                <div className="text-xs text-[#86868b] dark:text-[#98989d]">
                  ម៉ូដែល៖ {saved.model ?? defaultModelFor(saved.provider)}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <AppleButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleEdit}
              >
                ប្ដូរ
              </AppleButton>
              <AppleButton
                type="button"
                variant="ghost"
                size="sm"
                icon={<Trash2 size={14} />}
                onClick={() => void handleRemove()}
              >
                លុប
              </AppleButton>
            </div>
          </div>

          <div className="p-3 rounded-2xl border flex items-start gap-2.5 text-xs bg-[#edf9f0] dark:bg-emerald-500/10 border-[#c8eed0] dark:border-emerald-500/20 text-[#1d1d1f] dark:text-emerald-100">
            <ShieldCheck size={16} className="text-[#34c759] shrink-0 mt-0.5" />
            <span>គន្លឹះ API ត្រូវបានរក្សាទុកតែក្នុងម៉ាស៊ីននេះ (IndexedDB) — មិនបញ្ជូនទៅ Cloud និងមិនដាក់ក្នុងឯកសារ Backup។</span>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="ai-provider"
              className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] mb-1.5"
            >
              អ្នកផ្ដល់សេវា AI
            </label>
            <select
              id="ai-provider"
              value={provider}
              onChange={(e) => {
                const next = e.target.value as AiProvider;
                setProvider(next);
                setModel(defaultModelFor(next));
              }}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
            >
              {PROVIDER_OPTIONS.map((p) => (
                <option key={p.value} value={p.value} className="dark:bg-[#1c1c1e]">
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ai-model"
              className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] mb-1.5"
            >
              ម៉ូដែល AI
            </label>
            <select
              id="ai-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
            >
              {modelsFor(provider).map((m) => (
                <option key={m} value={m} className="dark:bg-[#1c1c1e]">
                  {m}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#86868b] dark:text-[#98989d] mt-1">
              បើមិនជ្រើសរើស នឹងប្រើម៉ូដែលលំនាំដើមរបស់អ្នកផ្ដល់សេវា។
            </p>
          </div>

          <div>
            <label
              htmlFor="ai-api-key"
              className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] mb-1.5"
            >
              API Key
            </label>
            <div className="relative">
              <input
                id="ai-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="បញ្ចូល API key របស់អ្នក"
                autoComplete="off"
                className="w-full px-3.5 py-2.5 pr-11 rounded-xl text-sm bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'លាក់ API key' : 'បង្ហាញ API key'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white"
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="text-[11px] text-[#86868b] dark:text-[#98989d] mt-1">
              ក្រោយពេលរក្សាទុក គន្លឹះនឹងត្រូវលាក់ជាសញ្ញា •••• ហើយមិនបង្ហាញពេញម្ដងទៀតឡើយ។
            </p>
          </div>

          <div className="flex justify-end gap-2">
            {saved && (
              <AppleButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditing(false)}
              >
                បោះបង់
              </AppleButton>
            )}
            <AppleButton
              type="submit"
              variant="primary"
              size="sm"
              icon={<Save size={15} />}
              disabled={isSaving}
            >
              {isSaving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
            </AppleButton>
          </div>
        </form>
      )}

      {saved && !editing && (
        <div className="mt-3">
          <AppleBadge variant="green" size="sm">
            បានកំណត់រួចរាល់
          </AppleBadge>
        </div>
      )}
    </AppleCard>
  );
};
