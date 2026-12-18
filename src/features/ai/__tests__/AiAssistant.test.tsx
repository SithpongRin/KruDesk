// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearAllAppData, db, getSetting, setSetting } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { AI_ASSISTANT_SETTING_KEY, AI_HANDOFF_SETTING_KEY } from '../../../services/sync/syncCodec';
import { AiAssistant, providerErrorMessage } from '../AiAssistant';
import { AiProviderError } from '../aiProvider';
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

    await waitFor(async () => {
      const note = await getSetting<string>(AI_HANDOFF_SETTING_KEY);
      expect(note).toContain('ជំរាបសួរ');
      expect(note).toContain('ចម្លើយសាកល្បង');
    });
  });

  it('shows the previous-conversation note when a handoff is saved', async () => {
    await setSetting<string>(AI_HANDOFF_SETTING_KEY, 'គ្រូ: សួរអំពីអវត្តមានសិស្ស');

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect(screen.getByText(/បន្តពីការសន្ទនាមុន/)).toBeInTheDocument();
    });
  });

  it('sends local attendance data as context when the teacher asks about absences', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });
    const studentId = await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    await db.attendance.add({
      classId,
      studentRef: studentId,
      date: '2026-11-02',
      status: 'អច្ប',
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-11' });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'កែវ ម៉ាលី ឈប់ ១ ដង' }] } }],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'តើអ្នកណាឈប់ច្រើនជាងគេ?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(screen.getByText('កែវ ម៉ាលី ឈប់ ១ ដង')).toBeInTheDocument();
    });

    const [, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const body = JSON.parse(init.body as string);
    const systemText: string = body.systemInstruction.parts[0].text;
    expect(systemText).toContain('ថ្នាក់ទី ៨A');
    expect(systemText).toContain('កែវ ម៉ាលី');
  });

  it('sends local score data as context when the teacher asks about scores', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [{ id: 'math', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 }],
      createdAt: 1,
    });
    const studentId = await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    await db.monthlyScores.add({
      classId,
      studentRef: studentId,
      month: '2026-11',
      scores: { math: 20 },
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-11' });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'កែវ ម៉ាលី ធ្លាក់គណិត' }] } }],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'អ្នកណាធ្លាក់គណិត?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(screen.getByText('កែវ ម៉ាលី ធ្លាក់គណិត')).toBeInTheDocument();
    });

    const [, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const body = JSON.parse(init.body as string);
    const systemText: string = body.systemInstruction.parts[0].text;
    expect(systemText).toContain('គណិតវិទ្យា');
    expect(systemText).toContain('ពិន្ទុប្រចាំខែ វិច្ឆិកា 2026');
  });

  it('renders the assistant reply Markdown cleanly (bold + list)', async () => {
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
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '**ឈប់ ៧ ដង**\n- **ឃុត ភារម្យ** — ៧\n- **ធឿន ភារម្យ** — ៧',
                  },
                ],
              },
            },
          ],
        }),
      } as Response)
    );

    const { container } = render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'hi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(container.querySelector('.ai-reply strong')).not.toBeNull();
      expect(container.querySelectorAll('.ai-reply ul li').length).toBe(2);
    });
  });

  it('shows quick-start suggestions and sends one on click', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'ចម្លើយ' }] } }],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    // Wait for the saved config to load (the input area appears), then click a chip.
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    const chip = screen.getByRole('button', {
      name: 'សិស្សណាឈប់ច្រើនជាងគេ?',
    });
    fireEvent.click(chip);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    const body = JSON.parse(init.body as string);
    expect(body.contents[0].parts[0].text).toBe('សិស្សណាឈប់ច្រើនជាងគេ?');
  });

  it('start fresh writes a handoff and clears the conversation', async () => {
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
          candidates: [{ content: { parts: [{ text: 'ចម្លើយ' }] } }],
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
      expect(screen.getByText('ចម្លើយ')).toBeInTheDocument();
    });

    // The start-fresh button only appears once the send has fully finished.
    const startFresh = await screen.findByRole('button', { name: 'ចាប់ផ្តើមថ្មី' });
    fireEvent.click(startFresh);

    await waitFor(() => {
      expect(screen.getByText(/បន្តពីការសន្ទនាមុន/)).toBeInTheDocument();
    });
    expect(screen.queryByText('ជំរាបសួរ')).not.toBeInTheDocument();
    expect(screen.queryByText('ចម្លើយ')).not.toBeInTheDocument();

    await waitFor(async () => {
      const note = await getSetting<string>(AI_HANDOFF_SETTING_KEY);
      expect(note).toContain('ជំរាបសួរ');
      expect(note).toContain('ចម្លើយ');
    });
  });

  it('auto-handoffs when the conversation grows long, keeping the thread in the handoff note', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      const contents = body.contents as Array<{ parts: Array<{ text: string }> }>;
      const question = contents[contents.length - 1].parts[0].text;
      const n = question.replace('សំណួរ ', '');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: `ចម្លើយ ${n}` }] } }],
        }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });

    // 11 exchanges keep the list on screen (22 messages); the 12th triggers auto-handoff.
    for (let i = 1; i <= 11; i++) {
      fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
        target: { value: `សំណួរ ${i}` },
      });
      fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
      await waitFor(() => {
        expect(screen.getByText(`ចម្លើយ ${i}`)).toBeInTheDocument();
      });
      // Wait for the send to fully finish (typing indicator gone) before the next turn.
      await waitFor(() => {
        expect(screen.queryByLabelText('កំពុងវាយ...')).not.toBeInTheDocument();
      });
    }

    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'សំណួរ 12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    // The list is cleared and the empty state shows the continuation note.
    await waitFor(() => {
      expect(screen.getByText(/បន្តពីការសន្ទនាមុន/)).toBeInTheDocument();
    });
    expect(screen.queryByText('សំណួរ 12')).not.toBeInTheDocument();
    expect(screen.queryByText('ចម្លើយ 12')).not.toBeInTheDocument();

    // The latest exchange survives in the handoff note.
    await waitFor(async () => {
      const note = await getSetting<string>(AI_HANDOFF_SETTING_KEY);
      expect(note).toContain('សំណួរ 12');
      expect(note).toContain('ចម្លើយ 12');
    });
  });

  it('shows a confirm card for an attendance request and writes only after confirm', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'ចម្លើយ' }] } }],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });
    const studentId = await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'ឲ្យ កែវ ម៉ាលី ឈប់ថ្ងៃនេះ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    // Confirm card appears; the provider is not called and nothing is written yet.
    await waitFor(() => {
      expect(screen.getByText('បញ្ជាក់ការកត់ត្រាវត្តមាន')).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await db.attendance.count()).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'យល់ព្រម' }));

    await waitFor(async () => {
      const rows = await db.attendance.toArray();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ classId, studentRef: studentId, status: 'អច្ប' });
    });
    await waitFor(() => {
      expect(screen.getByText(/បានកត់ត្រាវត្តមាន/)).toBeInTheDocument();
    });
  });

  it('does not write when the teacher cancels the attendance confirm card', async () => {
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
          candidates: [{ content: { parts: [{ text: 'ចម្លើយ' }] } }],
        }),
      } as Response)
    );

    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });
    const studentId = await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'ឲ្យ កែវ ម៉ាលី ឈប់ថ្ងៃនេះ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => {
      expect(screen.getByText('បញ្ជាក់ការកត់ត្រាវត្តមាន')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'បោះបង់' }));

    await waitFor(() => {
      expect(screen.getByText(/បោះបង់ការកត់ត្រា/)).toBeInTheDocument();
    });
    expect(await db.attendance.count()).toBe(0);
  });

  it('shows a confirm card for a score request and writes only after confirm', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'ចម្លើយ' }] } }],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [{ id: 'math', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 }],
      createdAt: 1,
    });
    const studentId = await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'ឲ្យ កែវ ម៉ាលី បាន 85 គណិតវិទ្យា' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(screen.getByText('បញ្ជាក់ការកត់ត្រាពិន្ទុ')).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await db.monthlyScores.count()).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'យល់ព្រម' }));

    await waitFor(async () => {
      const rows = await db.monthlyScores.toArray();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ classId, studentRef: studentId, month: '2026-12' });
      expect(rows[0].scores).toEqual({ math: 85 });
    });
    await waitFor(() => {
      expect(screen.getByText(/បានកត់ត្រាពិន្ទុ/)).toBeInTheDocument();
    });
  });

  it('does not write when the teacher cancels the score confirm card', async () => {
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
          candidates: [{ content: { parts: [{ text: 'ចម្លើយ' }] } }],
        }),
      } as Response)
    );

    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [{ id: 'math', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 }],
      createdAt: 1,
    });
    await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'ឲ្យ កែវ ម៉ាលី បាន 85 គណិតវិទ្យា' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => {
      expect(screen.getByText('បញ្ជាក់ការកត់ត្រាពិន្ទុ')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'បោះបង់' }));

    await waitFor(() => {
      expect(screen.getByText(/បោះបង់ការកត់ត្រាពិន្ទុ/)).toBeInTheDocument();
    });
    expect(await db.monthlyScores.count()).toBe(0);
  });

  it('shows the provider default model in the chat header and saves a change', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    const select = (await screen.findByLabelText('ម៉ូដែល')) as HTMLSelectElement;
    expect(select.value).toBe('gemini-3.8-flash');

    fireEvent.change(select, { target: { value: 'gemini-3.6-flash' } });

    await waitFor(async () => {
      const saved = await getSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY);
      expect(saved).toEqual({ provider: 'gemini', apiKey: 'sk-test', model: 'gemini-3.6-flash' });
    });
  });

  it('uses the model saved in the chat header for the next send', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
      model: 'gemini-3.6-flash',
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'ចម្លើយ' }] } }],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));

    await waitFor(() => {
      expect((screen.getByLabelText('ម៉ូដែល') as HTMLSelectElement).value).toBe('gemini-3.6-flash');
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'hi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toContain('models/gemini-3.6-flash:generateContent');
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
        status: 500,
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

  it('shows the key error for a 401 provider response', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ error: { message: 'API key not valid' } }),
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
      expect(screen.getByText(/key មិនត្រឹមត្រូវ ឬគ្មានសិទ្ធិប្រើ/)).toBeInTheDocument();
    });
  });

  it('shows the model-not-found error for a 404 provider response', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ error: { message: 'models/foo is not found' } }),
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
      expect(
        screen.getByText(/ម៉ូដែលនេះរកមិនឃើញ \(សាកប្ដូរម៉ូដែល\)/)
      ).toBeInTheDocument();
    });
  });

  it('lets the AI propose several edits, confirms first, then writes them all', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const block =
      '```kru-actions\n' +
      JSON.stringify([
        { type: 'attendance', class: '៨A', student: 'កែវ ម៉ាលី', date: '2026-12-17', status: 'sick' },
        { type: 'score', class: '៨A', student: 'កែវ ម៉ាលី', subject: 'គណិតវិទ្យា', value: 45, target: 'monthly', month: '2026-12' },
        { type: 'score', class: '៨A', student: 'អ្នកមិនមាន', subject: 'គណិតវិទ្យា', value: 10 },
      ]) +
      '\n```';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'បាទ ខ្ញុំរៀបចំការកែប្រែ។\n' + block }] } }],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [{ id: 'math', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 }],
      createdAt: 1,
    });
    await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    // A follow-up phrasing that the local regex parsers do not handle.
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'សូមកែឲ្យខ្ញុំម្តងទៀត' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => {
      expect(screen.getByTestId('ai-batch-card')).toBeInTheDocument();
    });
    expect(screen.getByText(/រំលង/)).toBeInTheDocument();
    expect(screen.queryByText(/kru-actions/)).not.toBeInTheDocument();
    // Nothing is written before the teacher confirms.
    expect(await db.attendance.count()).toBe(0);
    expect(await db.monthlyScores.count()).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'យល់ព្រម' }));
    await waitFor(async () => {
      expect(await db.attendance.count()).toBe(1);
      expect(await db.monthlyScores.count()).toBe(1);
    });
    expect(screen.getByText('បានរក្សាទុកការកែប្រែ 2 ចំណុច។')).toBeInTheDocument();
  });

  it('writes nothing when the teacher cancels an AI-proposed batch', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const block =
      '```kru-actions\n' +
      JSON.stringify([
        { type: 'attendance', class: '៨A', student: 'កែវ ម៉ាលី', date: '2026-12-17', status: 'sick' },
      ]) +
      '\n```';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: block }] } }] }),
      } as Response)
    );
    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });
    await db.students.add({
      classId,
      order: 1,
      studentId: 'S1',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '2014-01-01',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), { target: { value: 'កែវត្តមាន' } });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => {
      expect(screen.getByTestId('ai-batch-card')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'បោះបង់' }));
    await waitFor(() => {
      expect(screen.getByText('បានបោះបង់ការកែប្រែ។')).toBeInTheDocument();
    });
    expect(await db.attendance.count()).toBe(0);
  });

  it('marks a whole class absent and saves all 29 when the teacher types យល់ព្រម', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const block =
      '```kru-actions\n' +
      JSON.stringify([
        { type: 'attendance', class: '៨A', student: '*', date: '2026-12-18', status: 'unexcused' },
      ]) +
      '\n```';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'បាទ\n' + block }] } }] }),
      } as Response)
    );
    const classId = await db.classes.add({
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });
    for (let i = 1; i <= 29; i++) {
      await db.students.add({
        classId,
        order: i,
        studentId: `S${i}`,
        nameKm: `សិស្ស ${i}`,
        gender: 'ស្រី',
        dateOfBirth: '2014-01-01',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      });
    }
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'សូមឲ្យសិស្សទាំងថ្នាក់អវត្តមានថ្ងៃនេះ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => {
      expect(screen.getByText('បញ្ជាក់ការកែប្រែ (29)')).toBeInTheDocument();
    });
    expect(await db.attendance.count()).toBe(0);

    // Typing the confirm word works exactly like the button.
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), { target: { value: 'យល់ព្រម' } });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => {
      expect(screen.getByText('បានរក្សាទុកការកែប្រែ 29 ចំណុច។')).toBeInTheDocument();
    });
    expect(await db.attendance.count()).toBe(29);
  });

  it('records a holiday after confirm and sends it as context on the next question', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, {
      provider: 'gemini',
      apiKey: 'sk-test',
    });
    const block =
      '```kru-actions\n' +
      JSON.stringify([{ type: 'holiday', date: '2026-12-21', label: 'ថ្ងៃឈប់សម្រាក' }]) +
      '\n```';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'បាទ\n' + block }] } }] }),
      } as Response)
      .mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'បាទ' }] } }] }),
      } as Response);
    vi.stubGlobal('fetch', fetchMock);

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => {
      expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), {
      target: { value: 'ថ្ងៃចន្ទនេះជាថ្ងៃឈប់សម្រាក' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => {
      expect(screen.getByTestId('ai-batch-card')).toBeInTheDocument();
    });
    expect(await db.holidays.count()).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'យល់ព្រម' }));
    await waitFor(async () => {
      expect(await db.holidays.count()).toBe(1);
    });
    expect((await db.holidays.toArray())[0].date).toBe('2026-12-21');

    // Reuse: the next question carries the recorded holiday as context.
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), { target: { value: 'សួស្ដី' } });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(String(fetchMock.mock.calls[1][1].body)).toContain('2026-12-21');
  });
});

