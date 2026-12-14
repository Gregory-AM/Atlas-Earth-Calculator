/**
 * Sealed cookies. A value is encrypted and authenticated with AES-GCM (key derived from SESSION_SECRET), so
 * the browser can hold it but can neither read nor change it, and it expires on its own.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64u = (bytes: ArrayBuffer | Uint8Array): string => {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of view) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64u = (s: string): Uint8Array => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function aesKey(secret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(secret));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(secret: string, data: unknown, ttlSeconds: number): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = JSON.stringify({ d: data, exp: Date.now() + ttlSeconds * 1000 });
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(payload));
  return `${b64u(iv)}.${b64u(cipher)}`;
}

/** The value, or null if it was changed, is not ours, or has expired. */
export async function open<T>(secret: string, sealed: string | undefined): Promise<T | null> {
  if (!sealed) return null;
  try {
    const [iv, cipher] = sealed.split(".");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) as BufferSource }, await aesKey(secret), unb64u(cipher) as BufferSource);
    const { d, exp } = JSON.parse(dec.decode(plain)) as { d: T; exp: number };
    return Date.now() < exp ? d : null;
  } catch {
    return null;
  }
}

export function randomToken(bytes = 32): string {
  return b64u(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function pkceChallenge(verifier: string): Promise<string> {
  return b64u(await crypto.subtle.digest("SHA-256", enc.encode(verifier)));
}

export function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

/** HttpOnly (scripts cannot read it), Secure (https only), SameSite=Lax (not sent by other sites' forms). */
export function setCookie(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}
export const clearCookie = (name: string): string => setCookie(name, "", 0);
