import type { Organization } from "@hhousing/domain";
import { sanitizeBrandAccentColor } from "../invoices/invoice-document";
import { formatReceiptMoney } from "./receipt-labels";
import type { PaymentReceiptRecord, QuittanceRecord, ReceiptFxSnapshot, ReceiptRecord } from "./receipt-model";

function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function fxTable(lines: readonly ReceiptFxSnapshot[]): string {
  if (lines.length === 0) {
    return "";
  }

  return `<section style="margin-top:18px;">
    <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#374151;">Règlement multi-devises (FX historique)</p>
    <table>
      <thead>
        <tr>
          <th>Montant reçu</th>
          <th>Taux appliqué</th>
          <th>Montant converti</th>
        </tr>
      </thead>
      <tbody>
        ${lines
          .map(
            (line) => `<tr>
          <td>${escapeHtml(formatReceiptMoney(line.originalAmount, line.originalCurrencyCode))}</td>
          <td>${escapeHtml(String(line.appliedRate))}</td>
          <td>${escapeHtml(formatReceiptMoney(line.convertedAmount, line.settlementCurrencyCode))}</td>
        </tr>`
          )
          .join("")}
      </tbody>
    </table>
    <p style="margin:8px 0 0;color:#6b7280;font-size:12px;">Les montants, devises et taux historiques sont conservés tels qu'enregistrés lors du règlement.</p>
  </section>`;
}

function cancelledBanner(validity: ReceiptRecord["validity"], kind: ReceiptRecord["kind"]): string {
  if (validity !== "cancelled") {
    return "";
  }
  const label = kind === "payment" ? "Reçu annulé" : "Quittance annulée";
  return `<p style="margin:0 0 16px;padding:10px 12px;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;font-weight:700;">${label} — ce document n'est plus valable.</p>`;
}

