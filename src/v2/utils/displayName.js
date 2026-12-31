export const DEFAULT_DISPLAY_NAME = 'Estudiante';

export const getDisplayName = (input, fallback = DEFAULT_DISPLAY_NAME) => {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    return trimmed || fallback;
  }

  if (input && typeof input === 'object') {
    const candidate = typeof input.name === 'string' ? input.name.trim() : '';
    return candidate || fallback;
  }

  return fallback;
};

export const getPublicDisplayName = (user, fallback = DEFAULT_DISPLAY_NAME) => {
  if (!user || typeof user !== 'object') return fallback;
  const nickname = typeof user.nickname === 'string' ? user.nickname.trim() : '';
  if (nickname) return nickname;
  return getDisplayName(user.name, fallback);
};
