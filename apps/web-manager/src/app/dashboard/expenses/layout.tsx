import { redirectIfV1FeatureDeferred } from "../../../lib/v1-deferred-feature-guard";

export default async function ExpensesLayout({
  children
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  redirectIfV1FeatureDeferred("expenses");
  return <>{children}</>;
}
