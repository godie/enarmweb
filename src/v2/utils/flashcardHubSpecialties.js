export const HUB_SPECIALTIES_STORAGE_PREFIX = 'enarm_flashcard_hub_specialties_v1';

export const getHubSpecialtiesStorageKey = (userId) => (
  `${HUB_SPECIALTIES_STORAGE_PREFIX}:${userId ?? 'anonymous'}`
);

export const readStoredHubSpecialtyIds = (userId) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getHubSpecialtiesStorageKey(userId));
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return [...new Set(parsed.map((id) => String(id)).filter(Boolean))];
  } catch {
    return null;
  }
};

export const saveStoredHubSpecialtyIds = (userId, ids) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(getHubSpecialtiesStorageKey(userId), JSON.stringify(ids));
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

export const clearStoredHubSpecialtyIds = (userId) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(getHubSpecialtiesStorageKey(userId));
  } catch {
    // Ignore storage errors in private mode
  }
};
