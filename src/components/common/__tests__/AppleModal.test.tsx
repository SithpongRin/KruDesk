// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AppleModal } from '../AppleModal';

afterEach(cleanup);

describe('AppleModal', () => {
  it('renders into document.body so tall pages cannot push it off-screen', () => {
    const { container } = render(
      <div className="motion-page">
        <AppleModal isOpen onClose={() => {}} title="នាំចេញ">
          <p>ខ្លឹមសារ</p>
        </AppleModal>
      </div>
    );
    const dialog = screen.getByRole('dialog');
    expect(document.body.contains(dialog)).toBe(true);
    expect(container.contains(dialog)).toBe(false);
  });

  it('renders nothing when closed', () => {
    render(
      <AppleModal isOpen={false} onClose={() => {}} title="x">
        <p>y</p>
      </AppleModal>
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
