/** Email tracking is a same-site redirect, never a general redirect service. */
export function emailClickTarget(raw: string): string | null {
  try {
    const target = new URL(raw);
    if (target.protocol !== 'https:' || target.username || target.password) return null;
    if (!['prime-energies.fr', 'www.prime-energies.fr'].includes(target.hostname) || target.port) return null;
    return target.href;
  } catch { return null; }
}