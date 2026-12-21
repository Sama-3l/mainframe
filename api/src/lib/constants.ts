export const IDLE_TTL_MS = 12 * 60 * 60 * 1000;       // expiry slides forward on every chunk
export const MAX_LIFETIME_MS = 72 * 60 * 60 * 1000;   // hard cap from session creation

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SHA256_RE = /^[0-9a-f]{64}$/i;