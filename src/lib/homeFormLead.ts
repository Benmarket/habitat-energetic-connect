// Fiches prospects créées par les deux formulaires de l'accueil.
// La fiche prospect déclenche l'envoi automatique vers n8n (trigger base de données).

type LeadContext = { attribution?: unknown; consent?: unknown };

type Json = Record<string, unknown>;
const base = (ctx: LeadContext) => ({
  address: "",
  city: "",
  attribution: (ctx.attribution ?? null) as Json,
  consent: (ctx.consent ?? null) as Json,
});

export function heroFormLead(
  v: { fullName: string; phone: string; email: string; postalCode: string; workType: string },
  ctx: LeadContext = {},
) {
  const parts = v.fullName.trim().split(/\s+/);
  return {
    first_name: parts[0] || v.fullName.trim(),
    last_name: parts.slice(1).join(" "),
    email: v.email.trim(),
    phone: v.phone.trim(),
    postal_code: v.postalCode.trim(),
    needs: [v.workType],
    ...base(ctx),
  };
}

export function eligibilityFormLead(
  v: {
    firstName: string; lastName: string; phone: string; email: string; postalCode: string;
    propertyType: string; isOwner: string; heatingSystem: string; installationType: string;
  },
  ctx: LeadContext = {},
) {
  return {
    first_name: v.firstName.trim(),
    last_name: v.lastName.trim(),
    email: v.email.trim(),
    phone: v.phone.trim(),
    postal_code: v.postalCode.trim(),
    property_type: v.propertyType,
    is_owner: v.isOwner === "oui",
    needs: [v.installationType],
    notes: `Chauffage actuel : ${v.heatingSystem}`,
    ...base(ctx),
  };
}
