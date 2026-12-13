const memory = new Map<string, string | null>();
let selfId: string | null = null;

const SELF_KEY = "tripola:avatar-self";

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function avatarKey(participantId: string): string {
  return `tripola:avatar:${participantId}`;
}

function isImage(value: string | null): value is string {
  return typeof value === "string" && value.startsWith("data:image/");
}

export function cachedAvatar(participantId: string): string | null {
  if (memory.has(participantId)) return memory.get(participantId) ?? null;
  const saved = storage()?.getItem(avatarKey(participantId)) ?? null;
  const avatar = isImage(saved) ? saved : null;
  if (avatar) memory.set(participantId, avatar);
  return avatar;
}

export function cachedSelfId(): string | null {
  if (selfId) return selfId;
  const saved = storage()?.getItem(SELF_KEY) ?? null;
  if (saved) selfId = saved;
  return selfId;
}

/** The signed-in viewer's photo, available before the hub request returns. */
export function cachedSelfAvatar(): string | null {
  const id = cachedSelfId();
  return id ? cachedAvatar(id) : null;
}

export function rememberViewer(participantId: string, avatar: string | null): void {
  selfId = participantId;
  const next = isImage(avatar) ? avatar : null;
  memory.set(participantId, next);
  const jar = storage();
  if (!jar) return;
  try {
    jar.setItem(SELF_KEY, participantId);
    if (next) jar.setItem(avatarKey(participantId), next);
    else jar.removeItem(avatarKey(participantId));
  } catch {
    // Private mode or a full disk should not block the header.
  }
}
