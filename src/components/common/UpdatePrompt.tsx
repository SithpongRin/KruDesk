import React, { useEffect, useState } from 'react';
import { AppleModal } from './AppleModal';
import { AppleButton } from './AppleButton';
import { useAppStore } from '../../store/useAppStore';
import { applyAppUpdate } from '../../lib/appUpdate';

/**
 * Centered pop-up shown when a new app version is waiting.
 * X / «ពេលក្រោយ» / Esc only hide it for now; it shows again every time the app is opened
 * or the tab becomes visible again, until the teacher presses «ធ្វើបច្ចុប្បន្នភាព».
 * Never reloads by itself.
 */
export const UpdatePrompt: React.FC = () => {
  const ready = useAppStore((s) => s.appUpdateReady);
  const dismissed = useAppStore((s) => s.appUpdateDismissed);
  const setDismissed = useAppStore((s) => s.setAppUpdateDismissed);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setDismissed(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [setDismissed]);

  const update = async () => {
    setBusy(true);
    try {
      await applyAppUpdate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppleModal
      isOpen={ready && !dismissed}
      onClose={() => setDismissed(true)}
      title="មានកំណែថ្មី"
      maxWidth="sm"
      footer={
        <>
          <AppleButton variant="secondary" onClick={() => setDismissed(true)} disabled={busy}>
            ពេលក្រោយ
          </AppleButton>
          <AppleButton variant="primary" onClick={update} disabled={busy}>
            ធ្វើបច្ចុប្បន្នភាព
          </AppleButton>
        </>
      }
    >
      <p className="text-sm text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed">
        KruDesk មានកំណែថ្មីរួចរាល់។ សូមចុច «ធ្វើបច្ចុប្បន្នភាព» ដើម្បីប្រើកំណែថ្មី។ ទិន្នន័យរបស់អ្នកនៅដដែល។
      </p>
    </AppleModal>
  );
};
