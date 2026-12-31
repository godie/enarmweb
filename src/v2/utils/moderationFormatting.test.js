import { describe, it, expect } from 'vitest';
import { formatAuthorLabel } from './moderationFormatting';

describe('moderationFormatting', () => {
    describe('formatAuthorLabel', () => {
        it('returns fallback label when author is falsy', () => {
            expect(formatAuthorLabel(null)).toBe('Autor desconocido');
            expect(formatAuthorLabel(undefined)).toBe('Autor desconocido');
        });

        it('prefers author name over username and id', () => {
            expect(formatAuthorLabel({ id: 7, name: 'Dra. García', username: 'dgarcia' })).toBe('Dra. García');
        });

        it('falls back to username when name is missing or empty', () => {
            expect(formatAuthorLabel({ id: 7, name: '', username: 'dgarcia' })).toBe('dgarcia');
            expect(formatAuthorLabel({ id: 7, username: 'dgarcia' })).toBe('dgarcia');
        });

        it('falls back to Usuario #<id> when both name and username are missing or empty', () => {
            expect(formatAuthorLabel({ id: 42 })).toBe('Usuario #42');
            expect(formatAuthorLabel({ id: 42, name: '', username: '' })).toBe('Usuario #42');
        });
    });
});
