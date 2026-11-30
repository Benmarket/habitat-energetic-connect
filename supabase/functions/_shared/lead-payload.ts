// Builds the n8n vendor payload from a lead row and its optional solar simulation.
type Attr = Record<string, unknown> | null | undefined;
type Lead = { first_name?: string | null; last_name?: string | null; email?: string | null; phone?: string | null; postal_code?: string | null; city?: string | null; needs?: string[] | null; attribution?: Attr; consent?: Attr };
type Sim = { reference?: string; snapshot?: { inputs?: Record<string, unknown>; optimal?: Record<string, unknown> } } | null;

const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

export function leadProduit(lead: Lead, sim: Sim): string {
  if (sim) {
    const want = s(sim.snapshot?.inputs?.batteryInterest);
    const reco = (sim.snapshot?.optimal?.configRecommandee as { batterie?: boolean } | undefined)?.batterie;
    return want === 'oui' || (want !== 'non' && reco) ? 'Solaire + batterie' : 'Solaire';
  }
  const n = (lead.needs ?? []).map(x => x.toLowerCase());
  const solar = n.some(x => x.includes('solaire'));
  if (solar && n.some(x => x.includes('batterie'))) return 'Solaire + batterie';
  if (solar) return 'Solaire';
  if (n.some(x => x.includes('pompe') || x.includes('chauffage'))) return 'Pompe à chaleur';
  if (n.some(x => x.includes('isolation'))) return 'Isolation';
  return 'Programme général';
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
  const cookies = s((lead.consent ?? {}).cookies);
  const observation = [`Source : ${source}`, `Produit : ${produit}`, s(a.page_path) && `Page : ${s(a.page_path)}`, sim?.reference && `Simulation : ${sim.reference}`, s(lead.city) && `Ville : ${s(lead.city)}`].filter(Boolean).join(' - ');
  const payload: Record<string, string> = { vendor_key: vendorKey, source: 'SITEPRIME', produit, utm_content: produit, observation };
  const put = (k: string, v: unknown) => { const x = s(v); if (x) payload[k] = x; };
  put('nom', [lead.first_name, lead.last_name].filter(Boolean).join(' '));
  put('email', lead.email); put('telephone', lead.phone); put('code_postal', lead.postal_code);
  put('gclid', a.gclid); put('gbraid', a.gbraid); put('wbraid', a.wbraid); put('fbclid', a.fbclid);
  put('utm_source', a.utm_source); put('utm_medium', a.utm_medium); put('utm_campaign', a.utm_campaign); put('utm_term', a.utm_term);
  if (cookies) payload.consentement_pub = cookies === 'accepted' ? 'granted' : 'denied';
  return { payload, produit, source };
}
