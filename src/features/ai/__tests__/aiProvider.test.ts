import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateAiReply, GEMINI_MODEL, DEEPSEEK_MODEL } from '../aiProvider';
import type { AiAssistantConfig } from '../../settings/AiAssistantCard';

const geminiConfig: AiAssistantConfig = { provider: 'gemini', apiKey: 'sk-gemini' };
const deepseekConfig: AiAssistantConfig = { provider: 'deepseek', apiKey: 'sk-deepseek' };

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as Response;
}

describe('generateAiReply (provider calls)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('calls Gemini with the stored key and returns the joined answer text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        candidates: [{ content: { parts: [{ text: 'សួស្តី ' }, { text: 'លោកគ្រូ' }] } }],
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const reply = await generateAiReply(geminiConfig, 'ជំរាបសួរ');

    expect(reply).toBe('សួស្តី លោកគ្រូ');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toContain(`models/${GEMINI_MODEL}:generateContent`);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('sk-gemini');
    expect(JSON.parse(init.body as string).contents[0].parts[0].text).toBe('ជំរាបសួរ');
  });

  it('calls DeepSeek with a Bearer key and returns the message content', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: 'មកដល់ហើយ' } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    const reply = await generateAiReply(deepseekConfig, 'hello');

    expect(reply).toBe('មកដល់ហើយ');
    const [url, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('https://api.deepseek.com/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-deepseek');
    expect(JSON.parse(init.body as string).model).toBe(DEEPSEEK_MODEL);
  });

  it('throws when the provider responds with an error status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 401)));

    await expect(generateAiReply(geminiConfig, 'hi')).rejects.toThrow('gemini 401');
  });
});
