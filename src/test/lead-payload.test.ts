import { describe, it, expect } from 'vitest';
import { buildLeadPayload, leadProduit } from '../../supabase/functions/_shared/lead-payload';

describe('lead payload for n8n', () => {
  it('maps fields and marks source SITEPRIME', () => {
    const { payload } = buildLeadPayload({ first_name: 'Julie', last_name: 'Martin', email: 'j@x.fr', phone: '0600000000', postal_code: '20000', attribution: { utm_campaign: 'c', gclid: 'g' }, consent: { cookies: 'accepted' } }, null, 'K');
    expect(payload).toMatchObject({ vendor_key: 'K', source: 'SITEPRIME', nom: 'Julie Martin', telephone: '0600000000', code_postal: '20000', gclid: 'g', utm_campaign: 'c', consentement_pub: 'granted', cookies: 'yes' });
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
