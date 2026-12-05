import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-rules";

// No "server-only" import: scripts/set-password.ts runs this outside Next. node:crypto keeps it off the client anyway.

export const credentialsSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Проверь адрес почты" })),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, { error: `Пароль — минимум ${PASSWORD_MIN_LENGTH} символов` })
    .max(PASSWORD_MAX_LENGTH, { error: `Пароль — максимум ${PASSWORD_MAX_LENGTH} символов` }),
});

// scrypt cost: 64 MiB and ~100 ms per hash. Parameters are stored in the hash, so they can be raised later.
const COST = { N: 2 ** 16, r: 8, p: 1 };
const KEY_LENGTH = 64;

function derive(password: string, salt: Buffer, cost: { N: number; r: number; p: number }) {
  const options: ScryptOptions = { ...cost, maxmem: 256 * cost.N * cost.r };
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );
}

/** `scrypt$N$r$p$salt$key`, salt and key in base64. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

// Compared against when there is no account, so a missing email takes as long as a wrong password.
let dummyHash: Promise<string> | undefined;

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const parts = (stored ?? (await (dummyHash ??= hashPassword("dummy password for timing")))).split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every((n) => Number.isInteger(n) && n > 0) || N > 2 ** 20) return false;
  const expected = Buffer.from(parts[5], "base64");
  const actual = await derive(password, Buffer.from(parts[4], "base64"), { N, r, p });
  return stored !== null && actual.length === expected.length && timingSafeEqual(actual, expected);
}
