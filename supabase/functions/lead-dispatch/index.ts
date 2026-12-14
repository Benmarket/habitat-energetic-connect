import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildLeadPayload, isLeadEmailExcluded } from '../_shared/lead-payload.ts';
import { validDispatchCredentialShape, matchesDispatchCredential } from '../_shared/security-policy.ts';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
// Processes queued leads only; the request body is ignored, so callers cannot choose what is sent.
const WEBHOOK = 'https://n8n.digital-core.cloud/webhook/frh/vendors/lead';
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return respond({ error: 'method_not_allowed' }, 405);
  const credential = req.headers.get('x-lead-dispatch-token');
  if (!validDispatchCredentialShape(credential)) return respond({ error: 'unauthorized' }, 401);
  const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); const vendorKey = Deno.env.get('N8N_VENDOR_KEY');
  if (!url || !key || !vendorKey) return respond({ error: 'unavailable' }, 503);
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: capability, error: capabilityError } = await db.from('lead_dispatch_credentials').select('token').eq('singleton', true).single();
  if (capabilityError || !capability?.token || !matchesDispatchCredential(credential, capability.token)) return respond({ error: 'unauthorized' }, 401);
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
    const { data: formName } = await db.rpc('lead_form_name', { p_lead_id: row.lead_id });
    const { payload, produit, source } = buildLeadPayload(lead ?? {}, sim, vendorKey, (views ?? []).map(v => v.country as string), formName as string | null);
    let status = 0, err: string | null = null;
    try {
      const res = await fetch(WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(15000) });
      status = res.status; const text = await res.text();
      if (!res.ok) err = text.slice(0, 500) || `HTTP ${res.status}`;
    } catch (e) { err = String(e).slice(0, 500); }
    if (err) console.error(`n8n dispatch failed [${status}]: ${err}`); else sent++;
    await db.from('lead_dispatches').update({ status: err ? 'failed' : 'sent', attempts: row.attempts + 1, last_error: err, response_status: status || null, source_label: source, produit, sent_at: err ? null : new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', row.id);
  }
  return respond({ processed: rows?.length ?? 0, sent });
});
