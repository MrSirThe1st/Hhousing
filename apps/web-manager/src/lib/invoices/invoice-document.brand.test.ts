import { describe, expect, it } from "vitest";
import type { Invoice, Organization } from "@hhousing/domain";
import {
  buildInvoiceDocumentContext,
  buildInvoiceDocumentHtml,
  sanitizeBrandAccentColor
} from "./invoice-document";

const invoice: Invoice = {
  id: "inv_1",
  organizationId: "org_1",
  leaseId: "lease_1",
  tenantId: "tenant_1",
  propertyId: "property_1",
  unitId: "unit_1",
  invoiceYear: 2026,
  invoiceSequence: 1,
  invoiceNumber: "FAC-001",
  invoiceType: "monthly",
  period: "2026-01",
  issueDate: "2026-01-01",
  dueDate: "2026-01-15",
  currencyCode: "USD",
  totalAmount: 100,
  amountPaid: 0,
  status: "issued",
  paidAt: null,
  emailStatus: "not_sent",
  emailSentCount: 0,
  lastEmailedAtIso: null,
  lastEmailError: null,
  voidReason: null,
  voidedAtIso: null,
  sourcePaymentId: null,
  createdAtIso: "2026-01-01T00:00:00.000Z"
};

const organization: Organization = {
  id: "org_1",
  name: "Immeuble Demo",
  platformExperience: "entreprise",
  logoUrl: null,
  contactEmail: null,
  contactPhone: null,
  contactWhatsapp: null,
  websiteUrl: null,
  address: null,
  emailSignature: null,
  status: "active",
  createdAtIso: "2026-01-01T00:00:00.000Z",
  brandId: "brand_orbit_synthetic"
};

describe("invoice document brand accent", () => {
  it("sanitizes hex accents and rejects unsafe values", () => {
    expect(sanitizeBrandAccentColor("#0F766E")).toBe("#0F766E");
    expect(sanitizeBrandAccentColor("#abc")).toBe("#abc");
    expect(sanitizeBrandAccentColor("red")).toBe("#2b36f5");
    expect(sanitizeBrandAccentColor("url(x)")).toBe("#2b36f5");
  });

  it("applies org brand primary color to CSS variables", () => {
    const html = buildInvoiceDocumentHtml(
      buildInvoiceDocumentContext({
        invoice,
        organization,
        tenantName: "Locataire Demo",
        formatDate: (value) => value,
        brandPrimaryColor: "#0F766E"
      })
    );

    expect(html).toContain("--brand: #0F766E");
    expect(html).toContain("--brand-soft: #0F766E");
    expect(html).toContain("Immeuble Demo");
    expect(html).toContain("Facture");
    expect(html).toContain("Facturé à");
    expect(html).not.toContain("Bill To");
    expect(html).not.toContain(">Invoice<");
  });
});
