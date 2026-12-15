import type { AiAssistantConfig } from '../settings/AiAssistantCard';

export const GEMINI_MODEL = 'gemini-2.0-flash';
export const DEEPSEEK_MODEL = 'deepseek-chat';

/**
 * Sends a prompt to the teacher's chosen AI provider using the locally stored
 * API key. Throws on network/provider errors; the caller maps the error to a
 * friendly Khmer message. The key is only ever sent to the chosen provider.
 */
export async function generateAiReply(
  config: AiAssistantConfig,
  prompt: string
): Promise<string> {
  if (config.provider === 'gemini') {
    return callGemini(config.apiKey, prompt);
  }
  return callDeepSeek(config.apiKey, prompt);
}

async function callGemini(apiKey: string, prompt: string): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }),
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

async function callDeepSeek(apiKey: string, prompt: string): Promise<string> {
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages: [{ role: 'user', content: prompt }],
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
