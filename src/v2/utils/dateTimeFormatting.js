export const DATE_FORMAT_PRESETS = {
    default: undefined,
    shortPadded: { day: '2-digit', month: 'short', year: 'numeric' },
    shortNumeric: { day: 'numeric', month: 'short', year: 'numeric' },
    longNumeric: { day: 'numeric', month: 'long', year: 'numeric' },
};

export const formatDateEsMx = (value, { preset = 'default', options, fallback = '—' } = {}) => {
    if (!value) return fallback;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return fallback;
    const resolvedOptions = options ?? DATE_FORMAT_PRESETS[preset];
    return resolvedOptions
        ? date.toLocaleDateString('es-MX', resolvedOptions)
        : date.toLocaleDateString('es-MX');
};

export const formatElapsedTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};
