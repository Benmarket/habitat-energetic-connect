function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

/** The browser keeps the raw key; only its irreversible hash is stored with the submission. */
export async function createFormConfirmationKey(): Promise<{ key: string; hash: string }> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const key = toHex(bytes);
  return { key, hash: await sha256Hex(key) };
}
