import "server-only";
import { APIError, betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, username } from "better-auth/plugins";
import { db } from "./db";
import { loginPattern, minPassword, ownFile } from "./rules";

const url = process.env.APP_URL;

export const auth = betterAuth({
  appName: "Ideoto",
  baseURL: url,
  database: db,
  // The app may be opened by address on the local network, so its own origin is always trusted.
  trustedOrigins: (request) => {
    const host = request?.headers.get("host");
    return host ? [`http://${host}`, `https://${host}`] : [];
  },
  advanced: { useSecureCookies: !!url?.startsWith("https://") },
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: minPassword },
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24, freshAge: 0 },
  rateLimit: { enabled: true, customRules: { "/sign-in/username": { window: 60, max: 10 }, "/change-password": { window: 60, max: 10 } } },
  disabledPaths: ["/sign-in/email", "/is-username-available"],
  hooks: {
    // The admin endpoints do not check the minimum password length themselves.
    before: createAuthMiddleware(async (ctx) => {
      const password = ctx.path === "/admin/create-user" ? ctx.body?.password : ctx.path === "/admin/set-user-password" ? ctx.body?.newPassword : undefined;
      if (ctx.path.startsWith("/admin/") && password !== undefined && String(password).length < minPassword) throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_SHORT", message: "Password too short" });
    }),
  },
  databaseHooks: {
    user: {
      update: {
        before: async (user) => {
          if (typeof user.image === "string" && !ownFile.test(user.image)) throw new APIError("BAD_REQUEST", { message: "Invalid image" });
          if (typeof user.name === "string" && (!user.name.trim() || user.name.length > 60)) throw new APIError("BAD_REQUEST", { message: "Invalid name" });
        },
      },
    },
  },
  plugins: [username({ displayUsername: false, usernameValidator: (name) => loginPattern.test(name) }), admin(), nextCookies()],
});
