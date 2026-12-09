import { requireDashboardSectionAccess } from "../../../lib/dashboard-access";
import { redirectIfV1FeatureDeferred } from "../../../lib/v1-deferred-feature-guard";

export default async function MaintenanceLayout({
  children
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  await requireDashboardSectionAccess("services");
  redirectIfV1FeatureDeferred("maintenance");
  return <>{children}</>;
}