function documentShell(input: {
  title: string;
  organization?: Organization | null;
  brandPrimaryColor?: string | null;
  body: string;
}): string {
  const companyName = input.organization?.name ?? "Votre organisation";
  const accent = sanitizeBrandAccentColor(input.brandPrimaryColor);
  const logoBlock = input.organization?.logoUrl
    ? `<img src="${escapeHtml(input.organization.logoUrl)}" alt="${escapeHtml(companyName)}" style="max-height:62px;max-width:220px;object-fit:contain;display:block;" />`
    : `<div style="font-size:26px;font-weight:700;letter-spacing:0.02em;color:${escapeHtml(accent)};">${escapeHtml(companyName)}</div>`;

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(input.title)}</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; background: #f3f4f6; color: #111827; font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif; padding: 28px; }
      .sheet { max-width: 980px; margin: 0 auto; background: #fff; border: 1px solid #d1d5db; padding: 34px; }
      h1 { font-size: 28px; font-weight: 600; margin: 0 0 26px; }
      table { width: 100%; border-collapse: collapse; margin-top: 6px; }
      thead tr { background: #2b2f38; }
      th { color: #fff; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; text-align: left; padding: 10px 12px; }
      td { border-bottom: 1px solid #d1d5db; padding: 12px; font-size: 13px; }
      .muted { margin: 0; color: #6b7280; font-size: 12px; line-height: 1.5; }
      @media print { body { background: #fff; padding: 0; } .sheet { border: 0; max-width: none; padding: 14mm; } }
    </style>
  </head>
  <body>
    <article class="sheet">
      <div style="display:flex;justify-content:space-between;gap:24px;align-items:flex-start;margin-bottom:18px;">
        <div>
          <p class="muted">${escapeHtml(companyName)}</p>
          ${input.organization?.address ? `<p class="muted">${escapeHtml(input.organization.address)}</p>` : ""}
          ${input.organization?.contactEmail ? `<p class="muted">${escapeHtml(input.organization.contactEmail)}</p>` : ""}
          ${input.organization?.contactPhone ? `<p class="muted">${escapeHtml(input.organization.contactPhone)}</p>` : ""}
        </div>
        <div>${logoBlock}</div>
      </div>
      ${input.body}
      ${input.organization?.emailSignature ? `<p class="muted" style="margin-top:32px;">${escapeHtml(input.organization.emailSignature)}</p>` : ""}
    </article>
  </body>
</html>`;
}

export function buildPaymentReceiptHtml(input: {
  receipt: PaymentReceiptRecord;
  organization?: Organization | null;
  brandPrimaryColor?: string | null;
}): string {
  const { receipt } = input;
  return documentShell({
    title: `Reçu ${receipt.reference}`,
    organization: input.organization,
    brandPrimaryColor: input.brandPrimaryColor,
    body: `
      ${cancelledBanner(receipt.validity, receipt.kind)}
      <h1>Reçu de paiement</h1>
      <p class="muted">Référence ${escapeHtml(receipt.reference)}</p>
      <table>
        <tbody>
          <tr><td>Locataire</td><td>${escapeHtml(receipt.tenantName)}</td></tr>
          <tr><td>Bien / logement</td><td>${escapeHtml(receipt.propertyName)} · ${escapeHtml(receipt.unitLabel)}</td></tr>
          <tr><td>Date de paiement</td><td>${escapeHtml(formatDate(receipt.paidDate))}</td></tr>
          <tr><td>Montant</td><td>${escapeHtml(formatReceiptMoney(receipt.amount, receipt.currencyCode))}</td></tr>
          <tr><td>Mode de paiement</td><td>${escapeHtml(receipt.paymentMethodLabel)}</td></tr>
          <tr><td>Nature</td><td>${escapeHtml(receipt.paymentKindLabel)}</td></tr>
          <tr><td>Affectation</td><td>${escapeHtml(receipt.allocationLabel)}</td></tr>
        </tbody>
      </table>
      ${fxTable(receipt.fx ? [receipt.fx] : [])}
    `
  });
}

export function buildQuittanceHtml(input: {
  receipt: QuittanceRecord;
  organization?: Organization | null;
  brandPrimaryColor?: string | null;
}): string {
  const { receipt } = input;
  return documentShell({
    title: `Quittance ${receipt.reference}`,
    organization: input.organization,
    brandPrimaryColor: input.brandPrimaryColor,
    body: `
      ${cancelledBanner(receipt.validity, receipt.kind)}
      <h1>Quittance de loyer</h1>
      <p class="muted">Référence ${escapeHtml(receipt.reference)}</p>
      <table>
        <tbody>
          <tr><td>Locataire</td><td>${escapeHtml(receipt.tenantName)}</td></tr>
          <tr><td>Bien / logement</td><td>${escapeHtml(receipt.propertyName)} · ${escapeHtml(receipt.unitLabel)}</td></tr>
          <tr><td>Facture</td><td>${escapeHtml(receipt.invoiceNumber)}</td></tr>
          <tr><td>Période</td><td>${escapeHtml(receipt.period ?? "Facture ponctuelle")}</td></tr>
          <tr><td>Date de règlement</td><td>${escapeHtml(receipt.paidAt ? formatDate(receipt.paidAt) : "—")}</td></tr>
          <tr><td>Montant réglé</td><td>${escapeHtml(formatReceiptMoney(receipt.amount, receipt.currencyCode))}</td></tr>
        </tbody>
      </table>
      ${fxTable(receipt.fxLines)}
    `
  });
}

export function buildReceiptHtml(input: {
  receipt: ReceiptRecord;
  organization?: Organization | null;
  brandPrimaryColor?: string | null;
}): string {
  return input.receipt.kind === "payment"
    ? buildPaymentReceiptHtml({ ...input, receipt: input.receipt })
    : buildQuittanceHtml({ ...input, receipt: input.receipt });
}

export function buildReceiptEmailHtml(input: {
  tenantName: string;
  organization?: Organization | null;
  title: string;
  reference: string;
  amountLabel: string;
  detailLabel: string;
  brandPrimaryColor?: string | null;
}): string {
  const orgName = input.organization?.name ?? "Votre organisation";
  const accent = sanitizeBrandAccentColor(input.brandPrimaryColor);
  return `
    <div style="font-family:Arial,sans-serif;max-width:760px;margin:0 auto;padding:24px;color:#0f172a;background:#f3f4f6;">
      <div style="background:#fff;border:1px solid #d1d5db;padding:20px;">
        <h1 style="margin:0 0 14px;font-size:28px;line-height:1.2;color:#111827;">${escapeHtml(input.title)}</h1>
        <p style="margin:0 0 10px;color:#374151;font-size:14px;">Bonjour ${escapeHtml(input.tenantName)}, ${escapeHtml(orgName)} vous transmet le document ${escapeHtml(input.reference)}.</p>
        <p style="margin:0 0 8px;font-size:14px;"><strong>${escapeHtml(input.amountLabel)}</strong></p>
        <p style="margin:0 0 14px;color:#475569;font-size:13px;">${escapeHtml(input.detailLabel)}</p>
        <p style="margin:0;color:${escapeHtml(accent)};font-size:13px;">Une version téléchargeable est jointe à cet email.</p>
      </div>
    </div>
  `;
}
