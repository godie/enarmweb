import { describe, it, expect } from 'vitest';
import { DEFAULT_DISPLAY_NAME, getDisplayName, getPublicDisplayName } from './displayName';

describe('displayName utilities', () => {
  it('returns trimmed display name from string or user object', () => {
    expect(getDisplayName('  Juan Pérez  ')).toBe('Juan Pérez');
    expect(getDisplayName({ name: 'Dra. Ana López' })).toBe('Dra. Ana López');
  });

  it('falls back to neutral Estudiante when name is missing or blank', () => {
    expect(DEFAULT_DISPLAY_NAME).toBe('Estudiante');
    expect(getDisplayName(null)).toBe('Estudiante');
    expect(getDisplayName(undefined)).toBe('Estudiante');
    expect(getDisplayName('')).toBe('Estudiante');
    expect(getDisplayName('   ')).toBe('Estudiante');
    expect(getDisplayName({ name: '   ' })).toBe('Estudiante');
    expect(getDisplayName({}, 'Invitado')).toBe('Invitado');
  });

  it('resolves public display name preferring non-empty nickname then name then fallback', () => {
    expect(getPublicDisplayName({ nickname: 'ana_lopez', name: 'Ana López' })).toBe('ana_lopez');
    expect(getPublicDisplayName({ nickname: '   ', name: 'Ana López' })).toBe('Ana López');
    expect(getPublicDisplayName({ nickname: null, name: '' })).toBe('Estudiante');
    expect(getPublicDisplayName(null)).toBe('Estudiante');
  });
});
