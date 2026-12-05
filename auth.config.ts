import type { NextAuthConfig } from "next-auth";

// Edge-safe part of the config: used by proxy.ts, which must not import Prisma.
export const authConfig = {
  pages: {
    signIn: "/login",
    verifyRequest: "/login?sent=1",
  },
  session: { strategy: "jwt" },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
} satisfies NextAuthConfig;
