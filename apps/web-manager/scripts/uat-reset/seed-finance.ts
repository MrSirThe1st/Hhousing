// @ts-nocheck
import type { Pool } from "pg";
import {
  allocatePaymentToInvoiceOnClient,
  createPostgresExchangeRateRepository,
  createPostgresFinanceLedgerRepository,
  createPostgresInvoiceRepository,
  createPostgresPaymentRepository,
  createPostgresTenantLeaseRepository
} from "@hhousing/data-access";
import { buildPeriodInvoiceDraft, resolveMonthlyRentForPeriod } from "@hhousing/domain";
import {
  createExpenseWithLedger,
  createPaymentWithLedger,
  markPaymentPaidWithLedger,
  paymentChargePeriod
} from "../../src/api/finance/finance-write-transaction.ts";
import { createLeaseMoveOut } from "../../src/api/leases/move-out.ts";
import { EXPENSES, LEASES, ORGS, RATES } from "./dataset.mjs";

type SeedUserMap = Record<string, string>;

let ledgerSeq = 1;
function nextLedgerId() {
  const id = `fle_uat_${String(ledgerSeq).padStart(4, "0")}`;
  ledgerSeq += 1;
  return id;
}

function dueDateFor(period: string) {
  // Match issued invoices and the UAT due day. Day-1 due dates also shift
  // calendar month when node-pg DATE values are mapped through local time.
  return `${period}-05`;
}

function paidDateFor(period: string, startDate: string) {
  return period === startDate.slice(0, 7) ? startDate : `${period}-04`;
}

function rentForPeriod(lease: (typeof LEASES)[number], period: string) {
  if (lease.amend && period >= lease.amend.effectiveDate.slice(0, 7)) {
    return lease.amend.monthlyRentAmount;
  }
  return lease.rent;
}

async function issuePeriodInvoice(
  invoices: ReturnType<typeof createPostgresInvoiceRepository>,
  leaseRepo: ReturnType<typeof createPostgresTenantLeaseRepository>,
  lease: (typeof LEASES)[number],
  organizationId: string,
  period: string,
  createdByUserId: string
) {
  const record = await leaseRepo.getLeaseById(lease.id, organizationId);
  if (!record) throw new Error(`Lease ${lease.id} missing`);
  const terms = await leaseRepo.listLeaseEconomicTerms(lease.id, organizationId);
  const monthlyRent = resolveMonthlyRentForPeriod({
    period,
    fallbackMonthlyRent: record.monthlyRentAmount,
    terms
  });
  const templates = await leaseRepo.listLeaseChargeTemplates(lease.id, organizationId);
  const draft = buildPeriodInvoiceDraft({
    monthlyRent,
    currencyCode: record.currencyCode,
    dueDay: record.dueDayOfMonth,
    period,
    chargeTemplates: templates
  });
  return invoices.issueInvoice({
    organizationId,
    leaseId: lease.id,
    period,
    issueDate: `${period}-01`,
    dueDate: draft.dueDate,
    currencyCode: draft.currencyCode,
    totalAmount: draft.totalAmount,
    lines: draft.lines,
    createLedgerPublicId: nextLedgerId,
    createdByUserId
  });
}

async function createChargePayment(input: {
  id: string;
  organizationId: string;
  leaseId: string;
  tenantId: string;
  amount: number;
  currencyCode: string;
  dueDate: string;
  paymentKind: "rent" | "deposit" | "other";
  note: string;
  createdByUserId: string;
}) {
  return createPaymentWithLedger({
    paymentInput: {
      id: input.id,
      organizationId: input.organizationId,
      leaseId: input.leaseId,
      tenantId: input.tenantId,
      amount: input.amount,
      currencyCode: input.currencyCode,
      dueDate: input.dueDate,
      note: input.note,
      paymentKind: input.paymentKind,
      billingFrequency: input.paymentKind === "deposit" ? "one_time" : "monthly",
      sourceLeaseChargeTemplateId: null,
      isInitialCharge: input.paymentKind !== "other"
    },
    createLedgerPublicId: nextLedgerId,
    createdByUserId: input.createdByUserId
  });
}

async function stampRentChargePeriod(pool: Pool, paymentId: string, period: string) {
  await pool.query(
    `update payments set charge_period = $2 where id = $1 and payment_kind = 'rent'`,
    [paymentId, period]
  );
}

