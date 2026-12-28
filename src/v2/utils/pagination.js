export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50];

export const getTotalPages = (total, perPage) => (
    perPage > 0 ? Math.max(1, Math.ceil(total / perPage)) : 1
);

export const parsePaginationEnvelope = (data, { fallbackPage = 1, fallbackPerPage = 10, fallbackTotal = 0 } = {}) => {
    const safeData = data && typeof data === 'object' ? data : {};
    const parsedPerPage = Number(safeData.per_page);
    const perPage = parsedPerPage > 0 ? parsedPerPage : fallbackPerPage;
    const total = Number(safeData.total_entries) || fallbackTotal;
    const current = Number(safeData.current_page) || fallbackPage;
    return { current, perPage, total, totalPages: getTotalPages(total, perPage) };
};

export const getPageRange = ({ current = 1, perPage = 0, total = 0 } = {}) => {
    if (total <= 0) return { start: 0, end: 0 };
    const safeCurrent = Math.max(1, Number(current) || 1);
    const safePerPage = Number(perPage) || 0;
    return { start: (safeCurrent - 1) * safePerPage + 1, end: Math.min(safeCurrent * safePerPage, total) };
};

export const getPageSizeOptions = (currentPageSize, baseOptions = DEFAULT_PAGE_SIZE_OPTIONS) => {
    const options = new Set(baseOptions.filter((size) => Number(size) > 0).map(Number));
    const parsedCurrent = Number(currentPageSize);
    if (parsedCurrent > 0) options.add(parsedCurrent);
    return Array.from(options).sort((a, b) => a - b);
};

export const paginateLocalList = (items, page = 1, perPage = 10) => {
    const list = Array.isArray(items) ? items : [];
    const safePerPage = Number(perPage) > 0 ? Number(perPage) : 1;
    const total = list.length;
    const totalPages = getTotalPages(total, safePerPage);
    const current = Math.min(Math.max(1, Number(page) || 1), totalPages);
    const startIndex = (current - 1) * safePerPage;
    return { items: list.slice(startIndex, startIndex + safePerPage), pagination: { current, perPage: safePerPage, total, totalPages } };
};

export const canNavigateToPage = (target, totalPages, currentPage = null) => (
    Number.isInteger(target) && target >= 1 && target <= totalPages && (currentPage === null || target !== currentPage)
);
