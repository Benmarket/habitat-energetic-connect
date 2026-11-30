import { describe, it, expect } from 'vitest';
import { buildSolarFunnel, solarFunnelAdvice } from '@/lib/solar-funnel';

const raw = { opened: 100, with_contact: 10, steps: Array.from({ length: 10 }, (_, i) => ({ step: i + 1, reached: i < 9 ? 50 - i : 40 })) };

describe('solar funnel', () => {
  it('computes % lost between consecutive steps', () => {
    const rows = buildSolarFunnel(raw);
    expect(rows[1].dropFromPrevious).toBe(50); // 100 opened -> 50 start
    expect(rows.at(-1)!.dropFromPrevious).toBe(75); // 40 results -> 10 contacts
    expect(rows.at(-1)!.pctOfOpened).toBe(10);
  });
  it('flags non-starters and result-without-contact leaks', () => {
    const titles = solarFunnelAdvice(buildSolarFunnel(raw)).map(a => a.title);
    expect(titles.some(t => t.includes('ne commencent jamais'))).toBe(true);
    expect(titles.some(t => t.includes('sans laisser de contact'))).toBe(true);
  });
  it('handles empty data', () => {
    expect(buildSolarFunnel({ opened: 0, with_contact: 0, steps: null }).every(r => r.pctOfOpened === 0)).toBe(true);
  });
});
