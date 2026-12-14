// Builds the n8n vendor payload from a lead row and its optional solar simulation.
type Attr = Record<string, unknown> | null | undefined;
type Lead = { first_name?: string | null; last_name?: string | null; email?: string | null; phone?: string | null; postal_code?: string | null; city?: string | null; needs?: string[] | null; attribution?: Attr; consent?: Attr };
type Sim = { reference?: string; snapshot?: { inputs?: Record<string, unknown>; optimal?: Record<string, unknown> } } | null;

const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** Applies to every dispatch path, including manual sends and retries. */
export function isLeadEmailExcluded(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase().endsWith('.my.id');
}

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
  if (p.startsWith('/simulateurs')) return 'Simulateur';
  return 'Formulaire';
}

export function buildLeadPayload(lead: Lead, sim: Sim, vendorKey: string, countries: string[] = [], formName?: string | null) {
  const a = lead.attribution ?? {};
  const produit = leadProduit(lead, sim);
  const source = leadSourceLabel(lead, sim);
  const consent = (lead.consent ?? {}) as Record<string, unknown>;
  const guess = estimateRegion({ postal_code: lead.postal_code, phone: lead.phone, region_context: a.region_context, countries });
  const leadType = sim || (s(a.page_path) ?? '').startsWith('/simulateurs') ? 'SIMULATEUR' : 'FORMULAIRE';
  const form = s(formName) ?? s(a.popup_name) ?? (sim ? 'Simulateur solaire' : undefined);
  const observation = [`Type : ${leadType}`, `Produit : ${produit}`, form && `Formulaire : ${form}`, s(a.page_path) && `Page : ${s(a.page_path)}`, sim?.reference && `Simulation : ${sim.reference}`, s(lead.city) && `Ville : ${s(lead.city)}`, guess && `Région : ${guess.region} (d'après ${guess.via})`].filter(Boolean).join(' - ');
  const payload: Record<string, string> = { vendor_key: vendorKey, source: 'SITEPRIME', type_lead: leadType, produit, utm_content: produit, observation };
  const put = (k: string, v: unknown) => { const x = s(v); if (x) payload[k] = x; };
  put('form', form);
  put('nom', [lead.first_name, lead.last_name].filter(Boolean).join(' '));
  put('email', lead.email); put('telephone', phoneE164(lead.phone)); put('code_postal', lead.postal_code);
  for (const k of ['gclid', 'gbraid', 'wbraid', 'fbclid']) put(k, clickId(a, k));
  put('utm_source', a.utm_source); put('utm_medium', a.utm_medium); put('utm_campaign', a.utm_campaign); put('utm_term', a.utm_term);
  // Every lead was saved through a required consent checkbox, so contact consent is always granted.
  payload.consentement_pub = 'granted';
  put('consentement_date', consent.timestamp ?? consent.accepted_at);
  payload.cookies = consent.cookies === 'accepted' ? 'yes' : 'no';
  if (guess) { payload.region = guess.region; payload.region_source = guess.via; }
  return { payload, produit, source, region: guess };
}

export type RegionGuess = { region: string; via: string } | null;
const DOM: [string, string, RegExp, RegExp][] = [
  // region, postal prefix, international phone, local mobile/landline
  ['Mayotte', '976', /^(\+|00)262(269|639)/, /^0(269|639)/],
  ['Guadeloupe', '971', /^(\+|00)590/, /^0(590|690|691)/],
  ['Martinique', '972', /^(\+|00)596/, /^0(596|696|697)/],
  ['Guyane', '973', /^(\+|00)594/, /^0(594|694)/],
  ['La Réunion', '974', /^(\+|00)262/, /^0(262|692|693)/],
];
const COUNTRY: Record<string, string> = { GP: 'Guadeloupe', MQ: 'Martinique', GF: 'Guyane', RE: 'La Réunion', YT: 'Mayotte', FR: 'France métropolitaine' };
const CONTEXT: Record<string, string> = { guadeloupe: 'Guadeloupe', martinique: 'Martinique', guyane: 'Guyane', reunion: 'La Réunion', mayotte: 'Mayotte', corse: 'Corse', fr: 'France métropolitaine' };

/** Best-effort region when the postal code is missing or fake; each guess names its evidence. */
export function estimateRegion(input: { postal_code?: string | null; phone?: string | null; region_context?: unknown; countries?: string[] | null }): RegionGuess {
  const cp = (input.postal_code ?? '').trim();
  if (/^\d{5}$/.test(cp) && !/^0{2}/.test(cp) && cp !== '99999') {
    const d = DOM.find(([, p]) => cp.startsWith(p)); if (d) return { region: d[0], via: 'code postal' };
    if (/^20/.test(cp)) return { region: 'Corse', via: 'code postal' };
    return { region: 'France métropolitaine', via: 'code postal' };
  }
  const phone = (input.phone ?? '').replace(/[\s.\-()]/g, '');
  const p = DOM.find(([, , intl, local]) => intl.test(phone) || local.test(phone)); if (p) return { region: p[0], via: 'indicatif du téléphone' };
  const ctx = typeof input.region_context === 'string' ? CONTEXT[input.region_context.toLowerCase()] : undefined;
  if (ctx) return { region: ctx, via: 'région choisie sur le site' };
  const c = (input.countries ?? []).map(x => COUNTRY[x?.toUpperCase()]).find(Boolean);
  if (c) return { region: c, via: 'localisation de la connexion' };
  if (/^(\+|00)33|^0[67]/.test(phone)) return { region: 'France métropolitaine', via: 'indicatif du téléphone' };
  return null;
}

const DIAL: [RegExp, string][] = [[/^0(269|639)/, '262'], [/^0(590|690|691)/, '590'], [/^0(596|696|697)/, '596'], [/^0(594|694)/, '594'], [/^0(262|692|693)/, '262']];
/** International E.164 number (+594694233963); French national numbers get their territory's dialing code. */
export function phoneE164(phone?: string | null): string | null {
  if (!phone) return null;
  let d = phone.trim().replace(/[\s.\-()]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+')) return /^\+\d{8,15}$/.test(d) ? d : phone.trim();
  if (/^0\d{9}$/.test(d)) { const m = DIAL.find(([re]) => re.test(d)); return '+' + (m ? m[1] : '33') + d.slice(1); }
  return phone.trim();
}
/** Readable version: +594 694 23 39 63 / +33 6 12 34 56 78. */
export function phoneDisplay(phone?: string | null): string {
  const e = phoneE164(phone); if (!e || !e.startsWith('+')) return e ?? '';
  const m = e.match(/^\+(590|594|596|262|33)(\d+)$/); if (!m) return e;
  const rest = m[1] === '33' ? m[2].replace(/^(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5') : m[2].replace(/^(\d{3})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4');
  return `+${m[1]} ${rest}`;
}
