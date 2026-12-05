"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { credentialsSchema, hashPassword } from "@/lib/password";

export type PasswordFormState = { error: string | null; email: string };

const AFTER_LOGIN = "/dashboard";
const TAKEN = "Аккаунт с этой почтой уже есть — войди";

function read(formData: FormData) {
  return { email: String(formData.get("email") ?? ""), password: String(formData.get("password") ?? "") };
}

/** On success signIn redirects (throws), so a returned state always carries an error. */
async function signInOrExplain(email: string, password: string): Promise<PasswordFormState> {
  try {
    await signIn("password", { email, password, redirectTo: AFTER_LOGIN });
  } catch (error) {
    if (error instanceof AuthError) {
      const wrong = error.type === "CredentialsSignin";
      return { error: wrong ? "Неверная почта или пароль" : "Не удалось войти. Попробуй ещё раз.", email };
    }
    throw error;
  }
  return { error: null, email };
}

export async function signInWithPassword(_: PasswordFormState, formData: FormData): Promise<PasswordFormState> {
  const { email, password } = read(formData);
  return signInOrExplain(email, password);
}

export async function signUpWithPassword(_: PasswordFormState, formData: FormData): Promise<PasswordFormState> {
  const input = read(formData);
  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message, email: input.email };
  const { email, password } = parsed.data;

  if (await db.user.findUnique({ where: { email }, select: { id: true } })) return { error: TAKEN, email };
  try {
    await db.user.create({ data: { email, passwordHash: await hashPassword(password) } });
  } catch (error) {
    // Two sign-ups with the same email at once.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: TAKEN, email };
    throw error;
  }
  return signInOrExplain(email, password);
}
