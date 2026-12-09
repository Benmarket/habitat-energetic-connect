import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildLeadPayload, isLeadEmailExcluded } from '../_shared/lead-payload.ts';
// Processes queued leads only; the request body is ignored, so callers cannot choose what is sent.
const WEBHOOK = 'https://n8n.digital-core.cloud/webhook/frh/vendors/lead';
Deno.serve(async () => {
  const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); const vendorKey = Deno.env.get('N8N_VENDOR_KEY');
  if (!url || !key || !vendorKey) return new Response('unavailable', { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: rows } = await db.from('lead_dispatches').select('id, lead_id, attempts').in('status', ['pending', 'failed']).lt('attempts', 6).order('created_at').limit(100);
  let sent = 0;
  for (const row of rows ?? []) {
    const { data: claimed } = await db.from('lead_dispatches').update({ status: 'sending', updated_at: new Date().toISOString() }).eq('id', row.id).in('status', ['pending', 'failed']).select('id');
    if (!claimed?.length) continue;
    const { data: lead } = await db.from('leads').select('first_name,last_name,email,phone,postal_code,city,needs,attribution,consent').eq('id', row.lead_id).single();
    if (isLeadEmailExcluded(lead?.email)) {
      // Exhaust automatic retries; manual requeues still pass through this guard.
      // Only dispatch metadata changes: keep the lead itself intact.
      await db.from('lead_dispatches').update({ status: 'failed', attempts: 6, last_error: 'Envoi bloqué : adresse email se terminant par .my.id.', response_status: null, updated_at: new Date().toISOString() }).eq('id', row.id);
      continue;
    }
    const { data: sim } = await db.from('solar_simulations').select('reference, snapshot').eq('lead_id', row.lead_id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const vid = (lead?.attribution as Record<string, unknown> | null)?.visitor_id;
    const { data: views } = typeof vid === 'string' ? await db.from('page_views').select('country').eq('visitor_id', vid).not('country', 'is', null).limit(20) : { data: [] };
    const { payload, produit, source } = buildLeadPayload(lead ?? {}, sim, vendorKey, (views ?? []).map(v => v.country as string));
    let status = 0, err: string | null = null;
    try {
      const res = await fetch(WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(15000) });
      status = res.status; const text = await res.text();
      if (!res.ok) err = text.slice(0, 500) || `HTTP ${res.status}`;
    } catch (e) { err = String(e).slice(0, 500); }
    if (err) console.error(`n8n dispatch failed [${status}]: ${err}`); else sent++;
    await db.from('lead_dispatches').update({ status: err ? 'failed' : 'sent', attempts: row.attempts + 1, last_error: err, response_status: status || null, source_label: source, produit, sent_at: err ? null : new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', row.id);
  }
  return new Response(JSON.stringify({ processed: rows?.length ?? 0, sent }), { headers: { 'Content-Type': 'application/json' } });
});
