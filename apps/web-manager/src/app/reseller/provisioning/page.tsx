import { redirect } from "next/navigation";

export default function ResellerProvisioningRedirectPage(): never {
  redirect("/reseller/clients");
}
