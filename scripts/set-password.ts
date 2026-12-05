/**
 * Sets the password of an existing account, optionally changing its email too. Use it to keep an account made with
 * Dev-вход, or as a manual password reset:
 *
 *   npm run set-password -- me@example.com
 *   npm run set-password -- me@example.com --email real@address.com
 *
 * Reads DATABASE_URL from .env; the password is asked for without echo.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { credentialsSchema, hashPassword } from "@/lib/password";

void main();

async function main() {
  const [currentEmail, flag, newEmail] = process.argv.slice(2);
  if (!currentEmail || (flag !== undefined && (flag !== "--email" || !newEmail))) {
    console.error("Usage: npm run set-password -- <email> [--email <new email>]");
    process.exitCode = 1;
    return;
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const user = await db.user.findUnique({ where: { email: currentEmail.trim().toLowerCase() } });
    if (!user) throw new Error(`No account with email ${currentEmail}`);

    const password = await askHidden("New password: ");
    if (process.stdin.isTTY && (await askHidden("Repeat it: ")) !== password) throw new Error("Passwords differ");

    const parsed = credentialsSchema.safeParse({ email: newEmail ?? user.email, password });
    if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join("; "));

    await db.user.update({
      where: { id: user.id },
      data: { email: parsed.data.email, passwordHash: await hashPassword(parsed.data.password) },
    });
    console.log(`Done: sign in as ${parsed.data.email}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

/** Reads a line without echoing it; piped input is read as is. */
async function askHidden(prompt: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of stdin) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks)
      .toString("utf8")
      .replace(/\r?\n$/, "");
  }
  process.stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();
  return new Promise((resolve) => {
    let value = "";
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          finish();
          return resolve(value);
        }
        if (char === "\u0003") {
          finish();
          process.exit(130);
        }
        value = char === "\u007f" || char === "\b" ? value.slice(0, -1) : value + char;
      }
    };
    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write("\n");
    };
    stdin.on("data", onData);
  });
}