async function markPaid(input: {
  paymentId: string;
  organizationId: string;
  paidDate: string;
  createdByUserId: string;
  period?: string;
}) {
  return markPaymentPaidWithLedger({
    markPaidInput: {
      paymentId: input.paymentId,
      organizationId: input.organizationId,
      paidDate: input.paidDate
    },
    createLedgerPublicId: nextLedgerId,
    createdByUserId: input.createdByUserId,
    afterPaidBeforeLedger: async (client, paidPayment) => {
      if (paidPayment.paymentKind === "deposit") {
        return { settlementOverride: null };
      }
      const allocated = await allocatePaymentToInvoiceOnClient(client, {
        organizationId: paidPayment.organizationId,
        paymentId: paidPayment.id,
        leaseId: paidPayment.leaseId,
        tenantId: paidPayment.tenantId,
        amount: paidPayment.amount,
        currencyCode: paidPayment.currencyCode,
        dueDate: paidPayment.dueDate,
        paidDate: paidPayment.paidDate ?? input.paidDate,
        period: input.period ?? paymentChargePeriod(paidPayment),
        exchangeRateId: null,
        rateSelectedByUserId: null
      });
      if (!allocated.unmatched && allocated.fx) {
        return {
          settlementOverride: {
            amount: allocated.fx.convertedAmount,
            currencyCode: allocated.fx.settlementCurrencyCode
          }
        };
      }
      return { settlementOverride: null };
    }
  });
}

