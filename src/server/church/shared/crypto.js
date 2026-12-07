/**
 * Pax26 Church — symmetric secret storage.
 *
 * AES-256-GCM envelope for at-rest secrets (WhatsApp access tokens, invite
 * tokens, recovery material). Key comes from CHURCH_ENC_KEY (32-byte hex).
 *
 * Stored format: v1:<iv-hex>:<authTag-hex>:<cipher-hex>
 */
import crypto from "crypto";

const VERSION = "v1";

function key() {
  const raw = process.env.CHURCH_ENC_KEY;
  if (!raw || raw.length !== 64 || !/^[0-9a-f]+$/i.test(raw)) {
    throw new Error("CHURCH_ENC_KEY must be 64 hex chars (32 bytes). Run: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"");
  }
  return Buffer.from(raw, "hex");
}

export function encryptSecret(plain) {
  if (plain == null || plain === "") return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("hex"), tag.toString("hex"), enc.toString("hex")].join(":");
}

export function decryptSecret(envelope) {
  if (!envelope) return "";
  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    // Not an envelope we encrypted — refuse rather than guess.
    throw new Error("Malformed secret envelope");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return dec.toString("utf8");
}

/** Opaque random token (invites, etc.) */
export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}
