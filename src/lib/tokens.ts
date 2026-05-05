import { createHash, randomBytes } from "node:crypto";

const PREFIX = "tlk_";

export function generateIngestionToken(): { plain: string; hash: string } {
  const random = randomBytes(24).toString("base64url");
  const plain = `${PREFIX}${random}`;
  return { plain, hash: hashToken(plain) };
}

export function hashToken(plain: string): string {
  return createHash("sha256").update(plain).digest("hex");
}

export function isLikelyToken(value: string): boolean {
  return value.startsWith(PREFIX) && value.length > PREFIX.length + 16;
}
