import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTenantInvitationEmailSenderFromEnv, sendRawHtmlEmailFromEnv } from "./resend";

const { getBrandById } = vi.hoisted(() => ({ getBrandById: vi.fn() }));
vi.mock("@hhousing/data-access", () => ({
  createBrandResellerRepositoryFromEnv: () => ({ getBrandById })
}));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  getBrandById.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("RESEND_API_KEY", "re_mock");
  vi.stubEnv("RESEND_FROM_EMAIL", "Haraka Property <billing@example.com>");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const recipient = "tenant@example.com";

function lastRequestSender() {
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock.mock.calls[0][0]).toBe("https://api.resend.com/emails");
  return JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).from;
}

describe("Resend transactional sender", () => {
  it.each([
    "billing@example.com",
    "Haraka Property <billing@example.com>",
    "Haraka Property billing@example.com"
  ])("normalizes the default configuration %s", async (sender) => {
    vi.stubEnv("RESEND_FROM_EMAIL", sender);
    await createTenantInvitationEmailSenderFromEnv()({
      to: recipient,
      tenantFullName: "Locataire test",
      activationLink: "https://example.com/invite"
    });
    expect(lastRequestSender()).toBe("Haraka Property <billing@example.com>");
  });

  it.each(["orbit@example.com", "Orbit Mail <orbit@example.com>"])(
    "uses the Orbit override %s with its resolved brand label",
    async (override) => {
      getBrandById.mockResolvedValue({
        displayName: "Orbit",
        resendFromName: "Orbit Property",
        resendFromEmail: override,
        primaryColor: "#0F766E"
      });
      await sendRawHtmlEmailFromEnv({
        to: recipient,
        subject: "Message test",
        html: "<p>Test</p>",
        organization: { id: "org_orbit", brandId: "brand_orbit_synthetic" } as Parameters<typeof sendRawHtmlEmailFromEnv>[0]["organization"]
      });
      expect(getBrandById).toHaveBeenCalledWith("brand_orbit_synthetic");
      expect(lastRequestSender()).toBe("Orbit Property <orbit@example.com>");
    }
  );

  it("rejects multiple mailboxes before any provider request", async () => {
    vi.stubEnv("RESEND_FROM_EMAIL", "first@example.com, second@example.com");
    await expect(sendRawHtmlEmailFromEnv({ to: recipient, subject: "Test", html: "<p>Test</p>" }))
      .rejects.toThrow("RESEND_INVALID_FROM_ADDRESS");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
