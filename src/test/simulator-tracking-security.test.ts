import { describe, expect, it } from 'vitest';
import { validSimulatorSessionKey } from '../../supabase/functions/_shared/simulator-tracking-security';

describe('simulator tracking write capability', () => {
  it('accepts the 256-bit session key created by the browser', () => {
    expect(validSimulatorSessionKey('a'.repeat(64))).toBe(true);
  });

  it('keeps existing session keys valid during the transition', () => {
    expect(validSimulatorSessionKey('sk_mabc1234_xYz12345')).toBe(true);
  });

  it('rejects missing, short or malformed capabilities', () => {
    for (const value of [null, undefined, '', 'short', 'a'.repeat(19), 'a'.repeat(101), 'bad key with spaces', 42]) {
      expect(validSimulatorSessionKey(value)).toBe(false);
    }
  });
});
