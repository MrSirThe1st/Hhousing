export const AS_OF = "2026-12-20";
export const SEED_PASSWORD = "DemoSeed123!";
export const OPERATING_ORG_ID = "org_nhood_operating_synthetic";
export const OPERATING_SUBSCRIPTION_ID = "sub_nhood_operating_synthetic";
export const PLATFORM_OPERATING_ORG_ID = "org_haraka_operating";
export const PLATFORM_PRINCIPAL_EMAIL = "admin@seed.demo";
export const RESELLER_PRINCIPAL_EMAIL = "marcilungambuyu+orbit-reseller@gmail.com";

export const ORGS = {
  gestion: {
    id: "uat_org_haraka_gestion",
    name: "Haraka Gestion Kinshasa",
    brandId: "brand_haraka",
    resellerId: null,
    orgKind: "customer",
    experience: "entreprise",
    city: "Kinshasa"
  },
  acacias: {
    id: "uat_org_haraka_acacias",
    name: "Villa Les Acacias",
    brandId: "brand_haraka",
    resellerId: null,
    orgKind: "customer",
    experience: "entreprise",
    city: "Kinshasa"
  },
  palmier: {
    id: "uat_org_orbit_palmier",
    name: "Orbit Client Palmier",
    brandId: "brand_orbit_synthetic",
    resellerId: "reseller_nhood_synthetic",
    orgKind: "customer",
    experience: "entreprise",
    city: "Kinshasa",
    packageId: "pkg_nhood_core_pilot",
    subscriptionId: "uat_sub_orbit_palmier"
  },
  operating: {
    id: OPERATING_ORG_ID,
    name: "Nhood Operating (Synthetic)",
    brandId: "brand_orbit_synthetic",
    resellerId: "reseller_nhood_synthetic",
    orgKind: "reseller_operating",
    experience: "entreprise",
    city: "Kinshasa"
  }
};

export const ACCOUNTS = [
  { email: "landlord1@seed.demo", fullName: "Patrick Mwamba", createIfMissing: true },
  { email: "landlord2@seed.demo", fullName: "Chantal Ilunga", createIfMissing: true },
  { email: "pm1@seed.demo", fullName: "Josué Kalala", createIfMissing: true },
  { email: "pm2@seed.demo", fullName: "Maintenance Gestion", createIfMissing: true },
  { email: "owner1@seed.demo", fullName: "Béatrice Horizon", createIfMissing: true },
  { email: "owner2@seed.demo", fullName: "Didier Acacias", createIfMissing: true },
  { email: "tenant1@seed.demo", fullName: "Aline Mwamba", createIfMissing: true },
  { email: "tenant2@seed.demo", fullName: "Boutique Kivu", createIfMissing: true },
  { email: "tenant3@seed.demo", fullName: "Josué Mbala", createIfMissing: true },
  { email: "uat.accountant@seed.demo", fullName: "Sylvie Comptable", createIfMissing: true },
  { email: "uat.leasing@seed.demo", fullName: "Marc Location", createIfMissing: true },
  { email: "uat.palmier.pm@seed.demo", fullName: "Nadine Palmier", createIfMissing: true },
  { email: "uat.owner.palmier@seed.demo", fullName: "Eric Palmier", createIfMissing: true },
  { email: "uat.owner.nhood@seed.demo", fullName: "Amina Nhood", createIfMissing: true },
  { email: "uat.tenant.palmier@seed.demo", fullName: "Grace Palmier", createIfMissing: true },
  { email: "marcilungambuyu+haraka-isolation@gmail.com", fullName: "Haraka Isolation", createIfMissing: false },
  { email: "marcilungambuyu+orbit-reseller@gmail.com", fullName: "Orbit Reseller", createIfMissing: false },
  { email: "reseller3@seed.demo", fullName: "Reseller Three", createIfMissing: true }
];

