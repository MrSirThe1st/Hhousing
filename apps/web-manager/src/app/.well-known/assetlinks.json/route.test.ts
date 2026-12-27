import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("Android App Links association", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults to the Play app signing certificate", async () => {
    vi.stubEnv("ANDROID_APP_LINK_SHA256_FINGERPRINTS", undefined);
    expect(await (await GET()).json()).toMatchObject([{
      target: {
        package_name: "com.hhousing.tenant",
        sha256_cert_fingerprints: ["F9:0A:E0:7D:4A:8D:CC:DA:19:90:1E:46:50:63:2C:3B:7F:A0:C8:D5:31:C8:5A:B3:14:CF:E6:41:39:51:C6:FF"]
      }
    }]);
  });

  it("fails closed for an invalid override", async () => {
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
