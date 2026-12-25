import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import V2AdminToolbar, { V2TableFooter } from './V2AdminToolbar';

describe('V2AdminToolbar', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces search changes', async () => {
    const onSearchChange = vi.fn();
    render(<V2AdminToolbar searchLabel='Buscar usuario' onSearchChange={onSearchChange} />);
    const input = screen.getByLabelText('Buscar usuario');
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'an' } });
    fireEvent.change(input, { target: { value: 'ana' } });
    expect(onSearchChange).not.toHaveBeenCalled();
    await waitFor(() => expect(onSearchChange).toHaveBeenCalledWith('ana'), { timeout: 1200 });
    expect(onSearchChange).toHaveBeenCalledTimes(1);
  });

  it('invokes the latest onSearchChange callback when rerendered during debounce window', () => {
    vi.useFakeTimers();
    const initialCallback = vi.fn();
    const updatedCallback = vi.fn();
    const { rerender } = render(
      <V2AdminToolbar searchLabel='Buscar usuario' searchValue='' onSearchChange={initialCallback} />
    );

    const input = screen.getByLabelText('Buscar usuario');
    fireEvent.change(input, { target: { value: 'cardiologia' } });

    act(() => {
      vi.advanceTimersByTime(150);
    });

    rerender(
      <V2AdminToolbar searchLabel='Buscar usuario' searchValue='' onSearchChange={updatedCallback} />
    );

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(initialCallback).not.toHaveBeenCalled();
    expect(updatedCallback).toHaveBeenCalledTimes(1);
    expect(updatedCallback).toHaveBeenCalledWith('cardiologia');
  });

  it('skips duplicate callback when searchValue updates to match pending text during debounce window', () => {
    vi.useFakeTimers();
    const onSearchChange = vi.fn();
    const { rerender } = render(
      <V2AdminToolbar searchLabel='Buscar usuario' searchValue='' onSearchChange={onSearchChange} />
    );

    const input = screen.getByLabelText('Buscar usuario');
    fireEvent.change(input, { target: { value: 'pediatria' } });

    act(() => {
      vi.advanceTimersByTime(150);
    });

    rerender(
      <V2AdminToolbar searchLabel='Buscar usuario' searchValue='pediatria' onSearchChange={onSearchChange} />
    );

    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(onSearchChange).not.toHaveBeenCalled();
  });

  it('renders filters and page size callbacks', () => {
    const onFilter = vi.fn();
    const onPageSize = vi.fn();
    render(
      <V2AdminToolbar
        searchLabel='Buscar caso'
        filters={[{
          id: 'status-filter',
          label: 'Estado',
          value: 'all',
          onChange: onFilter,
          options: [{ value: 'all', label: 'Todos' }, { value: 'pending', label: 'Pendiente' }],
        }]}
        pageSize={10}
        onPageSizeChange={onPageSize}
      />
    );
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'pending' } });
    expect(onFilter).toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: '20' } });
    expect(onPageSize).toHaveBeenCalledWith(20);
  });

  it('renders Mostrando X–Y de N footer', () => {
    render(<V2TableFooter start={1} end={10} total={23} itemLabel='casos' />);
    expect(screen.getByText('Mostrando 1–10 de 23 casos')).toBeTruthy();
  });
});
