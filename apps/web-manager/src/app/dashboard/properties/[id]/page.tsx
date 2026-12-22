import UiIcon from "@/components/ui-icon";
import Link from "next/link";
import { createRepositoryFromEnv } from "../../../api/shared";
import { getScopedPortfolioData } from "../../../../lib/operator-scope-portfolio";
import { requireDashboardSectionAccess } from "../../../../lib/dashboard-access";
import { getIndividualExperienceFeatures } from "../../../../lib/individual-experience";
import { getServerOperatorContext } from "../../../../lib/operator-context";
import PropertyDetailClient from "./property-detail-client";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function PropertyDetailPage({ params }: PageProps): Promise<React.ReactElement> {
  const { id } = await params;
  const { session } = await requireDashboardSectionAccess("operations");
  const operatorContext = await getServerOperatorContext(session);
  const features = getIndividualExperienceFeatures(operatorContext.experience);
  const repositoryResult = createRepositoryFromEnv();

  if (!repositoryResult.success) {
    return <div className="p-8 text-red-600">Erreur de connexion à la base de données.</div>;
  }

  const scoped = await getScopedPortfolioData(session);
  const propertyRecord = scoped.properties.find((item) => item.property.id === id);

  if (!propertyRecord) {
    return (
      <div className="p-8">
        <p className="text-gray-600">Propriété introuvable</p>
        <Link href="/dashboard/properties" className="hh-btn hh-btn-ghost hh-btn-back mt-4">
          <UiIcon name="arrow-left" /> Retour à mes biens
        </Link>
      </div>
    );
  }

  const ownerClients = await repositoryResult.data.listOwnerClients(session.organizationId);

  return (
    <PropertyDetailClient
      id={id}
      initialProperty={propertyRecord.property}
      initialOwnerClients={ownerClients}
      initialUnits={propertyRecord.units}
      showManagedPropertyMode={features.managedPropertyMode}
    />
  );
}
