const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

function load(file, imports) {
  const path = resolve(__dirname, "..", file);
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }
  });
  const exports = {};
  new Function("require", "exports", outputText)((key) => imports[key], exports);
  return exports;
}

const api = load("src/lib/api-client.ts", {
  "@/i18n": { default: { t: key => key } },
  "./env": { env: { apiBaseUrl: "https://tenant.invalid" } },
  "./supabase": { supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "fixture" } } }) } } }
});

test("maintenance and login failures have localized error keys", async t => {
  const fetch = t.mock.method(global, "fetch", async () => new Response("Unavailable", { status: 503 }));
  const unavailable = await api.getWithAuth("/api/mobile/profile");
  assert.equal(unavailable.error, "errors.maintenanceBody");
  assert.equal(unavailable.code, "SERVICE_UNAVAILABLE");
  fetch.mock.mockImplementation(async () => Response.json({
    success: false, code: "UNAUTHORIZED", error: "Identifiants incorrects"
  }, { status: 401 }));
  const failed = await api.postWithoutAuth("/api/mobile/auth/login", {});
  assert.equal(failed.error, "auth.invalidCredentials");
});

test("raw server text, redirects and invitation URLs cannot leak in errors", async t => {
  const path = "/api/mobile/invitations/validate?token=private";
  const fetch = t.mock.method(global, "fetch", async () => new Response(path, {
    status: 500, headers: { location: path }
  }));
  assert.equal((await api.getWithoutAuth(path)).error, "errors.genericBody");
  fetch.mock.mockImplementation(async () => Response.json({
    success: false, code: "INTERNAL_ERROR", error: path
  }, { status: 500 }));
  assert.equal((await api.getWithoutAuth(path)).error, "errors.genericBody");
});

test("timeout aborts a pending write without replaying it", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const fetch = t.mock.method(global, "fetch", () => new Promise(() => {}));
  const request = api.postWithoutAuth("/api/mobile/auth/login", {});
  t.mock.timers.tick(20_000);
  const result = await request;
  assert.equal(result.code, "REQUEST_TIMEOUT");
  assert.equal(result.error, "errors.timeoutWrite");
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, true);
});

test("payment result ignores supplied amounts and accepts only the matching completed transaction", async () => {
  const env = { mobilePaymentsEnabled: false };
  const route = { transactionId: "reference", amount: "999", currencyCode: "USD" };
  let response;
  let state;
  const { default: screen } = load("app/payment-success.tsx", {
    "@/lib/env": { env },
    "expo-router": { useLocalSearchParams: () => route, useRouter: () => ({}), Redirect: "Redirect" },
    "react/jsx-runtime": { jsx: (type, props) => ({ type, props }) },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@/theme": { useTheme: () => ({}) },
    react: {
      useMemo: () => ({}),
      useState: () => [undefined, value => { state = value; }],
      useEffect: effect => effect()
    },
    "@/lib/api-client": { getWithAuth: async () => response },
    "@/components/universal-loading-state": { ScreenLoader: "Loader" },
    "@/components/app-button": { AppButton: "AppButton" }
  });
  assert.equal(screen().type, "Redirect");
  env.mobilePaymentsEnabled = true;
  const verified = screen();
  assert.deepEqual(verified.props, { transactionId: route.transactionId });
  const completed = { transactionId: route.transactionId, status: "completed", totalAmount: 100, currencyCode: "CDF" };
  for (const record of [{ ...completed, status: "submitted" }, { ...completed, transactionId: "other" }, completed]) {
    response = { success: true, data: record };
    assert.equal(verified.type(verified.props).type, "Loader");
    await Promise.resolve();
    assert.equal(state, record === completed ? completed : null);
  }
});

test("activation keeps the token in the fragment and carries the selected language on the configured host", () => {
  const { activationUrl, invitationToken } = load("src/lib/invitation.ts", {});
  for (const language of ["fr", "en"]) {
    const token = "mock +%&?/#=";
    const url = new URL(activationUrl("https://tenant.invalid/path", token, language));
    assert.equal(url.origin, "https://tenant.invalid");
    assert.equal(url.pathname, "/tenant/activate");
    assert.equal(url.search, "?lang=" + language);
    assert.equal(new URLSearchParams(url.hash.slice(1)).get("token"), token);
  }
  assert.equal(invitationToken(["unexpected"]), null);
  assert.equal(invitationToken("   "), null);
  assert.equal(invitationToken("x".repeat(2049)), null);
});

test("auth and recovery translations have matching keys", () => {
  const { auth: en } = require("../src/i18n/locales/en.json");
  const { auth: fr } = require("../src/i18n/locales/fr.json");
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort());
  for (const key of ["passwordRequirements", "activationOpenFailed", "openActivation", "checkingInvite", "showPassword", "hidePassword"]) {
    assert.ok(en[key] && fr[key]);
    assert.notEqual(en[key], fr[key]);
  }
});

test("keyboard insets account for headers, bottom tabs and already resized forms", () => {
  const { keyboardOverlap } = load("src/lib/keyboard-layout.ts", {});
  assert.equal(keyboardOverlap(80, 700, 520), 260);
  assert.equal(keyboardOverlap(80, 440, 520), 0);
  assert.equal(keyboardOverlap(80, 420, 520), 0);
  assert.equal(keyboardOverlap(80, 300, 50), 300);
});

test("focused fields scroll into reach and reserve room for an action where possible", () => {
  const { focusScrollDelta } = load("src/lib/keyboard-layout.ts", {});
  assert.equal(focusScrollDelta(40, 48, 220), 0);
  assert.equal(focusScrollDelta(-16, 44, 220), -28);
  assert.equal(focusScrollDelta(208, 44, 220), 112);
  assert.equal(focusScrollDelta(100, 160, 180), 88);
});
