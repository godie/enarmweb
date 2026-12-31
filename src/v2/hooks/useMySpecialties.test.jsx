import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import useMySpecialties, {
  applyMySpecialties,
  filterSpecialtyOptions,
  getOrderedPreferredIds,
} from './useMySpecialties';
import Auth from '../../modules/Auth';
import ExamService from '../../services/ExamService';

vi.mock('../../modules/Auth');
vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn() },
}));

const categories = [
  { id: 1, name: 'Medicina De Urgencias' },
  { id: 2, name: 'Pediatría' },
  { id: 3, name: 'Cardiología' },
  { id: 4, name: 'Dermatología' },
];

describe('useMySpecialties helper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({ data: categories });
    Auth.getUserInfo.mockReturnValue({ id: 1, preferences: {} });
  });

  it('filters to configured specialties and puts priority_category_id first', () => {
    const result = applyMySpecialties(categories, {
      specialties: [3, 1, 2],
      priority_category_id: 2,
    });
    expect(result.hasPreferences).toBe(true);
    expect(result.usingFallback).toBe(false);
    expect(result.mySpecialties.map((c) => c.id)).toEqual([2, 3, 1]);
  });

  it('falls back to all specialties when there are no preferences or no valid ids', () => {
    const noPrefs = applyMySpecialties(categories, {});
    expect(noPrefs.usingFallback).toBe(true);
    expect(noPrefs.visibleSpecialties).toEqual(categories);

    const missing = applyMySpecialties(categories, { specialties: [999, 'nope'], priority_category_id: 999 });
    expect(missing.usingFallback).toBe(true);
    expect(missing.mySpecialties).toEqual([]);
    expect(missing.visibleSpecialties).toEqual(categories);
  });

  it('drops missing ids but keeps valid configured specialties in order', () => {
    const result = applyMySpecialties(categories, {
      specialties: [999, 3, 4],
      priority_category_id: 3,
    });
    expect(result.mySpecialties.map((c) => c.id)).toEqual([3, 4]);
  });

  it('orders preferred ids independently for lightweight filters', () => {
    expect(getOrderedPreferredIds({ specialties: ['3', '1', '2'], priority_category_id: 2 }).ids)
      .toEqual(['2', '3', '1']);
    expect(getOrderedPreferredIds({ specialties: [] }).ids).toEqual([]);
  });

  it('uses legacy priority_category_id as a single selection only when the list is absent', () => {
    expect(getOrderedPreferredIds({ priority_category_id: 2 }).ids).toEqual(['2']);
    const legacy = applyMySpecialties(categories, { priority_category_id: 2 });
    expect(legacy.mySpecialties.map((c) => c.id)).toEqual([2]);
    const cleared = applyMySpecialties(categories, { specialties: [], priority_category_id: 2 });
    expect(cleared.usingFallback).toBe(true);
    expect(getOrderedPreferredIds({ specialties: [], priority_category_id: 2 }).ids).toEqual([]);
  });

  it('treats stale-only configured ids as fallback and exposes no preferred ids', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 1, preferences: { specialties: [999] } });
    const { result } = renderHook(() => useMySpecialties());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.usingFallback).toBe(true);
    expect(result.current.visibleSpecialties).toEqual(categories);
    expect(result.current.preferredIds).toEqual([]);
  });

  it('filters specialty options by search text', () => {
    expect(filterSpecialtyOptions(categories, 'cardio').map((c) => c.id)).toEqual([3]);
    expect(filterSpecialtyOptions(categories, '  ')).toEqual(categories);
  });

  it('returns only my specialties by default and reveals all with toggle', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 1,
      preferences: { specialties: [3, 1], priority_category_id: 1 },
    });

    const { result } = renderHook(() => useMySpecialties());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.visibleSpecialties.map((c) => c.id)).toEqual([1, 3]);
    expect(result.current.showAll).toBe(false);

    act(() => result.current.toggleShowAll());
    expect(result.current.visibleSpecialties.map((c) => c.id)).toEqual([1, 2, 3, 4]);
    expect(result.current.showAll).toBe(true);
  });

  it('shows all specialties and fallback hint when user has no preferences', async () => {
    const { result } = renderHook(() => useMySpecialties());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.usingFallback).toBe(true);
    expect(result.current.visibleSpecialties).toEqual(categories);
    expect(result.current.showAllToggleVisible).toBe(false);
  });

  it('uses cached loadCategories on mount and passes forceRefresh: true on explicit retry', async () => {
    const { result } = renderHook(() => useMySpecialties());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(ExamService.loadCategories).toHaveBeenCalledTimes(1);
    expect(ExamService.loadCategories).toHaveBeenNthCalledWith(1);

    await act(async () => {
      await result.current.retry();
    });

    expect(ExamService.loadCategories).toHaveBeenCalledTimes(2);
    expect(ExamService.loadCategories).toHaveBeenNthCalledWith(2, { forceRefresh: true });
  });
});
