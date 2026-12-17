// El backend puede devolver preferences como objeto o (por el bug de strong params) como string JSON.
export function normalizePreferences(preferences) {
    if (!preferences) return {};
    if (typeof preferences === 'string') {
        try {
            const parsed = JSON.parse(preferences);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
            return {};
        }
    }
    if (typeof preferences === 'object' && !Array.isArray(preferences)) return preferences;
    return {};
}
