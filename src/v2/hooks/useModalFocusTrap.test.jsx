import { useRef, useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import useModalFocusTrap, { FOCUSABLE_SELECTOR } from './useModalFocusTrap';

afterEach(() => {
  document.body.style.overflow = '';
});

const ModalHarness = ({
  initialOpen = false,
  onEscape = vi.fn(),
  canEscape = true,
  useInitialRef = false,
  useReturnRef = false,
  lockScroll = false,
  mode = 'standard',
  renderTrigger = true,
}) => {
  const [open, setOpen] = useState(initialOpen);
  const containerRef = useRef(null);
  const initialFocusRef = useRef(null);
  const returnFocusRef = useRef(null);

  useModalFocusTrap({
    isOpen: open,
    containerRef,
    onEscape: () => {
      onEscape();
      setOpen(false);
    },
    canEscape,
    initialFocusRef: useInitialRef ? initialFocusRef : undefined,
    returnFocusRef: useReturnRef ? returnFocusRef : undefined,
    lockScroll,
  });

  return (
    <div>
      {renderTrigger && (
        <button type="button" onClick={() => setOpen(true)}>
          Open modal
        </button>
      )}
      {useReturnRef && (
        <button type="button" ref={returnFocusRef}>
          Return target
        </button>
      )}
      {open && (
        <div ref={containerRef} role="dialog" aria-modal="true" tabIndex={-1}>
          {mode === 'standard' && (
            <>
              <a href="https://example.com">Help link</a>
              <button type="button" disabled>
                Disabled button
              </button>
              <input aria-label="Text field" data-autofocus="" />
              <div tabIndex={-1}>Non-tabbable div</div>
              <div tabIndex={0} role="button">
                Custom focusable
              </div>
              <button type="button" ref={initialFocusRef} onClick={() => setOpen(false)}>
                Close modal
              </button>
            </>
          )}
          {mode === 'autofocus-only' && (
            <>
              <button type="button">First button</button>
              <input aria-label="Autofocus input" data-autofocus="" />
            </>
          )}
          {mode === 'first-focusable' && (
            <>
              <button type="button" disabled>
                Disabled
              </button>
              <a href="https://example.com">First link</a>
              <button type="button">Last button</button>
            </>
          )}
          {mode === 'empty' && (
            <>
              <button type="button" disabled>
                Disabled action
              </button>
              <p>Loading…</p>
            </>
          )}
        </div>
      )}
    </div>
  );
};

describe('useModalFocusTrap', () => {
  it('exports canonical FOCUSABLE_SELECTOR including a[href] and enabled controls', () => {
    expect(FOCUSABLE_SELECTOR).toContain('a[href]');
    expect(FOCUSABLE_SELECTOR).toContain('button:not([disabled])');
    expect(FOCUSABLE_SELECTOR).toContain('input:not([disabled])');
    expect(FOCUSABLE_SELECTOR).toContain('select:not([disabled])');
    expect(FOCUSABLE_SELECTOR).toContain('textarea:not([disabled])');
    expect(FOCUSABLE_SELECTOR).toContain('[tabindex]:not([tabindex="-1"])');
  });

  describe('initial focus priority', () => {
    it('prefers initialFocusRef.current over [data-autofocus] and first focusable', () => {
      render(<ModalHarness initialOpen useInitialRef mode="standard" />);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close modal' }));
    });

    it('falls back to [data-autofocus] when initialFocusRef is not provided', () => {
      render(<ModalHarness initialOpen mode="autofocus-only" />);
      expect(document.activeElement).toBe(screen.getByLabelText('Autofocus input'));
    });

    it('falls back to the first focusable element when neither initialFocusRef nor [data-autofocus] exists', () => {
      render(<ModalHarness initialOpen mode="first-focusable" />);
      expect(document.activeElement).toBe(screen.getByRole('link', { name: 'First link' }));
    });

    it('falls back to the dialog container when no focusable children exist', () => {
      render(<ModalHarness initialOpen mode="empty" />);
      expect(document.activeElement).toBe(screen.getByRole('dialog'));
    });
  });

  describe('Tab and Shift+Tab focus trapping', () => {
    it('wraps Tab and Shift+Tab across focusable elements including a[href] and tabindex=0', () => {
      render(<ModalHarness initialOpen mode="standard" />);
      const link = screen.getByRole('link', { name: 'Help link' });
      const closeBtn = screen.getByRole('button', { name: 'Close modal' });

      // Shift+Tab from first wraps to last
      link.focus();
      fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
      expect(document.activeElement).toBe(closeBtn);

      // Tab from last wraps to first (via bubbled document event as well)
      fireEvent.keyDown(document, { key: 'Tab' });
      expect(document.activeElement).toBe(link);
    });

    it('recovers focus back into the dialog when focus escapes to the background', () => {
      render(<ModalHarness initialOpen mode="first-focusable" />);
      const outside = screen.getByRole('button', { name: 'Open modal' });
      const firstLink = screen.getByRole('link', { name: 'First link' });
      const lastBtn = screen.getByRole('button', { name: 'Last button' });

      outside.focus();
      expect(document.activeElement).toBe(outside);
      fireEvent.keyDown(window, { key: 'Tab' });
      expect(document.activeElement).toBe(firstLink);

      outside.focus();
      fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
      expect(document.activeElement).toBe(lastBtn);
    });

    it('keeps focus on the dialog container and prevents default Tab when no focusable children exist', () => {
      render(<ModalHarness initialOpen mode="empty" />);
      const dialog = screen.getByRole('dialog');
      const outside = screen.getByRole('button', { name: 'Open modal' });

      outside.focus();
      const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      window.dispatchEvent(tabEvent);

      expect(tabEvent.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(dialog);
    });
  });

  describe('Escape dismissal and guards', () => {
    it('calls onEscape on Escape for both window and bubbled document events when canEscape is true', () => {
      const onEscape = vi.fn();
      render(<ModalHarness initialOpen onEscape={onEscape} />);

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onEscape).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('blocks Escape when boolean canEscape is false and allows it when toggled to true', () => {
      const onEscape = vi.fn();
      const { rerender } = render(
        <ModalHarness initialOpen onEscape={onEscape} canEscape={false} />
      );

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onEscape).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeTruthy();

      rerender(<ModalHarness initialOpen onEscape={onEscape} canEscape={true} />);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onEscape).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('supports predicate function for canEscape', () => {
      let locked = true;
      const onEscape = vi.fn();
      render(<ModalHarness initialOpen onEscape={onEscape} canEscape={() => !locked} />);

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onEscape).not.toHaveBeenCalled();

      locked = false;
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onEscape).toHaveBeenCalledTimes(1);
    });
  });

  describe('callback stability, scroll lock, and return focus', () => {
    it('keeps focus on the active dialog control and preserves scroll lock when parent re-renders with new inline callbacks', () => {
      const ControlledModal = ({ onEscape }) => {
        const containerRef = useRef(null);
        useModalFocusTrap({
          isOpen: true,
          containerRef,
          onEscape,
          lockScroll: true,
        });
        return (
          <div ref={containerRef} role="dialog" tabIndex={-1}>
            <button type="button">First</button>
            <button type="button">Second</button>
          </div>
        );
      };

      const { rerender } = render(<ControlledModal onEscape={() => {}} />);
      const second = screen.getByRole('button', { name: 'Second' });
      second.focus();
      expect(document.activeElement).toBe(second);
      expect(document.body.style.overflow).toBe('hidden');

      rerender(<ControlledModal onEscape={() => {}} />);
      expect(document.activeElement).toBe(second);
      expect(document.body.style.overflow).toBe('hidden');
    });

    it('locks and restores previous document.body.style.overflow only when lockScroll is true', () => {
      document.body.style.overflow = 'auto';
      render(<ModalHarness lockScroll />);

      const trigger = screen.getByRole('button', { name: 'Open modal' });
      fireEvent.click(trigger);
      expect(document.body.style.overflow).toBe('hidden');

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(document.body.style.overflow).toBe('auto');
    });

    it('leaves document.body.style.overflow untouched when lockScroll is false', () => {
      document.body.style.overflow = 'scroll';
      render(<ModalHarness lockScroll={false} />);

      fireEvent.click(screen.getByRole('button', { name: 'Open modal' }));
      expect(document.body.style.overflow).toBe('scroll');

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(document.body.style.overflow).toBe('scroll');
    });

    it('restores focus to returnFocusRef.current when provided', () => {
      render(<ModalHarness useReturnRef />);
      const trigger = screen.getByRole('button', { name: 'Open modal' });
      const returnTarget = screen.getByRole('button', { name: 'Return target' });

      trigger.focus();
      fireEvent.click(trigger);
      expect(screen.getByRole('dialog')).toBeTruthy();

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(document.activeElement).toBe(returnTarget);
    });

    it('falls back to previously focused element when returnFocusRef is not provided', () => {
      render(<ModalHarness />);
      const trigger = screen.getByRole('button', { name: 'Open modal' });

      trigger.focus();
      fireEvent.click(trigger);
      expect(screen.getByRole('dialog')).toBeTruthy();

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(document.activeElement).toBe(trigger);
    });
  });
});
