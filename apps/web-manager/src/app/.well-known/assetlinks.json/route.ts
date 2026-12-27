const PLAY_APP_SIGNING_SHA256 = "F9:0A:E0:7D:4A:8D:CC:DA:19:90:1E:46:50:63:2C:3B:7F:A0:C8:D5:31:C8:5A:B3:14:CF:E6:41:39:51:C6:FF";
const SHA256_FINGERPRINT = /^[A-F0-9]{2}(?::[A-F0-9]{2}){31}$/;

function configuredFingerprints(): string[] {
  const raw = process.env.ANDROID_APP_LINK_SHA256_FINGERPRINTS ?? PLAY_APP_SIGNING_SHA256;
  return [...new Set(raw.split(/[\s,]+/).map((value) => value.trim().toUpperCase()).filter(Boolean))]
    .filter((value) => SHA256_FINGERPRINT.test(value));
}

export async function GET(): Promise<Response> {
  const fingerprints = configuredFingerprints();
  const body = fingerprints.length === 0
    ? []
    : [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "com.hhousing.tenant",
            sha256_cert_fingerprints: fingerprints
          }
        }
      ];

  return Response.json(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600"
    }
  });
}