describe('providerErrorMessage', () => {
  it('maps provider statuses to short Khmer lines', () => {
    expect(providerErrorMessage(new AiProviderError('x', { status: 400, provider: 'gemini' }))).toBe(
      'key មិនត្រឹមត្រូវ ឬគ្មានសិទ្ធិប្រើ'
    );
    expect(providerErrorMessage(new AiProviderError('x', { status: 403 }))).toBe(
      'key មិនត្រឹមត្រូវ ឬគ្មានសិទ្ធិប្រើ'
    );
    expect(providerErrorMessage(new AiProviderError('x', { status: 404 }))).toBe(
      'ម៉ូដែលនេះរកមិនឃើញ (សាកប្ដូរម៉ូដែល)'
    );
    expect(providerErrorMessage(new AiProviderError('x', { status: 429 }))).toBe(
      'អស់កូតា/លើសកំណត់ សាកពេលក្រោយ'
    );
    expect(providerErrorMessage(new AiProviderError('x', { status: 500 }))).toContain(
      'មានបញ្ហាក្នុងការទាក់ទងសេវាកម្ម AI'
    );
    expect(providerErrorMessage(new TypeError('Failed to fetch'))).toBe(
      'មិនអាចភ្ជាប់ទៅសេវាកម្ម AI បានទេ'
    );
  });
});

