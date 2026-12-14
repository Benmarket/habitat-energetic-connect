// Account emails never carry a token to a caller-selected host.
export function accountEmailOrigin(_requestedOrigin?: unknown): string {
  return 'https://prime-energies.fr';
}

// Management is reserved to super-admins, including account creation.
export function canManageAccounts(roles: readonly string[]): boolean {
  return roles.includes('super_admin');
}

export function validDispatchCredentialShape(value: string | null): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

export function matchesDispatchCredential(received: string, expected: string): boolean {
  if (!validDispatchCredentialShape(received) || !validDispatchCredentialShape(expected)) return false;
  let difference = 0;
  for (let i = 0; i < 64; i++) difference |= received.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

// Switching invitations off also closes links that were already emailed.
export function signupInvitationsEnabled(settings: unknown): boolean {
  if (!settings || typeof settings !== 'object') return true;
  return (settings as { signup?: unknown }).signup !== false;
}