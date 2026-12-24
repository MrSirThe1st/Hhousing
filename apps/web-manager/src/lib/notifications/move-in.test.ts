import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthSession } from "@hhousing/api-contracts";
import { createTenantInvitation, type CreateTenantInvitationDeps } from "../../api/tenants/tenant-invitations";
import { communicateLease } from "./move-in";
import { releaseUrl, unpublished } from "../tenant-app-links";

const f = vi.hoisted(() => ({
  query: vi.fn(), createAuditLog: vi.fn(), email: vi.fn(), whatsapp: vi.fn(), document: vi.fn(),
  createTenantInvitation: vi.fn(), revokeActiveTenantInvitations: vi.fn(), getTenantById: vi.fn(),
  getLeaseById: vi.fn(), sumDepositLiabilityBalance: vi.fn()
}));
vi.mock("@hhousing/data-access", () => ({
  getSharedPoolFromEnv: () => f, createAuditLogRepositoryFromEnv: () => f
}));
vi.mock("../../api/organizations/permissions", () => ({ requirePermission: () => ({ success: true }) }));
vi.mock("../../app/api/shared", () => ({
  createTenantLeaseRepo: () => f, createTeamFunctionsRepo: () => ({}), createFinanceLedgerRepo: () => f,
  createDocumentRepo: () => ({ getDocumentById: () => ({
    attachmentType: "lease", attachmentId: "lease", documentType: "lease_agreement", fileUrl: "org/lease/lease/file.pdf"
  }) }),
  createRepositoryFromEnv: () => ({ success: true, data: {
    getOrganizationById: () => ({ name: "Agence", contactPhone: "123" }),
    getUnitById: () => ({ unitNumber: "A4", propertyId: "property" }),
    getPropertyById: () => ({ name: "Immeuble", address: "Avenue des Fleurs" })
  } })
}));
vi.mock("../email/resend", () => ({ sendManagedEmailFromEnv: f.email }));
vi.mock("../whatsapp/tenant-invitation", () => ({ createTenantInvitationWhatsAppSenderFromEnv: () => f.whatsapp }));
vi.mock("../storage/documents-storage", () => ({ createSignedStorageUrl: () => "https://example.org/signed" }));
vi.mock("./document-communication", () => ({ sendDocumentCommunication: f.document }));

const session = { userId: "op", role: "operator", organizationId: "org", memberships: [{ id: "m", organizationId: "org", status: "active", role: "operator" }] } as unknown as AuthSession;
const lease = { tenantId: "tenant", status: "active", startDate: "2026-10-21", paymentStartDate: "2026-11-01",
  monthlyRentAmount: 850, currencyCode: "USD", dueDayOfMonth: 2, depositAmount: 100, paymentFrequency: "quarterly" };
const tenant = { id: "tenant", organizationId: "org", authUserId: "user", fullName: "Marie <Test>",
  email: "tenant@example.org", phone: "+243812345678", whatsappNumber: "243812345678", whatsappOptIn: true };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NOTIFICATION_DEFAULT_CHANNELS", "email,whatsapp");
  vi.stubEnv("RESEND_API_KEY", "mock");
  vi.stubEnv("RESEND_FROM_EMAIL", "sender@example.org");
  vi.stubEnv("MOBILE_TENANT_INVITE_URL_BASE", "https://example.org/invite");
  vi.stubEnv("TENANT_INVITATION_RETRY_SECRET", "x".repeat(32));
  for (const key of ["NEXT_PUBLIC_TENANT_APP_STORE_URL", "NEXT_PUBLIC_TENANT_PLAY_STORE_URL",
    "NEXT_PUBLIC_TENANT_DOWNLOAD", "TENANT_APP_DOWNLOAD_URL"]) vi.stubEnv(key, "");
  const ids = new Set<string>();
  const history = new Map();
  let invitation: { id: string; token_hash: string } | null = null;
  f.createTenantInvitation.mockImplementation(input => { invitation = { id: input.id, token_hash: input.tokenHash }; return input; });
  f.createAuditLog.mockImplementation(async input => {
    if (ids.has(input.id)) throw new Error("duplicate");
    ids.add(input.id);
    if (input.actionKey.endsWith("_result")) history.set(input.metadata.channel, input);
  });
  f.query.mockImplementation(async (sql: string) => ({
    rows: sql.includes("tenant_invitations") ? invitation ? [invitation] : [] :
      sql.includes("distinct on") ? [...history.values()] : []
  }));
  f.getLeaseById.mockResolvedValue(lease);
  f.getTenantById.mockResolvedValue(tenant);
  f.sumDepositLiabilityBalance.mockResolvedValue({ liabilityBalance: 50 });
  f.document.mockResolvedValue([{ status: "sent" }]);
});
afterEach(() => vi.unstubAllEnvs());

