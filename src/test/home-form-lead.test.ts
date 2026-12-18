import { describe, it, expect } from 'vitest';
import { heroFormLead, eligibilityFormLead } from '@/lib/homeFormLead';
import { leadProduit } from '../../supabase/functions/_shared/lead-payload';

describe('home forms create a prospect that n8n can receive', () => {
  it('green banner: splits the full name and keeps contact, postcode and works type', () => {
    const lead = heroFormLead({ fullName: ' Julie  Martin Dupont ', phone: '0600000000', email: 'j@x.fr', postalCode: '20000', workType: 'energie-solaire' }, { attribution: { utm_source: 'g' }, consent: { cookies: 'accepted' } });
    expect(lead).toMatchObject({ first_name: 'Julie', last_name: 'Martin Dupont', email: 'j@x.fr', phone: '0600000000', postal_code: '20000', needs: ['energie-solaire'], attribution: { utm_source: 'g' }, consent: { cookies: 'accepted' } });
    expect(leadProduit(lead, null)).toBe('Solaire');
  });

  it('green banner: a single-word name still gives the required fields', () => {
    const lead = heroFormLead({ fullName: 'Julie', phone: '0600000000', email: 'j@x.fr', postalCode: '20000', workType: 'ne-sait-pas' });
    expect(lead.first_name).toBe('Julie');
    expect(lead.last_name).toBe('');
    expect(lead.address).toBe('');
    expect(lead.city).toBe('');
  });

  it('eligibility form: keeps housing, ownership and requested installation', () => {
    const lead = eligibilityFormLead({ firstName: 'Paul', lastName: 'Rossi', phone: '0611111111', email: 'p@x.fr', postalCode: '13001', propertyType: 'maison', isOwner: 'oui', heatingSystem: 'gaz', installationType: 'isolation' });
    expect(lead).toMatchObject({ first_name: 'Paul', last_name: 'Rossi', postal_code: '13001', property_type: 'maison', is_owner: true, needs: ['isolation'], notes: 'Chauffage actuel : gaz' });
    expect(leadProduit(lead, null)).toBe('Isolation');
    expect(eligibilityFormLead({ firstName: 'a', lastName: 'b', phone: '0611111111', email: 'p@x.fr', postalCode: '13001', propertyType: 'appartement', isOwner: 'non', heatingSystem: 'fuel', installationType: 'chauffage' }).is_owner).toBe(false);
  });
});
