import { describe, expect, it } from 'vitest';
import { prerenderOutput } from '../lib/prerender-path';
import { emailClickTarget } from '../../supabase/functions/_shared/email-click-target';

describe('generated page confinement', () => {
  it('keeps normal and accented pages inside dist', () => {
    expect(prerenderOutput('/tmp/dist', '/guide/énergie')).toBe('/tmp/dist/guide/énergie/index.html');
  });
  it.each(['/../../outside', '/guide/../../../outside', '/guide\\..\\outside'])('rejects %s', route => {
    expect(() => prerenderOutput('/tmp/dist', route)).toThrow();
  });
});

describe('email click destinations', () => {
  it('allows canonical site pages including query parameters', () => {
    expect(emailClickTarget('https://prime-energies.fr/actualites?utm_source=email')).toBe('https://prime-energies.fr/actualites?utm_source=email');
  });
  it.each(['https://evil.example/', 'https://prime-energies.fr.evil.example/', 'https://prime-energies.fr@evil.example/', 'http://prime-energies.fr/', 'javascript:alert(1)', 'https://prime-energies.fr:444/'])('rejects %s', target => {
    expect(emailClickTarget(target)).toBeNull();
  });
});