describe("lease communication", () => {
  it("sends persisted terms, partial deposit and app guidance without issuing another token", async () => {
    expect((await communicateLease(session, "lease")).map(n => n.status)).toEqual(["sent", "sent"]);
    const body = f.email.mock.calls[0][0].body;
    for (const value of ["Marie &lt;Test&gt;", "Agence", "123", "A4", "Avenue des Fleurs", "21/10/2026",
      "850 USD", "trimestriel", "Garantie locative — 100 USD — partiellement réglée", unpublished]) expect(body).toContain(value);
    expect(f.createTenantInvitation).not.toHaveBeenCalled();
    expect(f.whatsapp.mock.calls[0][0].activationLink).toBe("");
  });
  it("reuses one secure link on failed-channel retry and refuses replay", async () => {
    f.getTenantById.mockResolvedValue({ ...tenant, authUserId: null });
    f.whatsapp.mockRejectedValueOnce(new Error("provider error"));
    const result = await communicateLease(session, "lease");
    expect(result.map(n => n.status)).toEqual(["sent", "failed"]);
    const retry = { channel: "whatsapp" as const, attempt: result[1].attempt! };
    await communicateLease(session, "lease", { retry });
    await communicateLease(session, "lease", { retry });
    expect(f.email).toHaveBeenCalledOnce();
    expect(f.whatsapp).toHaveBeenCalledTimes(2);
    const url = f.whatsapp.mock.calls[0][0].activationLink;
    expect(url).toMatch(/^https:\/\/example.org\/invite\?token=.+/);
    expect(f.email.mock.calls[0][0].body).toContain(url);
    expect(f.whatsapp.mock.calls[1][0].activationLink).toBe(url);
    expect(f.revokeActiveTenantInvitations).toHaveBeenCalledOnce();
    expect(JSON.stringify(f.createAuditLog.mock.calls)).not.toContain(url);
  });
  it("keeps drafts silent and suppresses concurrent duplicates", async () => {
    f.getLeaseById.mockResolvedValueOnce({ ...lease, status: "pending" });
    expect(await communicateLease(session, "lease")).toEqual([]);
    expect(f.email).not.toHaveBeenCalled();
    await Promise.all([communicateLease(session, "lease"), communicateLease(session, "lease")]);
    expect(f.email).toHaveBeenCalledOnce();
    expect(f.whatsapp).toHaveBeenCalledOnce();
  });
  it("respects consent, synthetic email exclusions and absent destinations", async () => {
    f.getTenantById.mockResolvedValue({ ...tenant, email: null, authUserId: null, whatsappOptIn: false });
    expect((await communicateLease(session, "lease")).map(n => n.status)).toEqual(["skipped", "skipped"]);
    expect(f.createTenantInvitation).not.toHaveBeenCalled();
    expect(f.whatsapp).not.toHaveBeenCalled();
    expect(releaseUrl("javascript:alert(1)")).toBeUndefined();
    expect(releaseUrl("https://example.org/app", "apple")).toBeUndefined();
    expect(releaseUrl("https://apps.apple.com/fr/app/test/id123", "apple")).toBeTruthy();
  });
  it("retries only the failed manual invitation channel with the original preview and link", async () => {
    f.getTenantById.mockResolvedValue({ ...tenant, authUserId: null });
    const repository = { ...f, getTenantInvitationPreviewByTokenHash: vi.fn().mockResolvedValue({
      organizationId: "org", invitationId: "tin", tenantEmail: tenant.email, tenantId: tenant.id
    }) };
    const deps = { repository, teamFunctionsRepository: {}, createId: () => "tin", inviteLinkBaseUrl: "https://example.org/invite",
      sendInvitationEmail: f.email, sendInvitationWhatsApp: f.whatsapp } as unknown as CreateTenantInvitationDeps;
    f.email.mockRejectedValueOnce(new Error("unavailable"));
    const request = { session, tenantId: tenant.id };
    const first = await createTenantInvitation(request, deps);
    if (!first.body.success) throw new Error(first.body.error);
    const failed = first.body.data.notifications[0] as { attempt?: string };
    expect(failed.attempt).toBeTruthy();
    f.query.mockResolvedValueOnce({ rows: [{ id: "audit" }] });
    const retry = { channel: "email" as const, invitationId: "tin", attempt: failed.attempt! };
    const second = await createTenantInvitation({ ...request, retry }, deps);
    expect(second.body.success).toBe(true);
    expect(f.email).toHaveBeenCalledTimes(2);
    expect(f.email.mock.calls[1][0].activationLink).toEqual(f.email.mock.calls[0][0].activationLink);
    expect(f.whatsapp).toHaveBeenCalledOnce();
    expect(f.createTenantInvitation).toHaveBeenCalledOnce();
  });
  it("does not infer consent from the database default or a stale confirmation", async () => {
    f.getTenantById.mockResolvedValue({ ...tenant, whatsappNumber: null });
    await communicateLease(session, "lease", { confirmedPhone: "+243899999999" });
    expect(f.whatsapp).not.toHaveBeenCalled();
    expect(f.email).toHaveBeenCalledOnce();
  });
  it("checks the current account state before retrying and never issues a token after activation", async () => {
    f.getTenantById.mockResolvedValueOnce({ ...tenant, authUserId: null });
    f.email.mockRejectedValueOnce(new Error("offline"));
    const [email] = await communicateLease(session, "lease");
    await communicateLease(session, "lease", { retry: { channel: "email", attempt: email.attempt! } });
    expect(f.email.mock.calls[1][0].body).toContain("identifiants habituels");
    expect(f.createTenantInvitation).toHaveBeenCalledOnce();
    expect(f.whatsapp).toHaveBeenCalledOnce();
  });
  it("does not issue an invitation on disabled channels or fabricate a successful send", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("NOTIFICATION_DEFAULT_CHANNELS", "email");
    f.getTenantById.mockResolvedValue({ ...tenant, authUserId: null });
    expect((await communicateLease(session, "lease")).map(n => n.status)).toEqual(["skipped", "skipped"]);
    expect(f.createTenantInvitation).not.toHaveBeenCalled();
  });
  it("sends a signed document through document communication once per channel", async () => {
    for (let i = 0; i < 2; i++) await communicateLease(session, "lease", { signedDocumentId: "doc" });
    expect(f.document).toHaveBeenCalledTimes(2);
    expect(f.email).not.toHaveBeenCalled();
    expect(f.createTenantInvitation).not.toHaveBeenCalled();
  });
});
