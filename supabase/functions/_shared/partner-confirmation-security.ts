export interface PartnerConfirmationContent {
  recipientEmail: string;
  templateData: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    email: string;
    formLabel: string;
    requestSummary?: string;
  };
}

export function validPartnerConfirmationKey(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength) return undefined;
  return cleaned;
}

/** Build the email exclusively from the submission read by the server. */
export function buildPartnerConfirmationContent(
  value: unknown,
  storedFormLabel: string,
): PartnerConfirmationContent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const email = cleanText(data.email, 254)?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;

  const companyName = cleanText(data.raison_sociale, 150);
  const zone = cleanText(data.zone_intervention, 200);
  const workTypes = Array.isArray(data.types_travaux)
    ? data.types_travaux
      .slice(0, 10)
      .map((item) => cleanText(item, 100))
      .filter((item): item is string => Boolean(item))
    : [];
  const requestSummary = [companyName, zone, workTypes.join(', ')]
    .filter(Boolean)
    .join(' • ') || undefined;

  return {
    recipientEmail: email,
    templateData: {
      firstName: cleanText(data.prenom, 80),
      lastName: cleanText(data.nom, 80),
      phone: cleanText(data.telephone, 20),
      email,
      formLabel: storedFormLabel,
      requestSummary,
    },
  };
}
