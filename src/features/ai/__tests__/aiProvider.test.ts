import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AiProviderError,
  generateAiReply,
  GEMINI_MODEL,
  DEEPSEEK_MODEL,
  type AiChatMessage,
} from '../aiProvider';
import type { AiAssistantConfig } from '../../settings/AiAssistantCard';

const geminiConfig: AiAssistantConfig = { provider: 'gemini', apiKey: 'sk-gemini' };
const deepseekConfig: AiAssistantConfig = { provider: 'deepseek', apiKey: 'sk-deepseek' };

const history: AiChatMessage[] = [
  { role: 'user', text: 'តើថ្ងៃនេះមានមេរៀនអ្វី?' },
  { role: 'assistant', text: 'ថ្ងៃនេះមានមេរៀនគណិតវិទ្យា។' },
  { role: 'user', text: 'ហើយសិស្សណាខ្លះអវត្តមាន?' },
];

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as Response;
}

describe('generateAiReply (provider calls)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('calls Gemini with the full conversation and returns the joined answer text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        candidates: [{ content: { parts: [{ text: 'សិស្ស 3 នាក់ ' }, { text: 'អវត្តមាន' }] } }],
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const reply = await generateAiReply(geminiConfig, history);

    expect(reply).toBe('សិស្ស 3 នាក់ អវត្តមាន');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toContain(`models/${GEMINI_MODEL}:generateContent`);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('sk-gemini');
    const body = JSON.parse(init.body as string);
    expect(body.contents).toHaveLength(3);
    expect(body.contents[0]).toEqual({ role: 'user', parts: [{ text: history[0].text }] });
    expect(body.contents[1].role).toBe('model');
    expect(body.systemInstruction).toBeUndefined();
  });

  it('includes the handoff note as Gemini system context', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    await generateAiReply(geminiConfig, history, 'គ្រូបានសួរអំពីអវត្តមានសិស្ស');

    const [, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const body = JSON.parse(init.body as string);
    expect(body.systemInstruction.parts[0].text).toContain('គ្រូបានសួរអំពីអវត្តមានសិស្ស');
  });

  it('includes both handoff note and local data summary as system context', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    await generateAiReply(geminiConfig, history, 'សង្ខេបចាស់', 'ទិន្នន័យវត្តមាន៖ …');

    const [, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const body = JSON.parse(init.body as string);
    const systemText: string = body.systemInstruction.parts[0].text;
    expect(systemText).toContain('សង្ខេបចាស់');
    expect(systemText).toContain('ទិន្នន័យវត្តមាន៖');
  });

  it('calls DeepSeek with system context + history and a Bearer key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: 'មកដល់ហើយ' } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    const reply = await generateAiReply(deepseekConfig, history, 'សង្ខេបមុន');

    expect(reply).toBe('មកដល់ហើយ');
    const [url, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('https://api.deepseek.com/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-deepseek');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe(DEEPSEEK_MODEL);
    expect(body.messages).toHaveLength(4);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[0].content).toContain('សង្ខេបមុន');
    expect(body.messages[1]).toEqual({ role: 'user', content: history[0].text });
  });

  it('uses the configured Gemini model instead of the default', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    await generateAiReply({ ...geminiConfig, model: 'gemini-3.6-flash' }, history);

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toContain('models/gemini-3.6-flash:generateContent');
    expect(url).not.toContain(GEMINI_MODEL);
  });

  it('uses the configured DeepSeek model instead of the default', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    await generateAiReply({ ...deepseekConfig, model: 'deepseek-v4-pro' }, history);

    const [, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('deepseek-v4-pro');
  });

  it('falls back to the provider default when no model is saved', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    await generateAiReply({ provider: 'gemini', apiKey: 'sk-gemini' }, history);

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toContain(`models/${GEMINI_MODEL}:generateContent`);
  });

  it('throws when the provider responds with an error status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false, 401)));

    await expect(generateAiReply(geminiConfig, history)).rejects.toThrow('gemini 401');
  });

  it('throws an AiProviderError carrying the status and the provider message (Gemini)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: { message: 'API key not valid' } }, false, 400))
    );

    await expect(generateAiReply(geminiConfig, history)).rejects.toBeInstanceOf(AiProviderError);
    await expect(generateAiReply(geminiConfig, history)).rejects.toMatchObject({
      status: 400,
      provider: 'gemini',
    });
    await expect(generateAiReply(geminiConfig, history)).rejects.toThrow('API key not valid');
  });

  it('throws an AiProviderError carrying the status for DeepSeek errors too', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { message: 'Insufficient Balance' } }, false, 429)
      )
    );

    await expect(generateAiReply(deepseekConfig, history)).rejects.toMatchObject({
      status: 429,
      provider: 'deepseek',
    });
    await expect(generateAiReply(deepseekConfig, history)).rejects.toThrow('Insufficient Balance');
  });

  it('throws when no messages are provided', async () => {
    await expect(generateAiReply(geminiConfig, [])).rejects.toThrow('no messages');
  });

  it('tells the provider it may propose edits but the teacher must confirm', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    await generateAiReply(geminiConfig, history, undefined, 'ថ្នាក់: ៨A');

    const [, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const body = JSON.parse(init.body as string);
    const system = body.systemInstruction.parts[0].text as string;
    expect(system).toContain('kru-actions');
    expect(system).toContain('confirm');
    expect(system).toContain('ថ្នាក់: ៨A');
  });
});
