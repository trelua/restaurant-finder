import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isAllowed } from "@/lib/access";

// Google is the only sign-in method, and only the addresses in AUTH_OWNER_EMAILS
// get in (the same pattern as the sibling bh-os). There is no sign-up and no user
// administration.
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  // A year, not Auth.js's 30 days: Segui (public/segui/) is a daily tool on the owner's
  // phone, and a sign-in in the way is a day not done. Access still ends at once when an
  // address leaves AUTH_OWNER_EMAILS, which every data route checks.
  session: { strategy: "jwt", maxAge: 365 * 24 * 3600 },
  pages: { signIn: "/signin", error: "/signin" },
  debug: process.env.AUTH_DEBUG === "1",
  callbacks: {
    // A string redirects instead of failing with a bare "AccessDenied", so the
    // sign-in page can say which account was refused.
    signIn: ({ user }) => {
      if (isAllowed(user.email)) return true;
      const params = new URLSearchParams({ error: "AccessDenied", account: user.email ?? "(no email from Google)" });
      return `/signin?${params}`;
    },
  },
});
