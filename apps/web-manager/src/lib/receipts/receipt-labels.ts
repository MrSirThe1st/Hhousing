import type { PaymentKind, PaymentMethod } from "@hhousing/domain";

export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  rent: "Loyer",
  deposit: "Garantie locative",
  prorated_rent: "Loyer au prorata",
  fee: "Frais",
  other: "Autre"
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Espèces",
  bank_transfer: "Virement",
  mobile_money: "Mobile money",
  card: "Carte",
  other: "Autre"
};

export function paymentKindLabel(kind: PaymentKind): string {
  return PAYMENT_KIND_LABELS[kind];
}

export function paymentMethodLabel(method: PaymentMethod | null): string {
  return method ? PAYMENT_METHOD_LABELS[method] : "Non renseigné";
}

export function formatReceiptMoney(amount: number, currencyCode: string): string {
  return `${amount.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} ${currencyCode}`;
}
