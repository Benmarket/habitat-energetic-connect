import { describe, it, expect } from 'vitest';
import { buildLeadPayload, leadProduit, isLeadEmailExcluded } from '../../supabase/functions/_shared/lead-payload';

describe('lead API email exclusion', () => {
  it('blocks only addresses ending in .my.id, ignoring case and outer spaces', () => {
    expect(isLeadEmailExcluded('prospect@domain.my.id')).toBe(true);
    expect(isLeadEmailExcluded('  prospect@DOMAIN.MY.ID  ')).toBe(true);
    expect(isLeadEmailExcluded('prospect@my.id')).toBe(false);
    expect(isLeadEmailExcluded('prospect@domain.my.id.fr')).toBe(false);
    expect(isLeadEmailExcluded('prospect.my.id@example.fr')).toBe(false);
    expect(isLeadEmailExcluded('prospect@example.fr')).toBe(false);
    expect(isLeadEmailExcluded(null)).toBe(false);
    expect(isLeadEmailExcluded(undefined)).toBe(false);
  });
});

describe('lead payload for n8n', () => {
  it('maps fields and marks source SITEPRIME', () => {
    const { payload } = buildLeadPayload({ first_name: 'Julie', last_name: 'Martin', email: 'j@x.fr', phone: '0600000000', postal_code: '20000', attribution: { utm_campaign: 'c', gclid: 'g' }, consent: { cookies: 'accepted' } }, null, 'K');
    expect(payload).toMatchObject({ vendor_key: 'K', source: 'SITEPRIME', nom: 'Julie Martin', telephone: '+33600000000', code_postal: '20000', gclid: 'g', utm_campaign: 'c', consentement_pub: 'granted', cookies: 'yes' });
  });
  it('names the product', () => {
    expect(leadProduit({}, { snapshot: { inputs: { batteryInterest: 'oui' } } })).toBe('Solaire + batterie');
    expect(leadProduit({}, { snapshot: { inputs: { batteryInterest: 'non' } } })).toBe('Solaire');
    expect(leadProduit({ needs: ['Chauffage / Pompe à chaleur'] }, null)).toBe('Pompe à chaleur');
    expect(leadProduit({ needs: [] }, null)).toBe('Programme général');
    expect(leadProduit({ needs: ['isolation'] }, null)).toBe('Isolation');
    expect(leadProduit({ needs: ['solaire', 'batterie'] }, null)).toBe('Solaire + batterie');
  });
  it('reads click ids from the URL and always grants form consent', () => {
    const { payload } = buildLeadPayload({ attribution: { landing_url: 'https://prime-energies.fr/?gbraid=GB&wbraid=WB' }, consent: { cookies: 'refused', form_rgpd: true, timestamp: 'T' } }, null, 'K');
    expect(payload).toMatchObject({ gbraid: 'GB', wbraid: 'WB', cookies: 'no', consentement_pub: 'granted', consentement_date: 'T' });
  });
});

import { estimateRegion } from '../../supabase/functions/_shared/lead-payload';
describe('region estimate when postal code is fake', () => {
  it('uses the postal code when valid', () => expect(estimateRegion({ postal_code: '97300' })?.region).toBe('Guyane'));
  it('falls back to phone prefix', () => {
    expect(estimateRegion({ postal_code: '00000', phone: '0696 12 34 56' })).toEqual({ region: 'Martinique', via: 'indicatif du téléphone' });
    expect(estimateRegion({ postal_code: '00000', phone: '+262692000000' })?.region).toBe('La Réunion');
  });
  it('then site region, then connection country', () => {
    expect(estimateRegion({ postal_code: '00000', region_context: 'guadeloupe' })?.region).toBe('Guadeloupe');
    expect(estimateRegion({ postal_code: '9751', countries: ['GF'] })?.region).toBe('Guyane');
    expect(estimateRegion({ postal_code: '00000' })).toBeNull();
  });
});

import { phoneE164, phoneDisplay } from '../../supabase/functions/_shared/lead-payload';
describe('phone with dialing code', () => {
  it('adds the territory code', () => {
    expect(phoneE164('0694233963')).toBe('+594694233963');
    expect(phoneE164('06 96 12 34 56')).toBe('+596696123456');
    expect(phoneE164('0692000000')).toBe('+262692000000');
    expect(phoneE164('0612345678')).toBe('+33612345678');
    expect(phoneE164('+594694000009')).toBe('+594694000009');
  });
  it('displays readably', () => expect(phoneDisplay('0694233963')).toBe('+594 694 23 39 63'));
});

describe('form name', () => {
  it('sends the origin form name to n8n', () => {
    const { payload } = buildLeadPayload({ email: 'a@b.fr', attribution: {} }, null, 'K', [], 'Formulaire Footer - Prime Énergie');
    expect(payload.form).toBe('Formulaire Footer - Prime Énergie');
    expect(payload.observation).toContain('Formulaire : Formulaire Footer - Prime Énergie');
  });
  it('falls back to the popup name', () => {
    expect(buildLeadPayload({ attribution: { popup_name: 'Popup PAC' } }, null, 'K').payload.form).toBe('Popup PAC');
  });
});