describe('AiAssistant clarification card (L43)', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData(db);
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    await clearAllAppData(db);
  });

  it('shows a confirm card for «ថ្នាក់ទី 9A», and with an unknown class asks first, then confirms', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, { provider: 'gemini', apiKey: 'sk-test' });
    const block =
      'សូមគ្រូចុច យល់ព្រម\n```kru-actions\n' +
      JSON.stringify([{ type: 'attendance', class: 'ថ្នាក់ទី 12Z', student: '*', date: '2026-12-18', status: 'unexcused' }]) +
      '\n```';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: block }] } }] }),
      } as Response)
    );
    const classId = await db.classes.add({
      name: '9A', gradeLevel: 9, academicYear: '2026-2027', color: '#0071e3', subjects: [], createdAt: 1,
    });
    await db.students.add({
      classId, order: 1, studentId: 'S1', nameKm: 'កែវ ម៉ាលី', gender: 'ស្រី',
      dateOfBirth: '2014-01-01', status: 'active', createdAt: 1, updatedAt: 1,
    });
    useAppStore.setState({ selectedClassId: null, selectedMonth: '2026-12' });

    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), { target: { value: 'សូមកែឲ្យខ្ញុំម្តងទៀត' } });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));

    await waitFor(() => expect(screen.getByTestId('ai-ask-card')).toBeInTheDocument());
    // The misleading «press យល់ព្រម» from the provider is dropped; nothing written yet.
    expect(screen.queryByText(/សូមគ្រូចុច/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('ai-batch-card')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ថ្នាក់ទី 9A' }));
    await waitFor(() => expect(screen.getByTestId('ai-batch-card')).toBeInTheDocument());
    expect(await db.attendance.count()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'យល់ព្រម' }));
    await waitFor(async () => expect(await db.attendance.count()).toBe(1));
  });

  it('a typed «យល់ព្រម» with nothing open is answered locally, not by the provider', async () => {
    await setSetting<AiAssistantConfig>(AI_ASSISTANT_SETTING_KEY, { provider: 'gemini', apiKey: 'sk-test' });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<AiAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'បើកជំនួយការ AI' }));
    await waitFor(() => expect(screen.getByLabelText('សំណួរទៅកាន់ AI')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('សំណួរទៅកាន់ AI'), { target: { value: 'យល់ព្រម' } });
    fireEvent.click(screen.getByRole('button', { name: 'ផ្ញើ' }));
    await waitFor(() => expect(screen.getByText(/មិនមានការកែប្រែណាមួយត្រូវបញ្ជាក់/)).toBeInTheDocument());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
