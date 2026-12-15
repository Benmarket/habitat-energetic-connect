import { describe, expect, it } from "vitest";
import {
  buildPartnerConfirmationContent,
  validPartnerConfirmationKey,
} from "../../supabase/functions/_shared/partner-confirmation-security";
import { createFormConfirmationKey } from "@/lib/formConfirmationKey";

describe("partner confirmation capability", () => {
  it("accepts only a 256-bit hexadecimal key", () => {
    expect(validPartnerConfirmationKey("a".repeat(64))).toBe(true);
    for (const value of [null, undefined, "", "short", "A".repeat(64), `${"a".repeat(63)}g`, 42]) {
      expect(validPartnerConfirmationKey(value)).toBe(false);
    }
  });

  it("creates a raw key and a different stored hash", async () => {
    const first = await createFormConfirmationKey();
    const second = await createFormConfirmationKey();
    expect(first.key).toMatch(/^[0-9a-f]{64}$/);
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.hash).not.toBe(first.key);
    expect(second.key).not.toBe(first.key);
  });
});

describe("partner confirmation content", () => {
  it("uses the stored recipient and rebuilds the recap from stored fields", () => {
    const result = buildPartnerConfirmationContent({
      prenom: "Ada",
      nom: "Martin",
      email: "ADA@EXAMPLE.COM",
      telephone: "0600000000",
      raison_sociale: "Entreprise test",
      zone_intervention: "Corse",
      types_travaux: ["Isolation", "Pompe à chaleur"],
      email_substitute: "other@example.com",
      requestSummary: "Texte arbitraire refusé",
    }, "votre candidature partenaire");

    expect(result).toEqual({
      recipientEmail: "ada@example.com",
      templateData: {
        firstName: "Ada",
        lastName: "Martin",
        phone: "0600000000",
        email: "ada@example.com",
        formLabel: "votre candidature partenaire",
        requestSummary: "Entreprise test • Corse • Isolation, Pompe à chaleur",
      },
    });
  });

  it("refuses a submission without a valid stored recipient", () => {
    expect(buildPartnerConfirmationContent({ email: "not-an-email" }, "Candidature")).toBeNull();
    expect(buildPartnerConfirmationContent(null, "Candidature")).toBeNull();
  });
});
