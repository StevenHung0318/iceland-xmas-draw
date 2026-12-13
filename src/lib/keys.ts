type PrefixEnv = { REDIS_KEY_PREFIX?: string; [key: string]: string | undefined };

/** Prefix for every Redis key. Empty in production, so existing keys stay put. */
export function readPrefix(env: PrefixEnv = process.env): string {
  return (env.REDIS_KEY_PREFIX ?? "").trim();
}

export function withPrefix(key: string, env: PrefixEnv = process.env): string {
  const prefix = readPrefix(env);
  return prefix ? `${prefix}${key}` : key;
}

export function isPreviewMode(env: PrefixEnv = process.env): boolean {
  return readPrefix(env).length > 0;
}

/** Production gift-exchange key is `santa:room:${code}` when the prefix is empty. */
export function giftRoomRedisKey(code: string, env: PrefixEnv = process.env): string {
  return withPrefix(`santa:room:${code}`, env);
}

/** Trip hub document. Isolated from the gift-exchange room document. */
export function tripRedisKey(env: PrefixEnv = process.env): string {
  return withPrefix("santa:trip", env);
}
