import { requireFinancePageAccess } from "../../../lib/require-finance-page-access";
import { getScopedPortfolioData } from "../../../lib/operator-scope-portfolio";
import { createInvoiceRepo, createPaymentRepo, createTenantLeaseRepo } from "../../api/shared";
import { loadReceiptCatalog } from "../../../lib/receipts/load-receipts";
import ReceiptManagementPanel from "../../../components/receipt-management-panel";
import ReadOnlyBanner from "../../../components/read-only-banner";

export default async function ReceiptsPage(): Promise<React.ReactElement> {
  const { session, access } = await requireFinancePageAccess();
  const scoped = await getScopedPortfolioData(session);
  const catalog = await loadReceiptCatalog({
    organizationId: session.organizationId,
    scoped,
    paymentRepository: createPaymentRepo(),
    invoiceRepository: createInvoiceRepo(),
    leaseRepository: createTenantLeaseRepo()
  });

  return (
    <>
      {!access.financesWritable && <ReadOnlyBanner />}
      <ReceiptManagementPanel
        paymentReceipts={catalog.paymentReceipts}
        quittances={catalog.quittances}
        writable={access.financesWritable}
      />
    </>
  );
}
