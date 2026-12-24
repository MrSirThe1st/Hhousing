import { tenantDownloads, unpublished } from "@/lib/tenant-app-links";

export function TenantDownloads() {
  const { apple, google, direct } = tenantDownloads();
  if (!apple && !google && !direct) return <p className="text-sm text-slate-600">{unpublished}</p>;
  return <>
    {apple && <a className="hh-btn hh-btn-outline" href={apple} rel="noreferrer" target="_blank">App Store</a>}
    {google && <a className="hh-btn hh-btn-outline" href={google} rel="noreferrer" target="_blank">Google Play</a>}
    {direct && !apple && !google && <a className="hh-btn hh-btn-primary" href={direct} rel="noreferrer" target="_blank">Télécharger Mon Espace</a>}
  </>;
}
