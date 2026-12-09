import { redirectIfV1FeatureDeferred } from "../../../lib/v1-deferred-feature-guard";

export default async function ReportsLayout({
  children
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  redirectIfV1FeatureDeferred("reports");
  return <>{children}</>;
}
