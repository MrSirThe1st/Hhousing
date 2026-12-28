import { expect, it } from "vitest";
import { activationError } from "./activation-result";

it("requires a successful HTTP and API response", async () => {
  expect(await activationError(Response.json({ success: true }))).toBeNull();
  expect(await activationError(new Response("<html>upstream</html>", { status: 500 }))).toContain("temporairement");
  expect(await activationError(new Response("invalid"))).toContain("temporairement");
});

it.each([
  [404, "nouveau lien"], [409, "habituel"], [429, "Patientez"], [400, "8 caractères"], [503, "temporairement"]
] as const)("gives safe guidance for HTTP %i", async (status, hint) => {
  const message = await activationError(Response.json({
    success: false, code: "VALIDATION_ERROR", error: "internal detail"
  }, { status }));
  expect(message).toContain(hint);
  expect(message).not.toContain("internal detail");
});
