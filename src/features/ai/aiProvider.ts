import type { AiAssistantConfig } from '../settings/AiAssistantCard';

export const GEMINI_MODEL = 'gemini-2.0-flash';
export const DEEPSEEK_MODEL = 'deepseek-chat';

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

/**
 * Sends the recent conversation (plus an optional handoff note from a previous
 * session) to the teacher's chosen AI provider. Throws on network/provider
 * errors; the caller maps the error to a friendly Khmer message. The API key is
 * only ever sent to the chosen provider.
 */
export async function generateAiReply(
  config: AiAssistantConfig,
  messages: AiChatMessage[],
  handoffNote?: string
): Promise<string> {
  if (messages.length === 0) {
    throw new Error('no messages');
  }
  if (config.provider === 'gemini') {
    return callGemini(config.apiKey, messages, handoffNote);
  }
  return callDeepSeek(config.apiKey, messages, handoffNote);
}

async function callGemini(
  apiKey: string,
  messages: AiChatMessage[],
  handoffNote?: string
): Promise<string> {
  const body: Record<string, unknown> = {
    contents: messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }],
    })),
  };
  if (handoffNote) {
    body.systemInstruction = { parts: [{ text: handoffSystemText(handoffNote) }] };
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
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
    throw new Error(`gemini ${res.status}`);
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
  messages: AiChatMessage[],
  handoffNote?: string
): Promise<string> {
  const out: Array<{ role: string; content: string }> = [];
  if (handoffNote) {
    out.push({ role: 'system', content: handoffSystemText(handoffNote) });
  }
  out.push(...messages.map((m) => ({ role: m.role, content: m.text })));
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages: out,
    }),
  });
  if (!res.ok) {
    throw new Error(`deepseek ${res.status}`);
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
