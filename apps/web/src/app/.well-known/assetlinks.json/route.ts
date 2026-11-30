export const dynamic = "force-dynamic";

const fingerprintPattern = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export function GET() {
  const fingerprints = process.env.SALO_ANDROID_CERT_SHA256
    ?.split(",")
    .map(fingerprint => fingerprint.trim().toUpperCase());

  if (!fingerprints?.every(fingerprint => fingerprintPattern.test(fingerprint))) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  return Response.json([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: "app.salo.mobile",
      sha256_cert_fingerprints: [...new Set(fingerprints)],
    },
  }]);
}
