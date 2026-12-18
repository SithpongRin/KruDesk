import type { AiAssistantConfig, AiProvider } from '../settings/AiAssistantCard';
import { ACTION_PROTOCOL_TEXT } from './aiActions';

/**
 * Provider defaults and the model IDs currently accepted by each provider.
 * Confirmed against provider docs (Dec 2026): Gemini's REST generateContent
 * models are gemini-3.x/4.x (gemini-2.0-flash and gemini-2.5-* are shut down
 * or deprecated); DeepSeek's chat completions now use deepseek-flash /
 * deepseek-v4-pro (deepseek-chat / deepseek-reasoner are retired).
 */
export const GEMINI_MODEL = 'gemini-3.8-flash';
export const DEEPSEEK_MODEL = 'deepseek-flash';

export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'] as const;
export const DEEPSEEK_MODELS = ['deepseek-flash', 'deepseek-v4-pro'] as const;

/** Model options for a provider (shared by Settings and the chat header). */
export function modelsFor(provider: AiProvider): readonly string[] {
  return provider === 'gemini' ? GEMINI_MODELS : DEEPSEEK_MODELS;
}

/** Provider default model when none is saved. */
export function defaultModelFor(provider: AiProvider): string {
  return provider === 'gemini' ? GEMINI_MODEL : DEEPSEEK_MODEL;
}

/** A provider call failed with an HTTP status and (usually) the provider's own message. */
export class AiProviderError extends Error {
  readonly status?: number;
  readonly provider?: 'gemini' | 'deepseek';

  constructor(
    message: string,
    opts: { status?: number; provider?: 'gemini' | 'deepseek' } = {}
  ) {
    super(message);
    this.name = 'AiProviderError';
    this.status = opts.status;
    this.provider = opts.provider;
  }
}

/** Reads the provider's error message from an error response body (error.message / error.status). */
async function providerErrorDetail(res: Response): Promise<string | undefined> {
  try {
    const data = (await res.json()) as { error?: { message?: string; status?: string | number } };
    if (data?.error?.message) return data.error.message;
    if (data?.error?.status != null) return String(data.error.status);
    return undefined;
  } catch {
    return undefined;
  }
}

/** One chat turn sent to the provider. */
export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

/** System text that gives the provider the previous-conversation context. */
function handoffSystemText(note: string): string {
  return (
    'Previous conversation summary. Use it as context to answer naturally and ' +
    'never ask again for what is already here; do not mention this note.\n' +
    note
  );
}

/** System text that gives the provider the teacher's local data plus the confirm-before-write edit protocol. */
function dataSystemText(note: string): string {
  return (
    'Use the local data below to answer factually. Never invent numbers; if the ' +
    'data does not cover the question, say so. If the question does not name a ' +
    'class or month, use the default given in the first lines and state which ' +
    'one you used.\n' +
    ACTION_PROTOCOL_TEXT +
    '\n\n' +
    note
  );
}

/**
 * Sends the recent conversation (plus an optional handoff note and optional
 * local data summary) to the teacher's chosen AI provider. Throws on
 * network/provider errors; the caller maps the error to a friendly Khmer
 * message. The API key is only ever sent to the chosen provider.
 */
export async function generateAiReply(
  config: AiAssistantConfig,
  messages: AiChatMessage[],
  handoffNote?: string,
  dataContext?: string
): Promise<string> {
  if (messages.length === 0) {
    throw new Error('no messages');
  }
  const systemParts: string[] = [];
  if (handoffNote) systemParts.push(handoffSystemText(handoffNote));
  if (dataContext) systemParts.push(dataSystemText(dataContext));
  const systemText = systemParts.join('\n\n') || undefined;
  const model = resolveModel(config);

  if (config.provider === 'gemini') {
    return callGemini(config.apiKey, model, messages, systemText);
  }
  return callDeepSeek(config.apiKey, model, messages, systemText);
}

/** The teacher's chosen model, or the provider default when none is saved. */
function resolveModel(config: AiAssistantConfig): string {
  const chosen = config.model?.trim();
  if (chosen) return chosen;
  return config.provider === 'gemini' ? GEMINI_MODEL : DEEPSEEK_MODEL;
}

async function callGemini(
  apiKey: string,
  model: string,
  messages: AiChatMessage[],
  systemText?: string
): Promise<string> {
  const body: Record<string, unknown> = {
    contents: messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }],
    })),
  };
  if (systemText) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    const detail = await providerErrorDetail(res);
    throw new AiProviderError(
      detail ? `gemini ${res.status}: ${detail}` : `gemini ${res.status}`,
      { status: res.status, provider: 'gemini' }
    );
  }
  const data = (await res.json()) as GeminiResponse;
  const text = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim();
  if (!text) throw new Error('gemini empty response');
  return text;
}

async function callDeepSeek(
  apiKey: string,
  model: string,
  messages: AiChatMessage[],
  systemText?: string
): Promise<string> {
  const out: Array<{ role: string; content: string }> = [];
  if (systemText) {
    out.push({ role: 'system', content: systemText });
  }
  out.push(...messages.map((m) => ({ role: m.role, content: m.text })));
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: out,
    }),
  });
  if (!res.ok) {
    const detail = await providerErrorDetail(res);
    throw new AiProviderError(
      detail ? `deepseek ${res.status}: ${detail}` : `deepseek ${res.status}`,
      { status: res.status, provider: 'deepseek' }
    );
  }
  const data = (await res.json()) as DeepSeekResponse;
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('deepseek empty response');
  return text;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

interface DeepSeekResponse {
  choices?: Array<{ message?: { content?: string } }>;
}
