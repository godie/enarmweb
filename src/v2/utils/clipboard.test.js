import { describe, it, expect, vi, beforeEach } from 'vitest';
import { copyTextWithFeedback } from './clipboard';
import { showSnackbar } from '../../services/feedbackBus';

vi.mock('../../services/feedbackBus', () => ({
  showSnackbar: vi.fn(),
}));

describe('copyTextWithFeedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('awaits navigator.clipboard.writeText and shows success snackbar', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const result = await copyTextWithFeedback('DESC20', {
      successMessage: 'Código copiado al portapapeles',
    });

    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledWith('DESC20');
    expect(showSnackbar).toHaveBeenCalledWith('Código copiado al portapapeles', { variant: 'success' });
  });

  it('shows error snackbar and never success when clipboard write rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const result = await copyTextWithFeedback('DESC20', {
      successMessage: 'Código copiado al portapapeles',
    });

    expect(result).toBe(false);
    expect(showSnackbar).toHaveBeenCalledTimes(1);
    expect(showSnackbar).toHaveBeenCalledWith('Error al copiar al portapapeles', { variant: 'error' });
  });

  it('shows error snackbar when navigator.clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    const result = await copyTextWithFeedback('DESC20');

    expect(result).toBe(false);
    expect(showSnackbar).toHaveBeenCalledTimes(1);
    expect(showSnackbar).toHaveBeenCalledWith('Error al copiar al portapapeles', { variant: 'error' });
  });
});
