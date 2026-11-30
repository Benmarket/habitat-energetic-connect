export const SOLAR_FUNNEL_LABELS = ["Localisation", "Logement", "Propriété", "Orientation", "Type de toiture", "Facture", "Équipements", "Projet", "Batterie", "Résultat"];

export interface SolarFunnelRaw { opened: number; with_contact: number; steps: { step: number; reached: number }[] | null }
export interface FunnelRow { key: string; label: string; count: number; pctOfOpened: number; dropFromPrevious: number }
export interface FunnelAdvice { level: 'high' | 'medium'; title: string; text: string }

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

/** Builds the funnel: opened → each step reached → contact left. dropFromPrevious = % lost vs previous row. */
export function buildSolarFunnel(raw: SolarFunnelRaw): FunnelRow[] {
  const opened = raw?.opened ?? 0;
  const rows: { key: string; label: string; count: number }[] = [{ key: 'opened', label: 'Page ouverte', count: opened }];
  SOLAR_FUNNEL_LABELS.forEach((label, i) => {
    const count = raw?.steps?.find(s => s.step === i + 1)?.reached ?? 0;
    rows.push({ key: `step-${i + 1}`, label: `${i + 1}. ${label}`, count });
  });
  rows.push({ key: 'contact', label: 'Coordonnées laissées', count: raw?.with_contact ?? 0 });
  return rows.map((r, i) => ({ ...r, pctOfOpened: pct(r.count, opened), dropFromPrevious: i === 0 ? 0 : pct(Math.max(0, rows[i - 1].count - r.count), rows[i - 1].count) }));
}

/** Recommendations from the biggest leaks. */
export function solarFunnelAdvice(rows: FunnelRow[]): FunnelAdvice[] {
  const advice: FunnelAdvice[] = [];
  const get = (k: string) => rows.find(r => r.key === k);
  const start = get('step-1'); const result = get('step-10'); const contact = get('contact');
  if (start && start.dropFromPrevious >= 30) advice.push({ level: 'high', title: `${start.dropFromPrevious} % ne commencent jamais`, text: 'Rendez la première question visible sans défiler (code postal directement en haut), avec une promesse claire : « Votre estimation gratuite en 2 minutes ».' });
  if (result && contact && result.count > 0 && contact.dropFromPrevious >= 50) advice.push({ level: 'high', title: `${contact.dropFromPrevious} % voient le résultat sans laisser de contact`, text: 'Proposez de recevoir le rapport PDF détaillé par email (graphiques, aides du territoire, projection 20 ans), téléphone facultatif, et demandez le prénom plus tôt pour créer l’engagement.' });
  const middle = rows.filter(r => /^step-([2-9])$/.test(r.key) && r.dropFromPrevious >= 15).sort((a, b) => b.dropFromPrevious - a.dropFromPrevious)[0];
  if (middle) advice.push({ level: 'medium', title: `Étape « ${middle.label.replace(/^\d+\. /, '')} » : ${middle.dropFromPrevious} % de pertes`, text: 'Simplifiez cette question (choix illustrés, option « Je ne sais pas ») et rappelez qu’il reste peu d’étapes.' });
  if (!advice.length) advice.push({ level: 'medium', title: 'Pas de fuite majeure', text: 'Le parcours se tient : continuez à suivre l’évolution sur une période plus longue.' });
  return advice;
}
