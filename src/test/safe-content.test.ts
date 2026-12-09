import { describe, expect, it } from 'vitest';
import { safeCsvCell, safeJson } from '../lib/safe-content';

describe('safe public structured data', () => {
  it('keeps stored markup as data, never as a closing script', () => {
    const data = { title: '</script><script>alert(1)</script>', faq: '<img onerror="x">&' };
    const encoded = safeJson(data);
    expect(encoded).not.toContain('<');
    expect(JSON.parse(encoded)).toEqual(data);
  });
});

describe('spreadsheet exports', () => {
  it.each(['=1+1', '+SUM(1)', '-1+1', '@SUM(1)', '  =1+1', '\t=1+1', '\r=1+1'])('neutralizes %j', input => {
    expect(safeCsvCell(input)).toBe(`"'${input}"`);
  });
  it('preserves ordinary data, commas, quotes and zero', () => {
    expect(safeCsvCell('Jean, "Paul"')).toBe('"Jean, ""Paul"""');
    expect(safeCsvCell(0)).toBe('"0"');
    expect(safeCsvCell(null)).toBe('""');
  });
});