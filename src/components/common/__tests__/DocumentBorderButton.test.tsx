// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { DocumentBorderButton } from '../DocumentBorderButton';

describe('DocumentBorderButton per-rank default', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
  });

  it('opens on the previewed rank tab and saves to that rank setting, not the shared one', async () => {
    render(<DocumentBorderButton borderKey="certificateBorder" enablePerRank activeRank={3} />);

    fireEvent.click(screen.getByRole('button', { name: 'ប្ដូរស៊ុម' }));

    const rank3Tab = await screen.findByRole('tab', { name: /^លេខ ៣/ });
    expect(rank3Tab.getAttribute('aria-selected')).toBe('true');
    expect(
      screen.getByRole('tab', { name: 'ទូទៅ (ដូចគ្នាទាំងអស់)' }).getAttribute('aria-selected')
    ).toBe('false');
    expect(screen.getByRole('tab', { name: /^លេខ ១/ }).getAttribute('aria-selected')).toBe(
      'false'
    );

    fireEvent.click(screen.getByRole('button', { name: 'ក្បាច់ខៀវ' }));

    await waitFor(async () => {
      const row = await db.settings.get('certificateBorder_3');
      expect((row?.value as { presetId?: string } | undefined)?.presetId).toBe('frame-blue');
    });
    expect(await db.settings.get('certificateBorder')).toBeUndefined();

    // Closing and reopening returns to the previewed rank's tab, not «ទូទៅ».
    const closeButtons = screen.getAllByRole('button', { name: 'បិទ' });
    fireEvent.click(closeButtons[closeButtons.length - 1]);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ប្ដូរស៊ុម' }));
    expect(
      (await screen.findByRole('tab', { name: /^លេខ ៣/ })).getAttribute('aria-selected')
    ).toBe('true');
    expect(
      screen.getByRole('tab', { name: 'ទូទៅ (ដូចគ្នាទាំងអស់)' }).getAttribute('aria-selected')
    ).toBe('false');
  });

  it('keeps «ទូទៅ» available: it saves the shared frame for all ranks and closes the dialog', async () => {
    render(<DocumentBorderButton borderKey="certificateBorder" enablePerRank activeRank={3} />);

    fireEvent.click(screen.getByRole('button', { name: 'ប្ដូរស៊ុម' }));
    fireEvent.click(
      await screen.findByRole('tab', { name: 'ទូទៅ (ដូចគ្នាទាំងអស់)' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'ក្បាច់មាស' }));

    await waitFor(async () => {
      const row = await db.settings.get('certificateBorder');
      expect((row?.value as { presetId?: string } | undefined)?.presetId).toBe('frame-gold');
    });
    expect(await db.settings.get('certificateBorder_3')).toBeUndefined();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('still opens on «ទូទៅ» when no rank is active (e.g. no student previewed yet)', async () => {
    render(<DocumentBorderButton borderKey="certificateBorder" enablePerRank />);

    fireEvent.click(screen.getByRole('button', { name: 'ប្ដូរស៊ុម' }));

    expect(
      (await screen.findByRole('tab', { name: 'ទូទៅ (ដូចគ្នាទាំងអស់)' })).getAttribute(
        'aria-selected'
      )
    ).toBe('true');
    expect(screen.getByRole('tab', { name: /^លេខ ៣/ }).getAttribute('aria-selected')).toBe(
      'false'
    );
  });
});

describe('DocumentBorderButton uploaded frame', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });
  afterEach(() => cleanup());

  it('shows the uploaded frame with a delete button that removes it', async () => {
    await db.settings.put({
      key: 'honorRollFramedBorder',
      value: { dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+', width: 2000, height: 1414, fileName: 'mine.svg' },
    });
    render(<DocumentBorderButton borderKey="honorRollFramedBorder" label="ស៊ុមឈ្មោះ" />);
    fireEvent.click(screen.getByRole('button', { name: 'ស៊ុមឈ្មោះ' }));
    expect(await screen.findByText(/mine\.svg/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /លុបរូបនេះ/ }));
    await waitFor(async () => expect(await db.settings.get('honorRollFramedBorder')).toBeUndefined());
    expect(screen.queryByText(/mine\.svg/)).toBeNull();
  });
});
