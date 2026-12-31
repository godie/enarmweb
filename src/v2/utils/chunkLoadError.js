const CHUNK_LOAD_ERROR_PATTERNS = [
  /ChunkLoadError/i,
  /Loading (?:CSS )?chunk [\w-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Unable to preload CSS/i,
];

export function isChunkLoadError(error, depth = 0) {
  if (!error || depth > 3) return false;
  if (error.name === 'ChunkLoadError') return true;
  const message = typeof error === 'string' ? error : error.message;
  if (typeof message === 'string' && message && CHUNK_LOAD_ERROR_PATTERNS.some((pattern) => pattern.test(message))) {
    return true;
  }
  return Boolean(error.cause && isChunkLoadError(error.cause, depth + 1));
}
