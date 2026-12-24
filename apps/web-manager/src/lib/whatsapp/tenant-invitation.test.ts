import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTenantInvitationWhatsAppSenderFromEnv } from "./tenant-invitation";

const mock = vi.hoisted(() => ({
  createMessage: vi.fn(), updateMessageStatus: vi.fn(), sendTemplateMessage: vi.fn()
}));
vi.mock("@hhousing/data-access", () => ({ createWhatsAppMessageRepositoryFromEnv: () => mock }));
vi.mock("./meta", () => ({ isWhatsAppConfigured: () => true, createWhatsAppClientFromEnv: () => mock }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("WHATSAPP_TENANT_INVITATION_TEMPLATE", "invite");
  vi.stubEnv("WHATSAPP_MOVE_IN_ACTIVATION_TEMPLATE", "activate");
  vi.stubEnv("WHATSAPP_MOVE_IN_TEMPLATE", "confirm");
  mock.createMessage.mockResolvedValue({ id: "m" });
  mock.updateMessageStatus.mockResolvedValue({});
  mock.sendTemplateMessage.mockResolvedValue({ externalMessageId: "accepted" });
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const input = { tenantFullName: "Alice", organizationName: "Agence", organizationId: "org", tenantId: "tenant",
  to: "243812345678", propertyLabel: "Résidence A", activationLink: "https://example.org/invite" };

it.each([
  [undefined, "invite", ["Alice", "Agence", input.activationLink]],
  [{ activation: true }, "activate", ["Alice", "Agence", input.propertyLabel, input.activationLink]],
  [{ activation: false }, "confirm", ["Alice", "Agence", input.propertyLabel]]
] as const)("preserves Meta parameter order for %j", async (mode, name, params) => {
  await createTenantInvitationWhatsAppSenderFromEnv(mode)!(input);
  expect(mock.sendTemplateMessage).toHaveBeenCalledWith(expect.objectContaining({
    templateName: name, components: [{ type: "body", parameters: params.map(text => ({ type: "text", text })) }]
  }));
});

it("does not retry an accepted message when the history update fails", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mock.updateMessageStatus.mockRejectedValueOnce(new Error("offline"));
  await expect(createTenantInvitationWhatsAppSenderFromEnv()!(input)).resolves.toBeUndefined();
  expect(mock.updateMessageStatus).toHaveBeenCalledOnce();
});
