import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("Android App Links association", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("omits fingerprints until a verified Play signing value is configured", async () => {
    vi.stubEnv("ANDROID_APP_LINK_SHA256_FINGERPRINTS", "YOUR_PLAY_STORE_SHA256_FINGERPRINT");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("publishes only syntactically valid SHA-256 fingerprints", async () => {
    const fingerprint = Array.from({ length: 32 }, () => "AB").join(":");
    vi.stubEnv("ANDROID_APP_LINK_SHA256_FINGERPRINTS", `${fingerprint}, not-a-fingerprint`);
    const response = await GET();
    expect(await response.json()).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.hhousing.tenant",
          sha256_cert_fingerprints: [fingerprint]
        }
      }
    ]);
  });
});