export const BYPASS_EMAILS = [
  "landlord1@seed.demo",
  "landlord2@seed.demo",
  "pm1@seed.demo",
  "pm2@seed.demo",
  "owner1@seed.demo",
  "owner2@seed.demo",
  "tenant1@seed.demo",
  "tenant2@seed.demo",
  "tenant3@seed.demo",
  "uat.accountant@seed.demo",
  "uat.leasing@seed.demo",
  "uat.palmier.pm@seed.demo",
  "uat.owner.palmier@seed.demo",
  "uat.owner.nhood@seed.demo",
  "uat.tenant.palmier@seed.demo",
  "reseller3@seed.demo",
  "marcilungambuyu+haraka-isolation@gmail.com",
  "marcilungambuyu+orbit-reseller@gmail.com",
  "marcilungambuyu+orbit-sibling@gmail.com"
];

function unit(id, number, rent, deposit, useClass, currency = "USD") {
  return { id, number, rent, deposit, useClass, currency };
}

export const PROPERTIES = [
  {
    id: "uat_prp_horizon",
    orgKey: "gestion",
    ownerId: "uat_own_horizon",
    ownerName: "Béatrice Horizon",
    name: "Résidence Horizon",
    address: "10 Avenue de la Justice, Gombe",
    city: "Kinshasa",
    propertyType: "multi_unit",
    useClass: "mixed_use",
    units: [
      unit("uat_unt_horizon_rdc01", "RDC-01", 1200, 2400, "retail"),
      unit("uat_unt_horizon_rdc02", "RDC-02", 1000, 2000, "retail"),
      unit("uat_unt_horizon_a1", "A1", 800, 1600, "residential"),
      unit("uat_unt_horizon_a2", "A2", 800, 1600, "residential"),
      unit("uat_unt_horizon_a3", "A3", 750, 1500, "residential"),
      unit("uat_unt_horizon_a4", "A4", 750, 1500, "residential"),
      unit("uat_unt_horizon_b1", "B1", 900, 1800, "residential"),
      unit("uat_unt_horizon_b2", "B2", 900, 1800, "residential"),
      unit("uat_unt_horizon_b3", "B3", 850, 1700, "residential"),
      unit("uat_unt_horizon_b4", "B4", 850, 1700, "residential")
    ]
  },
  {
    id: "uat_prp_acacias",
    orgKey: "acacias",
    ownerId: "uat_own_acacias",
    ownerName: "Didier Acacias",
    name: "Villa Les Acacias",
    address: "22 Avenue des Acacias, Ngaliema",
    city: "Kinshasa",
    propertyType: "single_unit",
    useClass: "residential",
    units: [unit("uat_unt_acacias_villa", "Villa", 1500, 3000, "residential")]
  },
  {
    id: "uat_prp_palmier",
    orgKey: "palmier",
    ownerId: "uat_own_palmier",
    ownerName: "Eric Palmier",
    name: "Résidence Palmier",
    address: "8 Avenue du Palmier, Limete",
    city: "Kinshasa",
    propertyType: "multi_unit",
    useClass: "residential",
    units: [
      unit("uat_unt_palmier_p1", "P1", 500, 1000, "residential"),
      unit("uat_unt_palmier_p2", "P2", 500, 1000, "residential"),
      unit("uat_unt_palmier_p3", "P3", 450, 900, "residential"),
      unit("uat_unt_palmier_p4", "P4", 450, 900, "residential"),
      unit("uat_unt_palmier_p5", "P5", 450, 900, "residential")
    ]
  },
  {
    id: "uat_prp_emeraude",
    orgKey: "operating",
    ownerId: "uat_own_nhood",
    ownerName: "Amina Nhood",
    name: "Immeuble Émeraude",
    address: "15 Boulevard du 30 Juin, Gombe",
    city: "Kinshasa",
    propertyType: "multi_unit",
    useClass: "residential",
    units: [
      unit("uat_unt_emeraude_e1", "E1", 400, 800, "residential", "USD"),
      unit("uat_unt_emeraude_e2", "E2", 880000, 1760000, "residential", "CDF"),
      unit("uat_unt_emeraude_e3", "E3", 400, 800, "residential", "USD"),
      unit("uat_unt_emeraude_e4", "E4", 350, 700, "residential", "USD"),
      unit("uat_unt_emeraude_e5", "E5", 400, 800, "residential", "USD"),
      unit("uat_unt_emeraude_e6", "E6", 400, 800, "residential", "USD")
    ]
  },
  {
    id: "uat_prp_bellevue",
    orgKey: "operating",
    ownerId: "uat_own_nhood",
    ownerName: "Amina Nhood",
    name: "Résidence Bellevue",
    address: "4 Avenue Bellevue, Gombe",
    city: "Kinshasa",
    propertyType: "multi_unit",
    useClass: "residential",
    units: [
      unit("uat_unt_bellevue_c1", "C1", 600, 1200, "residential"),
      unit("uat_unt_bellevue_c2", "C2", 600, 1200, "residential"),
      unit("uat_unt_bellevue_c3", "C3", 550, 1100, "residential"),
      unit("uat_unt_bellevue_c4", "C4", 550, 1100, "residential")
    ]
  }
];

