import { tenantDownloads, unpublished } from "@/lib/tenant-app-links";

export function TenantDownloads({ language = "fr", secondary = false }: { language?: "fr" | "en"; secondary?: boolean }) {
  const { apple, google, direct } = tenantDownloads();
  if (!apple && !google && !direct) return secondary ? null : <p className="text-sm text-slate-600">{unpublished}</p>;
  return <>
    {apple && <a className="hh-btn hh-btn-outline" href={apple} rel="noreferrer" target="_blank">App Store</a>}
    {google && <a className="hh-btn hh-btn-outline" href={google} rel="noreferrer" target="_blank">Google Play</a>}
    {direct && !apple && !google && <a className={secondary ? "hh-btn hh-btn-outline" : "hh-btn hh-btn-primary"} href={direct} rel="noreferrer" target="_blank">{language === "en" ? "Download Mon Espace" : "Télécharger Mon Espace"}</a>}
  </>;
}
