import { describe, expect, it } from 'vitest';
import { accountEmailOrigin, canManageAccounts, validDispatchCredentialShape, matchesDispatchCredential, signupInvitationsEnabled } from '../../supabase/functions/_shared/security-policy';

describe('priority security rules', () => {
  it('keeps account tokens on the official site whatever origin is supplied', () => {
    for (const origin of [undefined, null, 'https://evil.example', 'https://prime-energies.fr.evil.example', '//evil.example', 'javascript:alert(1)', 'https://www.prime-energies.fr', 'http://localhost:8080']) {
      expect(accountEmailOrigin(origin)).toBe('https://prime-energies.fr');
    }
  });
  it('reserves account creation to super-admins', () => {
    expect(canManageAccounts(['super_admin'])).toBe(true);
    for (const roles of [[], ['admin'], ['member'], ['moderator'], ['user']]) expect(canManageAccounts(roles)).toBe(false);
  });
  it('rejects missing and malformed dispatch credentials', () => {
    for (const value of [null, '', 'public', 'a'.repeat(63), 'a'.repeat(65), 'z'.repeat(64)]) expect(validDispatchCredentialShape(value)).toBe(false);
  });
  it('accepts only the exact internal credential', () => {
    const fixture = 'a'.repeat(64);
    expect(matchesDispatchCredential(fixture, fixture)).toBe(true);
    expect(matchesDispatchCredential('b' + 'a'.repeat(63), fixture)).toBe(false);
    expect(matchesDispatchCredential('a'.repeat(63) + 'b', fixture)).toBe(false);
    expect(matchesDispatchCredential('', '')).toBe(false);
  });
  it('closes existing activation links when signup invitations are disabled', () => {
    expect(signupInvitationsEnabled({ signup: false, existing: true })).toBe(false);
    expect(signupInvitationsEnabled({ signup: true })).toBe(true);
    expect(signupInvitationsEnabled(null)).toBe(true);
  });
});