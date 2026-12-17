import { describe, it, expect } from 'vitest';
import { normalizePreferences } from './preferences';

describe('normalizePreferences', () => {
  it('returns an empty object for null or invalid values', () => {
    expect(normalizePreferences(null)).toEqual({});
    expect(normalizePreferences(undefined)).toEqual({});
    expect(normalizePreferences([])).toEqual({});
    expect(normalizePreferences('not json')).toEqual({});
  });

  it('parses JSON string preferences returned by the backend', () => {
    expect(normalizePreferences('{"specialties":[1],"exam_year":2026}')).toEqual({
      specialties: [1],
      exam_year: 2026,
    });
  });

  it('returns object preferences as is', () => {
    const prefs = { specialties: [2], priority_category_id: 2 };
    expect(normalizePreferences(prefs)).toBe(prefs);
  });
});
