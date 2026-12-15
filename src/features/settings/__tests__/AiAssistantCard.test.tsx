// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearAllAppData, db, setSetting } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { buildBackupPayload } from '../../../services/backup';
import {
  AI_ASSISTANT_SETTING_KEY,
  isInternalSyncSettingKey,
  isSyncedSettingKey,
} from '../../../services/sync/syncCodec';
import { AiAssistantCard, type AiAssistantConfig } from '../AiAssistantCard';

describe('AiAssistantCard (Settings → ជំនួយការ AI)', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData(db);
    useAppStore.setState({ toasts: [] });
  });

  afterEach(async () => {
    cleanup();
    await clearAllAppData(db);
  });

  it('saves provider + API key locally, then masks the key (never shows it again)', async () => {
    render(<AiAssistantCard />);

    fireEvent.change(screen.getByLabelText('អ្នកផ្ដល់សេវា AI'), {
      target: { value: 'deepseek' },
    });
    fireEvent.change(screen.getByLabelText('API Key'), {
      target: { value: 'sk-test-1234567890' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'រក្សាទុក' }));

    await waitFor(() => {
      expect(screen.getByText('••••••••7890')).toBeInTheDocument();
    });

    const stored = await db.settings.get(AI_ASSISTANT_SETTING_KEY);
    expect(stored?.value).toEqual({ provider: 'deepseek', apiKey: 'sk-test-1234567890' });

    // The full key must never appear in the UI again after saving.
    expect(screen.queryByText('sk-test-1234567890')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('sk-test-1234567890')).not.toBeInTheDocument();

    const toasts = useAppStore.getState().toasts;
    expect(toasts.some((t) => t.type === 'success')).toBe(true);
  });

  it('shows an existing saved key masked and the saved provider label', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-live-abcdef123456',
    });

    render(<AiAssistantCard />);

    await waitFor(() => {
      expect(screen.getByText('••••••••3456')).toBeInTheDocument();
    });
    expect(screen.getByText('Google Gemini')).toBeInTheDocument();
    expect(screen.queryByText('sk-live-abcdef123456')).not.toBeInTheDocument();
  });

  it('rejects an empty key and does not overwrite a saved config', async () => {
    render(<AiAssistantCard />);

    fireEvent.click(screen.getByRole('button', { name: 'រក្សាទុក' }));

    await waitFor(() => {
      const toasts = useAppStore.getState().toasts;
      expect(toasts.some((t) => t.type === 'error' && t.title === 'សូមបញ្ចូល API key')).toBe(
        true
      );
    });
    expect(await db.settings.get(AI_ASSISTANT_SETTING_KEY)).toBeUndefined();
  });

  it('keeps aiAssistant strictly local: never synced and never exported to backup', async () => {
    expect(isSyncedSettingKey(AI_ASSISTANT_SETTING_KEY)).toBe(false);
    expect(isInternalSyncSettingKey(AI_ASSISTANT_SETTING_KEY)).toBe(true);

    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-secret-12345678',
    });

    const payload = await buildBackupPayload(1732176000000, db);
    expect(payload.data.settings.some((s) => s.key === AI_ASSISTANT_SETTING_KEY)).toBe(false);
  });
});
