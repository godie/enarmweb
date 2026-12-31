import { describe, it, expect } from 'vitest';
import {
    DATE_FORMAT_PRESETS,
    formatDateEsMx,
    formatElapsedTime,
} from './dateTimeFormatting';

describe('dateTimeFormatting', () => {
    describe('formatDateEsMx', () => {
        const sampleDate = '2026-03-05T18:00:00Z';
        const parsedSample = new Date(sampleDate);

        it('formats dates using default es-MX formatting when no preset or options are provided', () => {
            expect(formatDateEsMx(sampleDate)).toBe(parsedSample.toLocaleDateString('es-MX'));
        });

        it('supports all named es-MX date format presets', () => {
            expect(formatDateEsMx(sampleDate, { preset: 'shortPadded' })).toBe(
                parsedSample.toLocaleDateString('es-MX', DATE_FORMAT_PRESETS.shortPadded)
            );
            expect(formatDateEsMx(sampleDate, { preset: 'shortNumeric' })).toBe(
                parsedSample.toLocaleDateString('es-MX', DATE_FORMAT_PRESETS.shortNumeric)
            );
            expect(formatDateEsMx(sampleDate, { preset: 'longNumeric' })).toBe(
                parsedSample.toLocaleDateString('es-MX', DATE_FORMAT_PRESETS.longNumeric)
            );
            expect(formatDateEsMx(sampleDate, { preset: 'default' })).toBe(
                parsedSample.toLocaleDateString('es-MX')
            );
        });

        it('supports explicit Intl options override', () => {
            const customOptions = { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' };
            expect(formatDateEsMx(sampleDate, { options: customOptions })).toBe(
                parsedSample.toLocaleDateString('es-MX', customOptions)
            );
        });

        it('returns default em-dash fallback for falsy values and invalid dates', () => {
            expect(formatDateEsMx(null)).toBe('—');
            expect(formatDateEsMx(undefined)).toBe('—');
            expect(formatDateEsMx('')).toBe('—');
            expect(formatDateEsMx(0)).toBe('—');
            expect(formatDateEsMx('not-a-valid-date')).toBe('—');
        });

        it('supports null and custom fallback overrides for falsy and invalid dates', () => {
            expect(formatDateEsMx(null, { preset: 'longNumeric', fallback: null })).toBeNull();
            expect(formatDateEsMx(undefined, { preset: 'shortPadded', fallback: null })).toBeNull();
            expect(formatDateEsMx('', { preset: 'shortPadded', fallback: null })).toBeNull();
            expect(formatDateEsMx('invalid-date', { preset: 'longNumeric', fallback: null })).toBeNull();
            expect(formatDateEsMx('invalid-date', { fallback: 'Sin fecha' })).toBe('Sin fecha');
        });
    });

    describe('formatElapsedTime', () => {
        it('formats zero and single-digit values with leading zeros', () => {
            expect(formatElapsedTime(0)).toBe('00:00');
            expect(formatElapsedTime(5)).toBe('00:05');
            expect(formatElapsedTime(59)).toBe('00:59');
        });

        it('formats minutes and seconds without hours rollover', () => {
            expect(formatElapsedTime(60)).toBe('01:00');
            expect(formatElapsedTime(125)).toBe('02:05');
            expect(formatElapsedTime(600)).toBe('10:00');
            expect(formatElapsedTime(3661)).toBe('61:01');
            expect(formatElapsedTime(6000)).toBe('100:00');
        });

        it('clamps negative, fractional, and non-numeric inputs safely', () => {
            expect(formatElapsedTime(-10)).toBe('00:00');
            expect(formatElapsedTime(65.9)).toBe('01:05');
            expect(formatElapsedTime(null)).toBe('00:00');
            expect(formatElapsedTime(undefined)).toBe('00:00');
            expect(formatElapsedTime(Number.NaN)).toBe('00:00');
        });
    });
});
