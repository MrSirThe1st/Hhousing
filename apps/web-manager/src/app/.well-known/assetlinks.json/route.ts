const SHA256_FINGERPRINT = /^[A-F0-9]{2}(?::[A-F0-9]{2}){31}$/;

function configuredFingerprints(): string[] {
  const raw = process.env.ANDROID_APP_LINK_SHA256_FINGERPRINTS ?? "";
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
