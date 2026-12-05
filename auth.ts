import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { z } from "zod";
import { authConfig } from "@/auth.config";
import { db } from "@/lib/db";

export const enabledProviders = {
  google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  email: Boolean(process.env.AUTH_RESEND_KEY && process.env.AUTH_EMAIL_FROM),
  // Passwordless email-only sign-in for local development, never in production builds.
  dev: process.env.NODE_ENV === "development",
};

const providers: Provider[] = [];

if (enabledProviders.google) providers.push(Google);

if (enabledProviders.email) {
  providers.push(Resend({ from: process.env.AUTH_EMAIL_FROM }));
}

if (enabledProviders.dev) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Dev",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(credentials) {
        const parsed = z.object({ email: z.email() }).safeParse(credentials);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        return db.user.upsert({ where: { email }, update: {}, create: { email } });
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(db),
  providers,
});