export async function seedFinance(pool: Pool, users: SeedUserMap) {
  const leaseRepo = createPostgresTenantLeaseRepository(pool);
  const invoices = createPostgresInvoiceRepository(pool);
  const payments = createPostgresPaymentRepository(pool);
  const rates = createPostgresExchangeRateRepository(pool);
  const actorByOrg: Record<string, string> = {
    gestion: users["landlord1@seed.demo"],
    acacias: users["landlord2@seed.demo"],
    palmier: users["uat.palmier.pm@seed.demo"],
    operating: users["marcilungambuyu+orbit-reseller@gmail.com"]
  };

  let phoneSeq = 1;
  for (const lease of LEASES) {
    const organizationId = ORGS[lease.orgKey as keyof typeof ORGS].id;
    const actor = actorByOrg[lease.orgKey];
    const authUserId = lease.tenantEmail ? users[lease.tenantEmail] ?? null : null;
    await leaseRepo.createTenant({
      id: lease.tenantId,
      organizationId,
      authUserId,
      fullName: lease.tenantName,
      email: lease.tenantEmail,
      phone: `+24381${String(1000000 + phoneSeq).slice(-7)}`,
      dateOfBirth: null,
      photoUrl: null,
      employmentStatus: null,
      jobTitle: null,
      monthlyIncome: null,
      numberOfOccupants: null
    });
    phoneSeq += 1;
    if (authUserId) {
      await pool.query(
        `insert into organization_memberships (
           id, organization_id, user_id, role, status, can_own_properties
         ) values ($1,$2,$3,'tenant','active', false)`,
        [`uat_mem_${lease.key}_tenant`, organizationId, authUserId]
      );
    }

    await leaseRepo.createLease({
      id: lease.id,
      organizationId,
      unitId: lease.unitId,
      tenantId: lease.tenantId,
      startDate: lease.startDate,
      endDate: null,
      monthlyRentAmount: lease.rent,
      currencyCode: lease.currency,
      termType: "month_to_month",
      fixedTermMonths: null,
      autoRenewToMonthly: false,
      paymentFrequency: "monthly",
      paymentStartDate: lease.startDate,
      dueDayOfMonth: 5,
      depositAmount: lease.deposit,
      moveInMode: "standard",
      depositSettledExternally: false,
      depositSettledNote: null,
      status: "active",
      signedAt: lease.startDate,
      signingMethod: "physical",
      charges: [
        {
          id: `uat_chg_${lease.key}_deposit`,
          organizationId,
          label: "Garantie locative",
          chargeType: "deposit",
          amount: lease.deposit,
          currencyCode: lease.currency,
          frequency: "one_time",
          startDate: lease.startDate,
          endDate: null
        }
      ]
    });

    const depositPaymentId = `uat_pay_${lease.key}_deposit`;
    await createChargePayment({
      id: depositPaymentId,
      organizationId,
      leaseId: lease.id,
      tenantId: lease.tenantId,
      amount: lease.deposit,
      currencyCode: lease.currency,
      dueDate: lease.startDate,
      paymentKind: "deposit",
      note: "Garantie locative",
      createdByUserId: actor
    });
    await markPaid({
      paymentId: depositPaymentId,
      organizationId,
      paidDate: lease.startDate,
      createdByUserId: actor
    });

    const periods = [...lease.paidPeriods, ...lease.unpaidPeriods, ...lease.partials.map((item) => item.period)]
      .filter((period, index, all) => all.indexOf(period) === index)
      .sort();

    for (const period of periods) {
      if (lease.amend && period === "2026-11") {
        await leaseRepo.amendLeaseEconomics({
          id: "uat_let_bellevue_c1",
          organizationId,
          leaseId: lease.id,
          effectiveDate: lease.amend.effectiveDate,
          monthlyRentAmount: lease.amend.monthlyRentAmount,
          note: lease.amend.note,
          createdByUserId: actor
        });
      }

      const rent = rentForPeriod(lease, period);
      const dueDate = dueDateFor(period);
      const isFirst = period === lease.startDate.slice(0, 7);
      const partial = lease.partials.find((item) => item.period === period);
      const collected = lease.paidPeriods.includes(period);

      if (isFirst && !partial) {
        await createChargePayment({
          id: `uat_pay_${lease.key}_rent_${period}`,
          organizationId,
          leaseId: lease.id,
          tenantId: lease.tenantId,
          amount: rent,
          currencyCode: lease.currency,
          dueDate,
          paymentKind: "rent",
          note: `Loyer ${period}`,
          createdByUserId: actor
        });
        await stampRentChargePeriod(pool, `uat_pay_${lease.key}_rent_${period}`, period);
      }

      await issuePeriodInvoice(invoices, leaseRepo, lease, organizationId, period, actor);

      if (!isFirst || partial) {
        const amount = partial ? partial.amount : rent;
        await createChargePayment({
          id: `uat_pay_${lease.key}_rent_${period}`,
          organizationId,
          leaseId: lease.id,
          tenantId: lease.tenantId,
          amount,
          currencyCode: lease.currency,
          dueDate,
          paymentKind: "rent",
          note: partial ? `Paiement partiel ${period}` : `Loyer ${period}`,
          createdByUserId: actor
        });
        await stampRentChargePeriod(pool, `uat_pay_${lease.key}_rent_${period}`, period);
      }

      if (collected || partial) {
        await markPaid({
          paymentId: `uat_pay_${lease.key}_rent_${period}`,
          organizationId,
          paidDate: paidDateFor(period, lease.startDate),
          createdByUserId: actor,
          period
        });
      }
    }

    if (lease.unpaidFxReceipt) {
      await createChargePayment({
        id: `uat_pay_${lease.key}_fx_cdf`,
        organizationId,
        leaseId: lease.id,
        tenantId: lease.tenantId,
        amount: lease.unpaidFxReceipt.amount,
        currencyCode: lease.unpaidFxReceipt.currency,
        dueDate: lease.unpaidFxReceipt.dueDate,
        paymentKind: "other",
        note: "Encaissement CDF en attente contre facture USD",
        createdByUserId: actor
      });
    }

    if (lease.plannedMoveOut || lease.completedMoveOut) {
      const view = await leaseRepo.getLeaseById(lease.id, organizationId);
      if (!view) throw new Error(`Lease ${lease.id} missing before move-out`);
      const move = lease.completedMoveOut ?? lease.plannedMoveOut;
      if (!move) continue;
      const retention = lease.completedMoveOut?.retention ?? 0;
      await createLeaseMoveOut(
        view,
        {
          departureEffectiveDate: move.departureEffectiveDate,
          leaseEndDate: move.leaseEndDate,
          endedBy: "tenant",
          reasonCode: "end_of_lease",
          reasonNote: null,
          depositHeldAmount: lease.deposit,
          depositAmountOverridden: false,
          depositDisposition: retention > 0 ? "partial_retention" : "full_refund",
          depositRetentionAmount: retention,
          depositRetentionReasonCode: retention > 0 ? "cleaning" : null,
          depositRetentionNote: retention > 0 ? "Retenue nettoyage" : null,
          currencyCode: lease.currency
        },
        actor,
        null,
        leaseRepo,
        (prefix) => (prefix === "mvo" ? `uat_mvo_${lease.key}` : `${prefix}_${lease.key}`),
        {
          ledger: createPostgresFinanceLedgerRepository(pool),
          createLedgerPublicId: nextLedgerId,
          createdByUserId: actor
        }
      );
    }
  }

  for (const rate of RATES) {
    await rates.append({
      id: rate.id,
      organizationId: ORGS.operating.id,
      baseCurrency: "USD",
      quoteCurrency: "CDF",
      rate: String(rate.rate),
      effectiveDate: rate.effectiveDate,
      createdByUserId: actorByOrg.operating
    });
  }

  for (const expense of EXPENSES) {
    await createExpenseWithLedger({
      expenseInput: {
        id: expense.id,
        organizationId: ORGS[expense.orgKey as keyof typeof ORGS].id,
        propertyId: expense.propertyId,
        unitId: null,
        title: expense.title,
        category: expense.category,
        vendorName: null,
        payeeName: null,
        amount: expense.amount,
        currencyCode: expense.currency,
        expenseDate: expense.date,
        note: null
      },
      createLedgerPublicId: nextLedgerId,
      createdByUserId: actorByOrg[expense.orgKey]
    });
  }

  await pool.query(
    `insert into maintenance_requests (
       id, organization_id, unit_id, tenant_id, title, description, priority, status
     ) values (
       'uat_mnt_horizon_b3', $1, 'uat_unt_horizon_b3', 'uat_ten_horizon_b3',
       'Fuite salle de bain', 'Fuite sous le lavabo de l''appartement B3.', 'high', 'open'
     )`,
    [ORGS.gestion.id]
  );

  for (const org of Object.values(ORGS)) {
    await payments.updateOverduePayments(org.id);
  }
}
