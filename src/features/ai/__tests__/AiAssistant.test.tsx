// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearAllAppData, db, setSetting } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { AI_ASSISTANT_SETTING_KEY } from '../../../services/sync/syncCodec';
import { AiAssistant } from '../AiAssistant';
import type { AiAssistantConfig } from '../../settings/AiAssistantCard';

describe('AiAssistant (AI chat dock)', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData(db);
    useAppStore.setState({ toasts: [], activeView: 'dashboard' });
  });

  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    await clearAllAppData(db);
  });

  it('points the teacher to Settings when no API key is saved', async () => {
    render(<AiAssistant />);

    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect(screen.getByText(/មិនទាន់មាន API key/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'បើកការកំណត់' }));
    expect(useAppStore.getState().activeView).toBe('settings');
  });

  it('sends a prompt and renders the assistant reply (Gemini path)', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'ចម្លើយសាកល្បង' }] } }],
        }),
      } as Response)
    );

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'ជំរាបសួរ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(screen.getByText('ចម្លើយសាកល្បង')).toBeInTheDocument();
    });
    expect(screen.getByText('ជំរាបសួរ')).toBeInTheDocument();
  });

  it('shows a friendly Khmer error when the provider call fails', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'deepseek',
      apiKey: 'sk-test',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
      } as Response)
    );

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'hi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(screen.getByText(/មានបញ្ហាក្នុងការទាក់ទងសេវាកម្ម AI/)).toBeInTheDocument();
    });
  });
});
