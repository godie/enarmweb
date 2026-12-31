import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import V2ExamTimer from './V2ExamTimer';

describe('V2ExamTimer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('increments every second and updates elapsedRef synchronously', () => {
    vi.useFakeTimers();
    const elapsedRef = { current: 0 };

    render(
      <V2ExamTimer
        isRunning
        resetKey={1}
        elapsedRef={elapsedRef}
        ariaLabelPrefix='Tiempo transcurrido'
      />
    );

    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByLabelText('Tiempo transcurrido: 00:00')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(0);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('00:01')).toBeInTheDocument();
    expect(screen.getByLabelText('Tiempo transcurrido: 00:01')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(1);

    act(() => {
      vi.advanceTimersByTime(64000);
    });
    expect(screen.getByText('01:05')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(65);
  });

  it('pauses and resumes via isRunning without losing elapsed time', () => {
    vi.useFakeTimers();
    const elapsedRef = { current: 0 };

    const { rerender } = render(
      <V2ExamTimer isRunning resetKey={1} elapsedRef={elapsedRef} />
    );

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText('00:03')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(3);

    rerender(<V2ExamTimer isRunning={false} resetKey={1} elapsedRef={elapsedRef} />);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('00:03')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(3);

    rerender(<V2ExamTimer isRunning resetKey={1} elapsedRef={elapsedRef} />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText('00:05')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(5);
  });

  it('resets displayed time and elapsedRef to 0 when resetKey changes', () => {
    vi.useFakeTimers();
    const elapsedRef = { current: 0 };

    const { rerender } = render(
      <V2ExamTimer isRunning resetKey='case-1' elapsedRef={elapsedRef} />
    );

    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.getByText('00:07')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(7);

    rerender(<V2ExamTimer isRunning resetKey='case-2' elapsedRef={elapsedRef} />);

    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(0);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText('00:02')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(2);
  });

  it('keeps displayed time and elapsedRef synchronized when elapsedRef reference changes without changing resetKey', () => {
    vi.useFakeTimers();
    const firstElapsedRef = { current: 0 };
    const secondElapsedRef = { current: 99 };

    const { rerender } = render(
      <V2ExamTimer isRunning resetKey='case-1' elapsedRef={firstElapsedRef} />
    );

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('00:05')).toBeInTheDocument();
    expect(firstElapsedRef.current).toBe(5);

    rerender(<V2ExamTimer isRunning resetKey='case-1' elapsedRef={secondElapsedRef} />);

    expect(screen.getByText('00:05')).toBeInTheDocument();
    expect(secondElapsedRef.current).toBe(5);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText('00:07')).toBeInTheDocument();
    expect(secondElapsedRef.current).toBe(7);
  });

  it('applies error color and bold weight above warningThresholdSeconds (300s)', () => {
    vi.useFakeTimers();
    const elapsedRef = { current: 0 };

    const { container } = render(
      <V2ExamTimer
        isRunning
        resetKey={1}
        elapsedRef={elapsedRef}
        warningThresholdSeconds={300}
      />
    );

    const icon = container.querySelector('i.material-icons');
    const label = screen.getByText('00:00');
    expect(icon).toHaveStyle({ color: 'inherit' });
    expect(label).toHaveStyle({ color: 'inherit', fontWeight: 'normal' });

    act(() => {
      vi.advanceTimersByTime(300000);
    });
    expect(screen.getByText('05:00')).toBeInTheDocument();
    expect(icon).toHaveStyle({ color: 'inherit' });
    expect(label).toHaveStyle({ color: 'inherit', fontWeight: 'normal' });

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('05:01')).toBeInTheDocument();
    expect(elapsedRef.current).toBe(301);
    expect(icon).toHaveStyle({ color: 'var(--md-sys-color-error)' });
    expect(label).toHaveStyle({ color: 'var(--md-sys-color-error)', fontWeight: 'bold' });
  });

  it('omits aria-label and warning styling when optional props are not provided', () => {
    vi.useFakeTimers();
    const { container } = render(<V2ExamTimer isRunning resetKey={1} />);

    const wrapper = container.firstChild;
    expect(wrapper).not.toHaveAttribute('aria-label');

    act(() => {
      vi.advanceTimersByTime(305000);
    });
    expect(screen.getByText('05:05')).toBeInTheDocument();
    expect(container.querySelector('span')).not.toHaveAttribute('style');
  });
});
