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
    idPrefix = 'v2-admin-toolbar',
}) => {
    const [text, setText] = useState(searchValue);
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
        </div>
    );
};

export const V2TableFooter = ({ start = 0, end = 0, total = 0, itemLabel = 'elementos' }) => (
    <div className='v2-admin-table-footer v2-label-medium v2-opacity-70'>
        Mostrando {start}–{end} de {total} {itemLabel}
    </div>
);

export default V2AdminToolbar;
