import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import '../styles/v2-theme.css';

const DEBOUNCE_MS = 300;

/**
 * Barra de búsqueda/filtros reutilizable del admin V2.
 * - Búsqueda con debounce (300 ms).
 * - Filtros select opcionales: [{ id, label, value, onChange, options: [{ value, label }] }].
 * - Selector opcional de elementos por página.
 */
const V2AdminToolbar = ({
    searchValue = '',
    onSearchChange,
    searchLabel = 'Buscar',
    searchPlaceholder = 'Buscar...',
    filters = [],
    pageSize,
    onPageSizeChange,
    pageSizeOptions = [10, 20, 50],
    onClearFilters,
    clearFiltersLabel = 'Limpiar filtros',
    showClearFilters = Boolean(onClearFilters),
    resetKey = 0,
    idPrefix = 'v2-admin-toolbar',
}) => {
    const [text, setText] = useState(searchValue);
    const [prevSearchValue, setPrevSearchValue] = useState(searchValue);
    const [prevResetKey, setPrevResetKey] = useState(resetKey);
    if (searchValue !== prevSearchValue || resetKey !== prevResetKey) {
        setPrevSearchValue(searchValue);
        setPrevResetKey(resetKey);
        setText(searchValue);
    }
    const searchRef = useRef(searchValue);
    const callbackRef = useRef(onSearchChange);
    useLayoutEffect(() => {
        searchRef.current = searchValue;
        callbackRef.current = onSearchChange;
    }, [searchValue, onSearchChange]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (text !== searchRef.current) {
                callbackRef.current?.(text);
            }
        }, DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [text]);

    const handleClearClick = () => {
        setText('');
        onClearFilters?.();
    };

    return (
        <div className='v2-admin-toolbar'>
            <div className='v2-form-group v2-admin-toolbar-search'>
                <label htmlFor={`${idPrefix}-search`}>{searchLabel}</label>
                <input
                    id={`${idPrefix}-search`}
                    className='v2-input'
                    type='search'
                    placeholder={searchPlaceholder}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                />
            </div>
            {filters.map((filter) => (
                <div key={filter.id} className='v2-form-group v2-admin-toolbar-filter'>
                    <label htmlFor={filter.id}>{filter.label}</label>
                    <select
                        id={filter.id}
                        className='v2-input v2-select'
                        value={filter.value}
                        onChange={filter.onChange}
                    >
                        {filter.options.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                    </select>
                </div>
            ))}
            {onPageSizeChange && (
                <div className='v2-form-group v2-admin-toolbar-pagesize'>
                    <label htmlFor={`${idPrefix}-page-size`}>Mostrar</label>
                    <select
                        id={`${idPrefix}-page-size`}
                        className='v2-input v2-select'
                        value={pageSize}
                        onChange={(event) => onPageSizeChange(Number(event.target.value))}
                    >
                        {pageSizeOptions.map((size) => (
                            <option key={size} value={size}>{size}</option>
                        ))}
                    </select>
                </div>
            )}
            {onClearFilters && showClearFilters && (
                <div className='v2-admin-toolbar-clear'>
                    <button
                        type='button'
                        className='v2-btn-tonal v2-btn-sm'
                        onClick={handleClearClick}
                    >
                        {clearFiltersLabel}
                    </button>
                </div>
            )}
        </div>
    );
};

export const V2TableFooter = ({
    start = 0,
    end = 0,
    total = 0,
    itemLabel = 'elementos',
    page = 1,
    totalPages = 1,
    onPageChange,
}) => {
    const showPagination = typeof onPageChange === 'function' && totalPages > 1;
    return (
        <div className='v2-admin-table-footer'>
            <span className='v2-label-medium v2-opacity-70'>
                Mostrando {start}–{end} de {total} {itemLabel}
            </span>
            {showPagination && (
                <div className='v2-flex v2-flex-align-center v2-gap-8'>
                    <span className='v2-label-medium v2-opacity-70'>
                        Página {page} de {totalPages}
                    </span>
                    <button
                        type='button'
                        className='v2-btn-tonal v2-btn-sm'
                        onClick={() => { if (page > 1) onPageChange(page - 1); }}
                        disabled={page <= 1}
                        aria-label='Página anterior'
                    >
                        Anterior
                    </button>
                    <button
                        type='button'
                        className='v2-btn-tonal v2-btn-sm'
                        onClick={() => { if (page < totalPages) onPageChange(page + 1); }}
                        disabled={page >= totalPages}
                        aria-label='Página siguiente'
                    >
                        Siguiente
                    </button>
                </div>
            )}
        </div>
    );
};

const DEFAULT_PAGINATION_CLASS = 'v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-8 v2-mt-16';

export const V2PaginationControls = ({
    currentPage = 1, totalPages = 1, totalItems = 0, itemLabel = 'elementos', onPageChange,
    className = DEFAULT_PAGINATION_CLASS, buttonSize = 'default', summaryLayout = 'combined',
    showControls = true, prevAriaLabel = 'Página anterior', nextAriaLabel = 'Página siguiente',
}) => {
    const btnClass = buttonSize === 'sm' ? 'v2-btn-tonal v2-btn-sm' : 'v2-btn-tonal';
    const pageSummary = `Página ${currentPage} de ${totalPages}`;
    const totalSummary = `${totalItems} ${itemLabel}`;

    return (
        <div className={className}>
            <span className='v2-label-medium v2-opacity-70'>
                {summaryLayout === 'split' ? totalSummary : `${pageSummary} · ${totalSummary}`}
            </span>
            {showControls && (
                <div className='v2-flex v2-flex-align-center v2-gap-8'>
                    {summaryLayout === 'split' && <span className='v2-label-small v2-opacity-70'>{pageSummary}</span>}
                    <button type='button' className={btnClass} onClick={() => onPageChange?.(currentPage - 1)} disabled={currentPage <= 1} aria-label={prevAriaLabel}>
                        Anterior
                    </button>
                    <button type='button' className={btnClass} onClick={() => onPageChange?.(currentPage + 1)} disabled={currentPage >= totalPages} aria-label={nextAriaLabel}>
                        Siguiente
                    </button>
                </div>
            )}
        </div>
    );
};

export default V2AdminToolbar;
