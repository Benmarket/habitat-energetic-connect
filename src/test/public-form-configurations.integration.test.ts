import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Explicit opt-in: read-only checks against live public endpoints, never visitor PII.
describe.skipIf(process.env.RUN_PUBLIC_FORM_ACCESS_TEST !== '1')('public form configuration access', () => {
  const config = readFileSync('.env', 'utf8');
  const setting = (name: string) => config.match(new RegExp(`^${name}=["']?([^"'\\r\\n]+)`, 'm'))?.[1] ?? '';
  const url = setting('VITE_SUPABASE_URL');
  const key = setting('VITE_SUPABASE_PUBLISHABLE_KEY');
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  async function read(path: string) {
    const response = await fetch(`${url}/rest/v1/${path}`, { headers });
    expect(response.status).toBe(200);
    return response.json();
  }
  it('lets an anonymous visitor resolve the home banner form', async () => {
    const rows = await read('form_configurations_public?select=id&form_identifier=eq.hero-form-accueil');
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('exposes only the explicit public settings projection for every form', async () => {
    const rows = await read('form_configurations_public?select=*');
    expect(rows.length).toBeGreaterThan(0);
    const columns = ['id', 'name', 'form_identifier', 'description', 'fields_schema', 'send_confirmation_email', 'include_signup_link', 'created_at', 'updated_at'].sort();
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(columns);
  });
  it('keeps private source configuration rows inaccessible anonymously', async () => {
    expect(await read('form_configurations?select=id&limit=1')).toEqual([]);
  });
  it('keeps submitted requests and CRM leads inaccessible anonymously', async () => {
    expect(await read('form_submissions?select=id&limit=1')).toEqual([]);
    expect(await read('leads?select=id&limit=1')).toEqual([]);
  });
});