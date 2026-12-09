/*
 * The Android app of Google Play (ADR-092): a Trusted Web Activity, built
 * from apps/android, that opens this site full screen. Android hides the
 * address bar only if the site names the app back, in
 * /.well-known/assetlinks.json: its package and the SHA-256 fingerprint of
 * each key that signs it.
 *
 * Two keys sign it: the upload key, then Google Play's own. Neither exists
 * before the app is created, so the fingerprints come from the server's
 * environment (ANDROID_CERT_SHA256). They are public: they prove who signed
 * the app and cannot be used to sign.
 */

/** Same value as packageId in apps/android/twa-manifest.json. */
export const ANDROID_PACKAGE = "com.cornergoodtg.app";

/** 32 bytes in hexadecimal, separated by colons, as keytool and Play show. */
const FINGERPRINT = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

/** The comma-separated fingerprints; a malformed one is left out. */
export function certFingerprints(
  value: string | undefined = process.env.ANDROID_CERT_SHA256,
): string[] {
  return (value ?? "")
    .split(",")
    .map((part) => part.trim().toUpperCase())
    .filter((part) => {
      if (!part) return false;
      if (FINGERPRINT.test(part)) return true;
      console.warn(`ANDROID_CERT_SHA256: not a SHA-256 fingerprint: ${part}`);
      return false;
    });
}

/** The content of assetlinks.json; an empty list trusts no app. */
export function assetLinks(fingerprints: string[] = certFingerprints()) {
  if (fingerprints.length === 0) return [];
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: ANDROID_PACKAGE,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}
