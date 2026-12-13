import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_SEC = 30 * 24 * 60 * 60;

type Payload = { v: 1; code: string; pid: string; exp: number };

let cachedSecret: string | null = null;

function secretFile(): string {
  const dataFile = process.env.DATA_FILE || path.join(process.cwd(), "data", "store.json");
  return path.join(path.dirname(dataFile), ".session-secret");
}

export function getSessionSecret(): string {
  if (cachedSecret) return cachedSecret;
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv) {
    if (fromEnv.length < 16) throw new Error("SESSION_SECRET must be at least 16 characters");
    cachedSecret = fromEnv;
    return cachedSecret;
  }
  const file = secretFile();
  try {
    const existing = readFileSync(file, "utf8").trim();
    if (existing.length >= 16) {
      cachedSecret = existing;
      return cachedSecret;
    }
  } catch {
    // Generate a local secret on first use.
  }
  cachedSecret = randomBytes(32).toString("hex");
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, cachedSecret, { mode: 0o600 });
  return cachedSecret;
}

export function sessionCookieName(code: string): string {
  return `santa_${code}`;
}

export function sealSession(code: string, participantId: string): string {
  const payload: Payload = { v: 1, code, pid: participantId, exp: Date.now() + THIRTY_DAYS_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function openSession(token: string | undefined, code: string): { pid: string } | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
  const actualBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
    if (payload.v !== 1 || payload.code !== code || typeof payload.pid !== "string") return null;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return { pid: payload.pid };
  } catch {
    return null;
  }
}

type CookieWriter = {
  set: (
    name: string,
    value: string,
    options: {
      httpOnly?: boolean;
      sameSite?: "lax" | "strict" | "none";
      secure?: boolean;
      path?: string;
      maxAge?: number;
    },
  ) => void;
};

export function writeSessionCookie(jar: CookieWriter, code: string, participantId: string, secure: boolean) {
  jar.set(sessionCookieName(code), sealSession(code, participantId), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: THIRTY_DAYS_SEC,
  });
}

export function clearSessionCookie(jar: CookieWriter, code: string, secure: boolean) {
  jar.set(sessionCookieName(code), "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}
