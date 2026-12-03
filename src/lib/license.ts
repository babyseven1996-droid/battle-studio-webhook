import crypto from "crypto";

export function generateLicenseKey(machineId: string, secretSalt: string): string {
  const canonical = machineId.trim().toUpperCase();
  const digest = crypto
    .createHmac("sha256", Buffer.from(secretSalt, "utf8"))
    .update(Buffer.from(`LICENSE-V1:${canonical}`, "utf8"))
    .digest("hex")
    .toUpperCase();

  return `BBSK-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}`;
}
