import { afterEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  preview: vi.fn(),
  membership: vi.fn(),
  link: vi.fn(),
  use: vi.fn(),
  allowed: vi.fn()
}));

vi.mock("../../../../../api", async () => ({
  acceptTenantInvitation: (await import("../../../../../api/tenants/tenant-invitations")).acceptTenantInvitation
}));
vi.mock("../organization-access", () => ({ invitationOrganizationAvailable: mocks.allowed }));
vi.mock("../../../shared", () => ({
  parseJsonBody: (request: Request) => request.json(),
  jsonResponse: (status: number, body: unknown) => Response.json(body, { status }),
  createId: () => "mem-1",
  createAuthRepo: () => ({
    getMembershipByUserAndOrg: async () => null,
    createOrganizationMembership: mocks.membership
  }),
  createTenantLeaseRepo: () => ({
    getTenantInvitationPreviewByTokenHash: mocks.preview,
    linkTenantAuthUser: mocks.link,
    markTenantInvitationUsed: mocks.use
  })
}));

function setup() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://auth.example.com");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-key");
  mocks.preview.mockResolvedValue({
    invitationId: "invite-1", tenantId: "tenant-1", organizationId: "org-1",
    tenantEmail: "tenant@example.com", tenantPhone: null
  });
  mocks.allowed.mockResolvedValue(true);
  mocks.membership.mockResolvedValue({ id: "mem-1" });
  mocks.link.mockResolvedValue({ id: "tenant-1" });
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function activate() {
  return POST(new Request("https://www.harakaproperty.com/api/mobile/invitations/accept", {
    method: "POST", body: JSON.stringify({ token: "synthetic-invite", password: "synthetic-password" })
  }));
}

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("links the exact later-page account without a password write or following external links", async () => {
  const auth = setup()
    .mockResolvedValueOnce(Response.json({ users: [{ id: "other", email: null }] },
      { headers: { link: '<https://other.example.com>; rel="next"' } }))
    .mockResolvedValueOnce(Response.json({ users: [{ id: "existing", email: "TENANT@example.com" }] }));
  const response = await activate();
  expect(response.status).toBe(200);
  expect(auth.mock.calls.map(([url, opts]) => [url, opts.method])).toEqual([
    ["https://auth.example.com/auth/v1/admin/users?page=1&per_page=50", "GET"],
    ["https://auth.example.com/auth/v1/admin/users?page=2&per_page=50", "GET"]
  ]);
  expect(mocks.membership).toHaveBeenCalledWith(expect.objectContaining({
    role: "tenant", userId: "existing", organizationId: "org-1"
  }));
  expect(mocks.link).toHaveBeenCalledWith("tenant-1", "org-1", "existing", null);
  expect(mocks.use).toHaveBeenCalledWith("invite-1");
});

it.each(["created", "concurrent"])("handles a %s account", async mode => {
  const auth = setup().mockResolvedValueOnce(Response.json({ users: [] }));
  if (mode === "created") auth.mockResolvedValueOnce(Response.json({ id: "new" }));
  else auth.mockResolvedValueOnce(Response.json({ error_code: "email_exists" }, { status: 422 }))
    .mockResolvedValueOnce(Response.json({ users: [{ id: "new", email: "tenant@example.com" }] }));
  expect((await activate()).status).toBe(200);
  expect(auth.mock.calls[1][1]).toMatchObject({ method: "POST", redirect: "error" });
  expect(mocks.link).toHaveBeenCalledWith("tenant-1", "org-1", "new", null);
});

it.each(["unavailable", "repeated", "weak_password", "provider"])("fails safely on %s", async mode => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const auth = setup();
  if (mode === "repeated") {
    auth.mockImplementation(async () => Response.json({ users: [{ id: "other" }] },
      { headers: { link: '<https://auth.example.com>; rel="next"' } }));
  } else if (mode === "unavailable") auth.mockRejectedValueOnce(new Error("private detail"));
  else auth.mockResolvedValueOnce(Response.json({ users: [] }))
    .mockResolvedValueOnce(Response.json({ error_code: mode, message: "private detail" }, { status: 422 }));
  const response = await activate();
  expect(response.status).toBe(mode === "weak_password" ? 400 : 503);
  expect(await response.json()).toMatchObject({ success: false, error: expect.not.stringContaining("private detail") });
  expect(JSON.stringify(log.mock.calls)).not.toContain("private detail");
  expect(auth.mock.calls.length).toBeLessThanOrEqual(2);
  expect(mocks.membership).not.toHaveBeenCalled();
  expect(mocks.use).not.toHaveBeenCalled();
});
