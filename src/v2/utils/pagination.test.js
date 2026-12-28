import { describe, it, expect } from 'vitest';
import {
    DEFAULT_PAGE_SIZE_OPTIONS,
    canNavigateToPage,
    getPageRange,
    getPageSizeOptions,
    getTotalPages,
    paginateLocalList,
    parsePaginationEnvelope,
} from './pagination';

describe('pagination utils', () => {
    describe('getTotalPages', () => {
        it('computes ceiling of total / perPage with minimum 1', () => {
            expect(getTotalPages(0, 10)).toBe(1);
            expect(getTotalPages(1, 10)).toBe(1);
            expect(getTotalPages(10, 10)).toBe(1);
            expect(getTotalPages(11, 10)).toBe(2);
            expect(getTotalPages(45, 20)).toBe(3);
        });

        it('returns 1 when perPage is 0 or negative', () => {
            expect(getTotalPages(50, 0)).toBe(1);
            expect(getTotalPages(50, -5)).toBe(1);
        });
    });

    describe('parsePaginationEnvelope', () => {
        it('parses standard API pagination fields', () => {
            expect(
                parsePaginationEnvelope({ current_page: 2, per_page: 15, total_entries: 45 })
            ).toEqual({
                current: 2,
                perPage: 15,
                total: 45,
                totalPages: 3,
            });
        });

        it('supports explicit 0 total fallback for V2AdminCasos', () => {
            expect(
                parsePaginationEnvelope(
                    { current_page: 1, per_page: 10 },
                    { fallbackPage: 1, fallbackPerPage: 5, fallbackTotal: 0 }
                )
            ).toEqual({
                current: 1,
                perPage: 10,
                total: 0,
                totalPages: 1,
            });
        });

        it('supports explicit list.length total fallback when total_entries is missing or 0', () => {
            expect(
                parsePaginationEnvelope(
                    { current_page: 1, per_page: 10, total_entries: 0 },
                    { fallbackPage: 1, fallbackPerPage: 10, fallbackTotal: 7 }
                )
            ).toEqual({
                current: 1,
                perPage: 10,
                total: 7,
                totalPages: 1,
            });
        });

        it('falls back safely when envelope is null, empty, or has invalid per_page', () => {
            expect(
                parsePaginationEnvelope(null, { fallbackPage: 3, fallbackPerPage: 20, fallbackTotal: 60 })
            ).toEqual({
                current: 3,
                perPage: 20,
                total: 60,
                totalPages: 3,
            });

            expect(
                parsePaginationEnvelope(
                    { per_page: 0, current_page: 0 },
                    { fallbackPage: 2, fallbackPerPage: 10, fallbackTotal: 25 }
                )
            ).toEqual({
                current: 2,
                perPage: 10,
                total: 25,
                totalPages: 3,
            });
        });
    });

    describe('getPageRange', () => {
        it('returns 0–0 when total is 0 or negative', () => {
            expect(getPageRange({ current: 1, perPage: 10, total: 0 })).toEqual({ start: 0, end: 0 });
            expect(getPageRange({ current: 2, perPage: 10, total: -1 })).toEqual({ start: 0, end: 0 });
        });

        it('computes start and clamped end for first, middle, and last pages', () => {
            expect(getPageRange({ current: 1, perPage: 10, total: 25 })).toEqual({ start: 1, end: 10 });
            expect(getPageRange({ current: 2, perPage: 10, total: 25 })).toEqual({ start: 11, end: 20 });
            expect(getPageRange({ current: 3, perPage: 10, total: 25 })).toEqual({ start: 21, end: 25 });
        });
    });

    describe('getPageSizeOptions', () => {
        it('returns default sorted options when currentPageSize is already present', () => {
            expect(getPageSizeOptions(10)).toEqual(DEFAULT_PAGE_SIZE_OPTIONS);
            expect(getPageSizeOptions(20)).toEqual([10, 20, 50]);
        });

        it('inserts custom positive page sizes in sorted ascending order without duplicates', () => {
            expect(getPageSizeOptions(2)).toEqual([2, 10, 20, 50]);
            expect(getPageSizeOptions(25)).toEqual([10, 20, 25, 50]);
            expect(getPageSizeOptions(100)).toEqual([10, 20, 50, 100]);
        });

        it('ignores non-positive currentPageSize values', () => {
            expect(getPageSizeOptions(0)).toEqual([10, 20, 50]);
            expect(getPageSizeOptions(-10)).toEqual([10, 20, 50]);
            expect(getPageSizeOptions(undefined)).toEqual([10, 20, 50]);
        });
    });

    describe('paginateLocalList', () => {
        const items = [1, 2, 3, 4, 5];

        it('slices items and returns accurate pagination metadata', () => {
            expect(paginateLocalList(items, 1, 2)).toEqual({
                items: [1, 2],
                pagination: { current: 1, perPage: 2, total: 5, totalPages: 3 },
            });
            expect(paginateLocalList(items, 3, 2)).toEqual({
                items: [5],
                pagination: { current: 3, perPage: 2, total: 5, totalPages: 3 },
            });
        });

        it('clamps out-of-range pages to [1, totalPages]', () => {
            expect(paginateLocalList(items, 99, 2)).toEqual({
                items: [5],
                pagination: { current: 3, perPage: 2, total: 5, totalPages: 3 },
            });
            expect(paginateLocalList(items, -3, 2)).toEqual({
                items: [1, 2],
                pagination: { current: 1, perPage: 2, total: 5, totalPages: 3 },
            });
        });

        it('handles empty or non-array lists cleanly', () => {
            expect(paginateLocalList([], 2, 10)).toEqual({
                items: [],
                pagination: { current: 1, perPage: 10, total: 0, totalPages: 1 },
            });
            expect(paginateLocalList(null, 1, 10)).toEqual({
                items: [],
                pagination: { current: 1, perPage: 10, total: 0, totalPages: 1 },
            });
        });
    });

    describe('canNavigateToPage', () => {
        it('validates target bounds and optional currentPage equality', () => {
            expect(canNavigateToPage(1, 3)).toBe(true);
            expect(canNavigateToPage(3, 3)).toBe(true);
            expect(canNavigateToPage(0, 3)).toBe(false);
            expect(canNavigateToPage(4, 3)).toBe(false);
            expect(canNavigateToPage(2, 3, 2)).toBe(false);
            expect(canNavigateToPage(2, 3, 1)).toBe(true);
            expect(canNavigateToPage(1.5, 3)).toBe(false);
            expect(canNavigateToPage(NaN, 3)).toBe(false);
        });
    });
});
