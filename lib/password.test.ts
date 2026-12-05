import { describe, expect, it } from "vitest";
import { credentialsSchema, hashPassword, verifyPassword } from "@/lib/password";

describe("password hashing", () => {
  it("accepts the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash).toMatch(/^scrypt\$65536\$8\$1\$/);
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("correct horse batterY", hash)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same password")).not.toBe(await hashPassword("same password"));
  });

  it("rejects accounts without a password and malformed hashes", async () => {
    expect(await verifyPassword("anything", null)).toBe(false);
    expect(await verifyPassword("anything", "plain-text")).toBe(false);
    expect(await verifyPassword("anything", "scrypt$1073741824$8$1$AAAA$AAAA")).toBe(false);
  });
});

describe("credentialsSchema", () => {
  it("normalizes the email", () => {
    expect(credentialsSchema.parse({ email: "  Me@Example.COM ", password: "12345678" }).email).toBe("me@example.com");
  });

  it("explains what is wrong in Russian", () => {
    const result = credentialsSchema.safeParse({ email: "не почта", password: "1234" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toEqual(["Проверь адрес почты", "Пароль — минимум 8 символов"]);
  });
});
