// Builds the n8n vendor payload from a lead row and its optional solar simulation.
type Attr = Record<string, unknown> | null | undefined;
type Lead = { first_name?: string | null; last_name?: string | null; email?: string | null; phone?: string | null; postal_code?: string | null; city?: string | null; needs?: string[] | null; attribution?: Attr; consent?: Attr };
type Sim = { reference?: string; snapshot?: { inputs?: Record<string, unknown>; optimal?: Record<string, unknown> } } | null;

const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

const NEED_LABELS: [RegExp, string][] = [
  [/solaire|photovolta/, 'Solaire'], [/batterie/, 'Batterie'], [/pompe|chauffage|pac/, 'Pompe à chaleur'],
  [/isolation/, 'Isolation'], [/ballon|ceau/, 'Ballon thermodynamique'], [/renovation|rénovation/, 'Rénovation globale'], [/clim/, 'Climatisation'],
];

export function leadProduit(lead: Lead, sim: Sim): string {
  if (sim) {
    const want = s(sim.snapshot?.inputs?.batteryInterest);
    const reco = (sim.snapshot?.optimal?.configRecommandee as { batterie?: boolean } | undefined)?.batterie;
    return want === 'oui' || (want !== 'non' && reco) ? 'Solaire + batterie' : 'Solaire';
  }
  const labels: string[] = [];
  for (const n of (lead.needs ?? []).map(x => x.toLowerCase())) {
    const hit = NEED_LABELS.find(([re]) => re.test(n));
    if (hit && !labels.includes(hit[1])) labels.push(hit[1]);
  }
  if (labels.includes('Batterie') && !labels.includes('Solaire')) labels.splice(labels.indexOf('Batterie'), 1);
  const text = labels.join(' + ').replace('Solaire + Batterie', 'Solaire + batterie');
  return text || 'Programme général';
}

/** Reads a click id from the stored attribution, else from the landing/current URL query string. */
function clickId(a: Record<string, unknown>, name: string): string | undefined {
  const direct = s(a[name]); if (direct) return direct;
  for (const u of [a.landing_url, a.current_url]) {
    try { const v = s(new URL(String(u)).searchParams.get(name)); if (v) return v; } catch { /* not a URL */ }
  }
  return undefined;
}

export function leadSourceLabel(lead: Lead, sim: Sim): string {
  const a = lead.attribution ?? {};
  if (sim) return 'Simulateur solaire';
  if (s(a.popup_name) || s(a.popup_id)) return `Popup${s(a.popup_name) ? ' ' + s(a.popup_name) : ''}`;
  const p = s(a.page_path) ?? '';
  if (p.startsWith('/landing')) return 'Landing solaire';
  if (p.startsWith('/simulateurs')) return 'Simulateur';
  return 'Formulaire du site';
}

export function buildLeadPayload(lead: Lead, sim: Sim, vendorKey: string) {
  const a = lead.attribution ?? {};
  const produit = leadProduit(lead, sim);
  const source = leadSourceLabel(lead, sim);
  const consent = (lead.consent ?? {}) as Record<string, unknown>;
  const observation = [`Source : ${source}`, `Produit : ${produit}`, s(a.page_path) && `Page : ${s(a.page_path)}`, sim?.reference && `Simulation : ${sim.reference}`, s(lead.city) && `Ville : ${s(lead.city)}`].filter(Boolean).join(' - ');
  const payload: Record<string, string> = { vendor_key: vendorKey, source: 'SITEPRIME', produit, utm_content: produit, observation };
  const put = (k: string, v: unknown) => { const x = s(v); if (x) payload[k] = x; };
  put('nom', [lead.first_name, lead.last_name].filter(Boolean).join(' '));
  put('email', lead.email); put('telephone', lead.phone); put('code_postal', lead.postal_code);
  for (const k of ['gclid', 'gbraid', 'wbraid', 'fbclid']) put(k, clickId(a, k));
  put('utm_source', a.utm_source); put('utm_medium', a.utm_medium); put('utm_campaign', a.utm_campaign); put('utm_term', a.utm_term);
  // Every lead was saved through a required consent checkbox, so contact consent is always granted.
  payload.consentement_pub = 'granted';
  put('consentement_date', consent.timestamp ?? consent.accepted_at);
  payload.cookies = consent.cookies === 'accepted' ? 'yes' : 'no';
  return { payload, produit, source };
}
