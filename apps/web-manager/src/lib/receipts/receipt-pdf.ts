import { formatReceiptMoney } from "./receipt-labels";
import type { PaymentReceiptRecord, QuittanceRecord, ReceiptRecord } from "./receipt-model";

const WIN_ANSI: Record<string, string> = {
  À: "\\300",
  Á: "\\301",
  Â: "\\302",
  Ã: "\\303",
  Ä: "\\304",
  Ç: "\\307",
  È: "\\310",
  É: "\\311",
  Ê: "\\312",
  Ë: "\\313",
  Ì: "\\314",
  Í: "\\315",
  Î: "\\316",
  Ï: "\\317",
  Ò: "\\322",
  Ó: "\\323",
  Ô: "\\324",
  Ù: "\\331",
  Ú: "\\332",
  Û: "\\333",
  Ü: "\\334",
  à: "\\340",
  á: "\\341",
  â: "\\342",
  ã: "\\343",
  ä: "\\344",
  ç: "\\347",
  è: "\\350",
  é: "\\351",
  ê: "\\352",
  ë: "\\353",
  ì: "\\354",
  í: "\\355",
  î: "\\356",
  ï: "\\357",
  ò: "\\362",
  ó: "\\363",
  ô: "\\364",
  ù: "\\371",
  ú: "\\372",
  û: "\\373",
  ü: "\\374",
  "’": "'",
  "–": "-",
  "—": "-"
};

function escapePdfText(value: string): string {
  let output = "";
  for (const character of value) {
    if (character === "\\" || character === "(" || character === ")") {
      output += `\\${character}`;
      continue;
    }
    const mapped = WIN_ANSI[character];
    if (mapped) {
      output += mapped;
      continue;
    }
    const code = character.charCodeAt(0);
    output += code >= 32 && code <= 126 ? character : "?";
  }
  return output;
}

function buildContentStream(
  lines: Array<{ text: string; x: number; y: number; size: number; bold?: boolean }>
): string {
  const ops: string[] = ["BT"];
  for (const line of lines) {
    const font = line.bold ? "/F2" : "/F1";
    ops.push(`${font} ${line.size} Tf`);
    ops.push(`${line.x} ${line.y} Td`);
    ops.push(`(${escapePdfText(line.text)}) Tj`);
    ops.push(`${-line.x} ${-line.y} Td`);
  }
  ops.push("ET");
  return ops.join("\n");
}

function assemblePdf(contentStream: string): Buffer {
  const objects: string[] = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
  objects[3] =
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>";
  objects[4] = `<< /Length ${Buffer.byteLength(contentStream, "utf8")} >>\nstream\n${contentStream}\nendstream`;
  objects[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[6] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 1; i <= 6; i += 1) {
    offsets[i] = Buffer.byteLength(pdf, "utf8");
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += "xref\n0 7\n";
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= 6; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
}

function paymentLines(receipt: PaymentReceiptRecord, organizationName: string) {
  const lines = [
    { text: organizationName, x: 50, y: 790, size: 16, bold: true },
    { text: receipt.validity === "cancelled" ? "Reçu de paiement annulé" : "Reçu de paiement", x: 50, y: 762, size: 14, bold: true },
    { text: `Référence : ${receipt.reference}`, x: 50, y: 734, size: 11 },
    { text: `Locataire : ${receipt.tenantName}`, x: 50, y: 712, size: 11 },
    { text: `Bien / logement : ${receipt.propertyName} · ${receipt.unitLabel}`, x: 50, y: 692, size: 11 },
    { text: `Date de paiement : ${receipt.paidDate}`, x: 50, y: 672, size: 11 },
    { text: `Montant : ${formatReceiptMoney(receipt.amount, receipt.currencyCode)}`, x: 50, y: 652, size: 11 },
    { text: `Mode de paiement : ${receipt.paymentMethodLabel}`, x: 50, y: 632, size: 11 },
    { text: `Nature : ${receipt.paymentKindLabel}`, x: 50, y: 612, size: 11 },
    { text: `Affectation : ${receipt.allocationLabel}`, x: 50, y: 592, size: 11 }
  ];

  if (receipt.fx) {
    lines.push(
      { text: "Règlement multi-devises (FX historique)", x: 50, y: 560, size: 12, bold: true },
      {
        text: `${formatReceiptMoney(receipt.fx.originalAmount, receipt.fx.originalCurrencyCode)} @ ${receipt.fx.appliedRate} = ${formatReceiptMoney(receipt.fx.convertedAmount, receipt.fx.settlementCurrencyCode)}`,
        x: 50,
        y: 540,
        size: 11
      }
    );
  }

  if (receipt.validity === "cancelled") {
    lines.push({
      text: "Ce document n'est plus valable.",
      x: 50,
      y: 500,
      size: 11,
      bold: true
    });
  }

  return lines;
}

function quittanceLines(receipt: QuittanceRecord, organizationName: string) {
  const lines = [
    { text: organizationName, x: 50, y: 790, size: 16, bold: true },
    { text: receipt.validity === "cancelled" ? "Quittance de loyer annulée" : "Quittance de loyer", x: 50, y: 762, size: 14, bold: true },
    { text: `Référence : ${receipt.reference}`, x: 50, y: 734, size: 11 },
    { text: `Locataire : ${receipt.tenantName}`, x: 50, y: 712, size: 11 },
    { text: `Bien / logement : ${receipt.propertyName} · ${receipt.unitLabel}`, x: 50, y: 692, size: 11 },
    { text: `Facture : ${receipt.invoiceNumber}`, x: 50, y: 672, size: 11 },
    { text: `Période : ${receipt.period ?? "Facture ponctuelle"}`, x: 50, y: 652, size: 11 },
    { text: `Date de règlement : ${receipt.paidAt ?? "-"}`, x: 50, y: 632, size: 11 },
    { text: `Montant réglé : ${formatReceiptMoney(receipt.amount, receipt.currencyCode)}`, x: 50, y: 612, size: 11 }
  ];

  receipt.fxLines.forEach((line, index) => {
    lines.push({
      text: `FX : ${formatReceiptMoney(line.originalAmount, line.originalCurrencyCode)} @ ${line.appliedRate} = ${formatReceiptMoney(line.convertedAmount, line.settlementCurrencyCode)}`,
      x: 50,
      y: 580 - index * 18,
      size: 11
    });
  });

  return lines;
}

export function buildReceiptPdf(receipt: ReceiptRecord, organizationName: string): Buffer {
  const lines =
    receipt.kind === "payment"
      ? paymentLines(receipt, organizationName)
      : quittanceLines(receipt, organizationName);
  return assemblePdf(buildContentStream(lines));
}
