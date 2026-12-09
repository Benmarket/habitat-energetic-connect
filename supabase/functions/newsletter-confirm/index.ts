// Public: confirms a pending newsletter subscription from the personal link.
// Only the SHA-256 hash of the token is stored; the token is single use.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  let token = ''
  try { token = String((await req.json())?.token ?? '') } catch { return json({ error: 'invalid_json' }, 400) }
  if (!/^[a-f0-9]{64}$/.test(token)) return json({ error: 'invalid_token' }, 400)

  const hash = Array.from(new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)),
  )).map((b) => b.toString(16).padStart(2, '0')).join('')

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data, error } = await admin.from('newsletter_subscribers')
    .update({ confirmed_at: new Date().toISOString(), confirmation_token_hash: null })
    .eq('confirmation_token_hash', hash)
    .is('confirmed_at', null)
    .eq('status', 'active')
    .select('id')
  if (error) return json({ error: 'server_error' }, 500)
  if (!data || data.length === 0) return json({ error: 'invalid_token' }, 400)
  return json({ success: true })
})
