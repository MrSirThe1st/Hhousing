import type { Invoice, LeaseCreditBalance, Organization } from "@hhousing/domain";
import type { LeaseWithTenantView } from "@hhousing/api-contracts";
import { createBrandResellerRepositoryFromEnv } from "@hhousing/data-access";
import { listInvoices, listLeases } from "../../../api";
import { createInvoiceRepo, createRepositoryFromEnv, createTeamFunctionsRepo, createTenantLeaseRepo } from "../../api/shared";
import { filterLeasesByScope, getScopedPortfolioData } from "../../../lib/operator-scope-portfolio";
import ReadOnlyBanner from "../../../components/read-only-banner";
import { requireFinancePageAccess } from "../../../lib/require-finance-page-access";
import InvoiceManagementPanel from "../../../components/invoice-management-panel";
export default async function InvoicesPage(): Promise<React.ReactElement> {
  const { session, access } = await requireFinancePageAccess();

  const teamFunctionsRepo = createTeamFunctionsRepo();
  const scopedPortfolio = await getScopedPortfolioData(session);

  const [invoicesResult, leasesResult, credits] = await Promise.all([
    listInvoices(
      {
        organizationId: session.organizationId,
        leaseId: null,
        status: null,
        emailStatus: null,
        year: null,
        session
      },
      {
        repository: createInvoiceRepo(),
        teamFunctionsRepository: teamFunctionsRepo
      }
    ),
    listLeases(
      {
        organizationId: session.organizationId,
        session
      },
      {
        repository: createTenantLeaseRepo(),
        teamFunctionsRepository: teamFunctionsRepo
      }
    ),
    createInvoiceRepo().listLeaseCreditBalances(session.organizationId)
  ]);

  const invoices: Invoice[] = invoicesResult.body.success
    ? invoicesResult.body.data.invoices.filter((invoice) => scopedPortfolio.leaseIds.has(invoice.leaseId))
    : [];
  const leases: LeaseWithTenantView[] = leasesResult.body.success
    ? filterLeasesByScope(leasesResult.body.data.leases, scopedPortfolio)
    : [];
  const scopedCredits: LeaseCreditBalance[] = credits.filter((credit) => scopedPortfolio.leaseIds.has(credit.leaseId));
  const repositoryResult = createRepositoryFromEnv();
  const organization: Organization | null = repositoryResult.success
    ? await repositoryResult.data.getOrganizationById(session.organizationId)
    : null;

  let brandPrimaryColor: string | null = null;
  if (organization?.brandId) {
    try {
      const brandRepo = createBrandResellerRepositoryFromEnv(process.env);
      const brand = await brandRepo.getBrandById(organization.brandId);
      brandPrimaryColor = brand?.primaryColor ?? null;
    } catch {
      brandPrimaryColor = null;
    }
  }

  return (
    <>
      {!access.financesWritable && <ReadOnlyBanner />}
      <div id="invoices-container">
        <InvoiceManagementPanel
          invoices={invoices}
          writable={access.financesWritable}
          properties={scopedPortfolio.properties.map(({ property, units }) => ({
            id: property.id,
            name: property.name,
            units: units.map(({ id, unitNumber }) => ({ id, label: unitNumber }))
          }))}
          leases={leases}
          credits={scopedCredits}
          organization={organization}
          brandPrimaryColor={brandPrimaryColor}
        />
      </div>
    </>
  );
}
