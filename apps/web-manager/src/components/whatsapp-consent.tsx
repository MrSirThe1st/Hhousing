import type { Tenant } from "@hhousing/domain";

export function WhatsAppConsent({ tenant, value, onChange }: {
  tenant: Tenant; value?: string; onChange: (phone?: string) => void
}) {
  if (!tenant.whatsappOptIn || tenant.whatsappNumber || !tenant.phone) return null;
  return <label className="mt-3 flex items-start gap-2 text-sm">
    <input type="checkbox" className="mt-1" checked={value === tenant.phone}
      onChange={e => onChange(e.target.checked ? tenant.phone ?? undefined : undefined)} />
    Je confirme que le locataire a accepté de recevoir les invitations et les informations du bail sur WhatsApp au {tenant.phone}.
  </label>;
}