export const LEASES = [
  lease("horizon_rdc02", "gestion", "uat_unt_horizon_rdc02", "Boutique Kivu", "tenant2@seed.demo", "2026-10-01", 1000, 2000, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
  lease("horizon_a1", "gestion", "uat_unt_horizon_a1", "Aline Mwamba", "tenant1@seed.demo", "2026-10-01", 800, 1600, "USD", months(["2026-10", "2026-11", "2026-12"], [])),
  lease("horizon_a2", "gestion", "uat_unt_horizon_a2", "Patrick Ilunga", null, "2026-10-01", 800, 1600, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
  lease("horizon_a3", "gestion", "uat_unt_horizon_a3", "Grâce Kabeya", null, "2026-10-01", 750, 1500, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
  lease("horizon_b1", "gestion", "uat_unt_horizon_b1", "Moïse Tshibangu", null, "2026-10-01", 900, 1800, "USD", months(["2026-10", "2026-11", "2026-12"], [])),
  lease("horizon_b3", "gestion", "uat_unt_horizon_b3", "Nadine Kasongo", null, "2026-10-01", 850, 1700, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
  lease("acacias", "acacias", "uat_unt_acacias_villa", "Josué Mbala", "tenant3@seed.demo", "2026-09-01", 1500, 3000, "USD", months(["2026-09", "2026-10", "2026-11"], ["2026-12"])),
  lease("palmier_p1", "palmier", "uat_unt_palmier_p1", "Pauline P1", null, "2026-10-01", 500, 1000, "USD", months([], ["2026-10", "2026-11", "2026-12"])),
  {
    ...lease("palmier_p2", "palmier", "uat_unt_palmier_p2", "Grace Palmier", "uat.tenant.palmier@seed.demo", "2026-10-01", 500, 1000, "USD", months([], ["2026-11", "2026-12"])),
    partials: [{ period: "2026-10", amount: 200 }]
  },
  {
    ...lease("palmier_p3", "palmier", "uat_unt_palmier_p3", "Hervé P3", null, "2026-10-01", 450, 900, "USD", months(["2026-10"], ["2026-12"])),
    partials: [{ period: "2026-11", amount: 150 }]
  },
  lease("palmier_p4", "palmier", "uat_unt_palmier_p4", "Jeanne P4", null, "2026-10-01", 450, 900, "USD", months(["2026-10", "2026-11", "2026-12"], [])),
  lease("emeraude_e1", "operating", "uat_unt_emeraude_e1", "Luc E1", null, "2026-10-01", 400, 800, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
  lease("emeraude_e2", "operating", "uat_unt_emeraude_e2", "Mado E2", null, "2026-10-01", 880000, 1760000, "CDF", months(["2026-10", "2026-11"], ["2026-12"])),
  {
    ...lease("emeraude_e3", "operating", "uat_unt_emeraude_e3", "Sarah E3", null, "2026-10-01", 400, 800, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
    unpaidFxReceipt: { amount: 450000, currency: "CDF", dueDate: "2026-12-05", period: "2026-12" }
  },
  lease("emeraude_e4", "operating", "uat_unt_emeraude_e4", "Yves E4", null, "2026-10-01", 350, 700, "USD", months(["2026-10", "2026-11", "2026-12"], [])),
  {
    ...lease("bellevue_c1", "operating", "uat_unt_bellevue_c1", "Inès C1", null, "2026-10-01", 600, 1200, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
    amend: { effectiveDate: "2026-11-01", monthlyRentAmount: 650, note: "Ajustement loyer novembre" }
  },
  {
    ...lease("bellevue_c2", "operating", "uat_unt_bellevue_c2", "Olivier C2", null, "2026-10-01", 600, 1200, "USD", months(["2026-10", "2026-11"], ["2026-12"])),
    plannedMoveOut: { departureEffectiveDate: "2027-01-15", leaseEndDate: "2027-01-15" }
  },
  {
    ...lease("bellevue_c3", "operating", "uat_unt_bellevue_c3", "Carine C3", null, "2026-10-01", 550, 1100, "USD", months(["2026-10", "2026-11"], [])),
    completedMoveOut: {
      departureEffectiveDate: "2026-11-30",
      leaseEndDate: "2026-11-30",
      retention: 300
    }
  }
];

export const EXPENSES = [
  { id: "uat_exp_horizon_gardien", orgKey: "gestion", propertyId: "uat_prp_horizon", title: "Gardiennage Horizon", category: "security", amount: 200, currency: "USD", date: "2026-11-08" },
  { id: "uat_exp_emeraude_gardien", orgKey: "operating", propertyId: "uat_prp_emeraude", title: "Gardiennage Émeraude", category: "security", amount: 150, currency: "USD", date: "2026-10-15" },
  { id: "uat_exp_emeraude_entretien", orgKey: "operating", propertyId: "uat_prp_emeraude", title: "Entretien Émeraude", category: "maintenance", amount: 460000, currency: "CDF", date: "2026-11-10" },
  { id: "uat_exp_emeraude_electricite", orgKey: "operating", propertyId: "uat_prp_emeraude", title: "Électricité Émeraude", category: "utilities", amount: 80, currency: "USD", date: "2026-12-05" }
];

export const RATES = [
  { id: "uat_er_emeraude_202609", effectiveDate: "2026-09-01", rate: 2200 },
  { id: "uat_er_emeraude_202611", effectiveDate: "2026-11-01", rate: 2300 },
  { id: "uat_er_emeraude_202612", effectiveDate: "2026-12-01", rate: 2250 }
];

export const EXPECTED = {
  gestion: { USD: { collected: 11900, receivable: 3400, deposits: 10200, expenses: 200 } },
  acacias: { USD: { collected: 4500, receivable: 1500, deposits: 3000, expenses: 0 } },
  palmier: { USD: { collected: 2150, receivable: 3550, deposits: 3800, expenses: 0 } },
  operating: {
    USD: { collected: 6200, receivable: 2050, deposits: 5000, expenses: 230 },
    CDF: { collected: 1760000, receivable: 880000, deposits: 1760000, expenses: 460000 }
  }
};

function months(paid, unpaid) {
  return { paid, unpaid, partials: [] };
}

function lease(key, orgKey, unitId, tenantName, tenantEmail, startDate, rent, deposit, currency, billing) {
  return {
    key,
    id: `uat_lease_${key}`,
    tenantId: `uat_ten_${key}`,
    orgKey,
    unitId,
    tenantName,
    tenantEmail,
    startDate,
    rent,
    deposit,
    currency,
    paidPeriods: billing.paid,
    unpaidPeriods: billing.unpaid,
    partials: billing.partials ?? []
  };
}
