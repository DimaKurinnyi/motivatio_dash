import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

// The personal key an iPhone Shortcut sends with its health data. Only a SHA-256 of it is kept,
// so a leaked database doesn't leak working keys; the key is shown once, when created.

const PREFIX = "mt_";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A new key for the user, replacing any earlier one (which stops working). */
export async function createImportToken(userId: string): Promise<string> {
  const token = PREFIX + randomBytes(24).toString("base64url");
  const data = { tokenHash: hashToken(token), prefix: token.slice(0, PREFIX.length + 4), createdAt: new Date(), lastUsedAt: null };
  await db.importToken.upsert({ where: { userId }, update: data, create: { userId, ...data } });
  return token;
}

/** The user the `Authorization: Bearer …` header belongs to, or null. Marks the key as used. */
export async function userForRequest(request: Request): Promise<string | null> {
  const match = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)\s*$/i);
  if (!match || !match[1].startsWith(PREFIX)) return null;
  const token = await db.importToken.findUnique({ where: { tokenHash: hashToken(match[1]) }, select: { userId: true } });
  if (!token) return null;
  await db.importToken.update({ where: { userId: token.userId }, data: { lastUsedAt: new Date() } });
  return token.userId;
}
