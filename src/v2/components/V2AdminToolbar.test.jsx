import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import V2AdminToolbar, { V2PaginationControls, V2TableFooter } from './V2AdminToolbar';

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

  it('syncs local input text when searchValue is reset externally', () => {
    vi.useFakeTimers();
    const onSearchChange = vi.fn();
    const { rerender } = render(
      <V2AdminToolbar searchLabel='Buscar usuario' searchValue='cardio' onSearchChange={onSearchChange} />
    );

    const input = screen.getByLabelText('Buscar usuario');
    expect(input.value).toBe('cardio');

    rerender(
      <V2AdminToolbar searchLabel='Buscar usuario' searchValue='' onSearchChange={onSearchChange} />
    );

    expect(input.value).toBe('');
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(onSearchChange).not.toHaveBeenCalled();
  });

  it('clears pending un-debounced input text immediately on Limpiar filtros click or resetKey change', () => {
    vi.useFakeTimers();
    const onSearchChange = vi.fn();
    const onClearFilters = vi.fn();
    const { rerender } = render(
      <V2AdminToolbar
        searchLabel='Buscar usuario'
        searchValue=''
        onSearchChange={onSearchChange}
        onClearFilters={onClearFilters}
        resetKey={0}
      />
    );

    const input = screen.getByLabelText('Buscar usuario');
    fireEvent.change(input, { target: { value: 'sin-debounce' } });
    expect(input.value).toBe('sin-debounce');

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('');

    fireEvent.change(input, { target: { value: 'otro' } });
    expect(input.value).toBe('otro');
    rerender(
      <V2AdminToolbar
        searchLabel='Buscar usuario'
        searchValue=''
        onSearchChange={onSearchChange}
        onClearFilters={onClearFilters}
        resetKey={1}
      />
    );
    expect(input.value).toBe('');

    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(onSearchChange).not.toHaveBeenCalled();
  });

  it('renders Mostrando X–Y de N footer without pagination when omitted or single page', () => {
    const { rerender } = render(<V2TableFooter start={1} end={10} total={23} itemLabel='casos' />);
    expect(screen.getByText('Mostrando 1–10 de 23 casos')).toBeTruthy();
    expect(screen.queryByLabelText('Página anterior')).toBeNull();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();

    rerender(<V2TableFooter start={0} end={0} total={0} itemLabel='casos' page={1} totalPages={1} onPageChange={vi.fn()} />);
    expect(screen.getByText('Mostrando 0–0 de 0 casos')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
  });

  it('renders pagination controls in V2TableFooter when totalPages > 1 and respects bounds', () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <V2TableFooter
        start={1}
        end={10}
        total={84}
        itemLabel='flashcards'
        page={1}
        totalPages={9}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText('Mostrando 1–10 de 84 flashcards')).toBeTruthy();
    expect(screen.getByText('Página 1 de 9')).toBeTruthy();
    expect(screen.getByLabelText('Página anterior').disabled).toBe(true);
    expect(screen.getByLabelText('Página siguiente').disabled).toBe(false);

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(onPageChange).toHaveBeenCalledWith(2);

    rerender(
      <V2TableFooter
        start={81}
        end={84}
        total={84}
        itemLabel='flashcards'
        page={9}
        totalPages={9}
        onPageChange={onPageChange}
      />
    );
    expect(screen.getByText('Página 9 de 9')).toBeTruthy();
    expect(screen.getByLabelText('Página anterior').disabled).toBe(false);
    expect(screen.getByLabelText('Página siguiente').disabled).toBe(true);

    fireEvent.click(screen.getByLabelText('Página anterior'));
    expect(onPageChange).toHaveBeenCalledWith(8);
  });

  it('renders V2PaginationControls in combined layout with default button size and handles navigation', () => {
    const onPageChange = vi.fn();
    render(
      <V2PaginationControls
        currentPage={2}
        totalPages={3}
        totalItems={25}
        itemLabel='casos'
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText('Página 2 de 3 · 25 casos')).toBeTruthy();
    const prevBtn = screen.getByRole('button', { name: 'Página anterior' });
    const nextBtn = screen.getByRole('button', { name: 'Página siguiente' });
    expect(prevBtn.className).toBe('v2-btn-tonal');
    expect(nextBtn.className).toBe('v2-btn-tonal');
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(false);

    fireEvent.click(prevBtn);
    expect(onPageChange).toHaveBeenCalledWith(1);
    fireEvent.click(nextBtn);
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('renders V2PaginationControls in split layout with sm buttons and hides controls when showControls is false', () => {
    const { rerender } = render(
      <V2PaginationControls
        currentPage={1}
        totalPages={1}
        totalItems={2}
        itemLabel='usuarios'
        buttonSize='sm'
        summaryLayout='split'
        showControls={true}
      />
    );

    expect(screen.getByText('2 usuarios')).toBeTruthy();
    expect(screen.getByText('Página 1 de 1')).toBeTruthy();
    const prevBtn = screen.getByRole('button', { name: 'Página anterior' });
    const nextBtn = screen.getByRole('button', { name: 'Página siguiente' });
    expect(prevBtn.className).toBe('v2-btn-tonal v2-btn-sm');
    expect(nextBtn.className).toBe('v2-btn-tonal v2-btn-sm');
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(true);

    rerender(
      <V2PaginationControls
        currentPage={1}
        totalPages={1}
        totalItems={2}
        itemLabel='usuarios'
        buttonSize='sm'
        summaryLayout='split'
        showControls={false}
      />
    );

    expect(screen.getByText('2 usuarios')).toBeTruthy();
    expect(screen.queryByText('Página 1 de 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Página anterior' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Página siguiente' })).toBeNull();
  });

  it('supports custom container className and ARIA labels in V2PaginationControls', () => {
    const { container } = render(
      <V2PaginationControls
        className='v2-exam-editor-pagination'
        currentPage={1}
        totalPages={4}
        totalItems={40}
        itemLabel='preguntas'
        buttonSize='sm'
        prevAriaLabel='Página anterior de preguntas'
        nextAriaLabel='Página siguiente de preguntas'
      />
    );

    expect(container.querySelector('.v2-exam-editor-pagination')).toBeTruthy();
    expect(screen.getByText('Página 1 de 4 · 40 preguntas')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Página anterior de preguntas' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Página siguiente de preguntas' }).disabled).toBe(false);
  });
});
