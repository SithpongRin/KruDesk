// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllAppData, db } from '../../db/database';
import { defaultPrintSettings } from '../../db/defaultTemplates';
import { useTemplateStore } from '../useTemplateStore';

describe('useTemplateStore printSettings backScalePercent migration', () => {
  beforeEach(async () => {
    await clearAllAppData();
    useTemplateStore.getState().resetPrintSettings();
  });

  it('migrates legacy unflagged backScalePercent: 95 back to 100 on loadFromDatabase', async () => {
    await db.settings.put({
      key: 'printSettings',
      value: {
        ...defaultPrintSettings,
        duplexOffsetXmM: 2,
        duplexOffsetYmM: 1,
        backScalePercent: 95,
      },
    });

    await useTemplateStore.getState().loadFromDatabase();
    const loaded = useTemplateStore.getState().printSettings;
    expect(loaded.backScalePercent).toBe(100);
    expect(loaded.backScaleUserSet).toBe(true);
    expect(loaded.duplexOffsetXmM).toBe(2);
    expect(loaded.duplexOffsetYmM).toBe(1);

    const persisted = await db.settings.get('printSettings');
    expect((persisted?.value as any)?.backScalePercent).toBe(100);
    expect((persisted?.value as any)?.backScaleUserSet).toBe(true);
  });

  it('keeps backScalePercent: 95 when backScaleUserSet is true', async () => {
    useTemplateStore.getState().updatePrintSetting('backScalePercent', 95);
    expect(useTemplateStore.getState().printSettings.backScaleUserSet).toBe(true);

    // Wait a microtask for async db.settings.put inside updatePrintSetting
    await new Promise((r) => setTimeout(r, 20));
    useTemplateStore.getState().resetPrintSettings();

    await useTemplateStore.getState().loadFromDatabase();
    const loaded = useTemplateStore.getState().printSettings;
    expect(loaded.backScalePercent).toBe(95);
    expect(loaded.backScaleUserSet).toBe(true);
  });
});
