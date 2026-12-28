import { useRef, useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import V2OverlayShell from './V2OverlayShell';
import { resetOverlayManager, supportsInert } from '../utils/overlayManager';

const isBackgroundIsolated = (el) => (
  supportsInert() ? Boolean(el.inert) : el.getAttribute('aria-hidden') === 'true'
);

describe('V2OverlayShell', () => {
  beforeEach(() => {
    resetOverlayManager();
    document.body.style.overflow = '';
  });

  afterEach(() => {
    resetOverlayManager();
    document.body.style.overflow = '';
  });

  it('portals into document.body, sets dialog semantics, locks scroll, isolates background, traps Tab, and restores focus', () => {
    const Harness = () => {
      const [open, setOpen] = useState(false);
      const triggerRef = useRef(null);
      return (
        <div>
          <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
            Open overlay
          </button>
          <V2OverlayShell
            isOpen={open}
            onClose={() => setOpen(false)}
            mode="portal"
            ariaLabelledBy="overlay-title"
            className="custom-dialog"
            backdropClassName="custom-backdrop"
            returnFocusRef={triggerRef}
          >
            <h2 id="overlay-title">Overlay Title</h2>
            <button type="button">First action</button>
            <button type="button">Last action</button>
          </V2OverlayShell>
        </div>
      );
    };

    const { container } = render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open overlay' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Overlay Title' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(dialog.closest('[data-v2-overlay-portal="true"]')?.parentElement).toBe(document.body);
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.style.overflow).toBe('hidden');
    expect(isBackgroundIsolated(container)).toBe(true);

    const firstBtn = screen.getByRole('button', { name: 'First action' });
    const lastBtn = screen.getByRole('button', { name: 'Last action' });
    expect(document.activeElement).toBe(firstBtn);

    // Shift+Tab from first wraps to last
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastBtn);

    // Tab from last wraps to first
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(firstBtn);

    // Escape closes and restores focus, scroll, and background isolation
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(isBackgroundIsolated(container)).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('supports backdrop click dismissal in both sibling and container backdrop layouts', () => {
    const onCloseSibling = vi.fn();
    const { unmount } = render(
      <V2OverlayShell
        isOpen
        onClose={onCloseSibling}
        mode="portal"
        ariaLabel="Sibling backdrop dialog"
        backdropClassName="test-sibling-backdrop"
      >
        <button type="button">Inside</button>
      </V2OverlayShell>
    );

    fireEvent.click(document.querySelector('.test-sibling-backdrop'));
    expect(onCloseSibling).toHaveBeenCalledTimes(1);
    unmount();

    const onCloseContainer = vi.fn();
    render(
      <V2OverlayShell
        isOpen
        onClose={onCloseContainer}
        mode="portal"
        ariaLabel="Container backdrop dialog"
        backdropAsContainer
        backdropClassName="test-container-backdrop"
      >
        <button type="button">Inside container</button>
      </V2OverlayShell>
    );

    // Clicking inside dialog must not dismiss
    fireEvent.click(screen.getByRole('button', { name: 'Inside container' }));
    expect(onCloseContainer).not.toHaveBeenCalled();

    // Clicking backdrop container dismisses
    fireEvent.click(document.querySelector('.test-container-backdrop'));
    expect(onCloseContainer).toHaveBeenCalledTimes(1);
  });

  it('renders in place in inline mode without scroll lock or inert while still trapping Tab and handling Escape', () => {
    document.body.style.overflow = 'auto';
    const InlineHarness = () => {
      const [open, setOpen] = useState(false);
      const triggerRef = useRef(null);
      return (
        <div>
          <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
            Open inline
          </button>
          <V2OverlayShell
            isOpen={open}
            onClose={() => setOpen(false)}
            mode="inline"
            ariaLabel="Inline panel"
            className="inline-panel"
            returnFocusRef={triggerRef}
          >
            <input aria-label="Inline input" />
            <button type="button" onClick={() => setOpen(false)}>Close inline</button>
          </V2OverlayShell>
        </div>
      );
    };

    const { container } = render(<InlineHarness />);
    const trigger = screen.getByRole('button', { name: 'Open inline' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Inline panel' });
    expect(container.contains(dialog)).toBe(true);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(document.body.style.overflow).toBe('auto');
    expect(isBackgroundIsolated(container)).toBe(false);

    const input = screen.getByLabelText('Inline input');
    const closeBtn = screen.getByRole('button', { name: 'Close inline' });
    expect(document.activeElement).toBe(input);

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(input);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps scroll lock and inert active across stacked portals until all close and only dismisses the top overlay on Escape', () => {
    const StackedHarness = () => {
      const [firstOpen, setFirstOpen] = useState(true);
      const [secondOpen, setSecondOpen] = useState(false);
      return (
        <div>
          <button type="button">Background button</button>
          <V2OverlayShell
            isOpen={firstOpen}
            onClose={() => setFirstOpen(false)}
            mode="portal"
            ariaLabel="First overlay"
          >
            <button type="button" onClick={() => setSecondOpen(true)}>
              Open second
            </button>
            <button type="button" onClick={() => setFirstOpen(false)}>
              Close first
            </button>
          </V2OverlayShell>
          <V2OverlayShell
            isOpen={secondOpen}
            onClose={() => setSecondOpen(false)}
            mode="portal"
            ariaLabel="Second overlay"
          >
            <button type="button">Second primary</button>
            <button type="button" onClick={() => setSecondOpen(false)}>
              Close second
            </button>
          </V2OverlayShell>
        </div>
      );
    };

    const { container } = render(<StackedHarness />);
    expect(document.body.style.overflow).toBe('hidden');
    expect(isBackgroundIsolated(container)).toBe(true);

    // Open second overlay on top of first
    fireEvent.click(screen.getByRole('button', { name: 'Open second' }));
    const firstPortal = screen.getByRole('dialog', { name: 'First overlay', hidden: true }).closest('[data-v2-overlay-portal="true"]');
    const secondDialog = screen.getByRole('dialog', { name: 'Second overlay' });

    expect(isBackgroundIsolated(container)).toBe(true);
    expect(isBackgroundIsolated(firstPortal)).toBe(true);
    expect(secondDialog).toBeInTheDocument();

    // Tab stays inside second overlay
    const secondPrimary = screen.getByRole('button', { name: 'Second primary' });
    const closeSecond = screen.getByRole('button', { name: 'Close second' });
    expect(document.activeElement).toBe(secondPrimary);
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(closeSecond);

    // Escape closes ONLY the top overlay
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Second overlay' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'First overlay' })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(isBackgroundIsolated(container)).toBe(true);
    expect(isBackgroundIsolated(firstPortal)).toBe(false);

    // Second Escape closes the remaining overlay and cleans up
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'First overlay' })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(isBackgroundIsolated(container)).toBe(false);
  });

  it('forwards ariaDescribedBy to aria-describedby when provided and omits it when undefined', () => {
    const { rerender } = render(
      <V2OverlayShell
        isOpen
        onClose={vi.fn()}
        mode="portal"
        ariaLabel="Described dialog"
        ariaDescribedBy="dialog-description"
      >
        <p id="dialog-description">Description text</p>
        <button type="button">OK</button>
      </V2OverlayShell>
    );

    const dialogWithDesc = screen.getByRole('dialog', { name: 'Described dialog' });
    expect(dialogWithDesc).toHaveAttribute('aria-describedby', 'dialog-description');

    rerender(
      <V2OverlayShell
        isOpen
        onClose={vi.fn()}
        mode="portal"
        ariaLabel="Undescribed dialog"
      >
        <button type="button">OK</button>
      </V2OverlayShell>
    );

    const dialogWithoutDesc = screen.getByRole('dialog', { name: 'Undescribed dialog' });
    expect(dialogWithoutDesc).not.toHaveAttribute('aria-describedby');
  });

  it('cleans up inert and scroll lock reliably when unmounted while open', () => {
    const { container, unmount } = render(
      <V2OverlayShell isOpen onClose={vi.fn()} mode="portal" ariaLabel="Unmounting dialog">
        <button type="button">Action</button>
      </V2OverlayShell>
    );

    expect(document.body.style.overflow).toBe('hidden');
    expect(isBackgroundIsolated(container)).toBe(true);

    unmount();
    expect(document.body.style.overflow).toBe('');
    expect(isBackgroundIsolated(container)).toBe(false);
  });
});
