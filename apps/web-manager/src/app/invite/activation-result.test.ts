import { expect, it } from "vitest";
import { activationIssue, messages, passwordIssue, tenantLanguage } from "./activation-result";

async function activationError(response: Response) {
  const issue = await activationIssue(response);
  return issue && messages[issue][0];
}

it("validates both password fields before submission", () => {
  expect(passwordIssue("short", "short")).toBe("length");
  expect(passwordIssue("abcdefgh ", "abcdefgh ")).toBe("spaces");
  expect(passwordIssue("abcdefgh", "abcdefgi")).toBe("mismatch");
  expect(passwordIssue("abcdefgh", "abcdefgh")).toBeNull();
});

it("only accepts supported languages and localizes server failures", async () => {
  expect(tenantLanguage("en")).toBe("en");
  expect(tenantLanguage("fr")).toBe("fr");
  expect(tenantLanguage("en#token=anything")).toBeNull();
  const issue = await activationIssue(new Response(null, { status: 404 }));
  expect(issue && messages[issue][1]).toContain("new link");
});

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
