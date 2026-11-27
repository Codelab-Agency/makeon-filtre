import { betterAuth } from "better-auth";
import { randomUUID } from "node:crypto";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { dash } from "@better-auth/infra";
import { getDb, isLocalDatabase } from "@/db";
import * as schema from "@/db/schema";

let authPromise: ReturnType<typeof createAuth> | undefined;

async function createAuth() {
  const local =
    isLocalDatabase() &&
    process.env.NODE_ENV !== "production" &&
    !process.env.VERCEL;
  const secret =
    process.env.BETTER_AUTH_SECRET ||
    (local
      ? "local-only-development-secret-do-not-use-in-production-2026"
      : undefined);
  const baseURL =
    process.env.BETTER_AUTH_URL ||
    (local ? "http://127.0.0.1:3000" : undefined);
  const dashboardKey = process.env.BETTER_AUTH_API_KEY?.trim();
  if (!secret || secret.length < 32 || !baseURL)
    throw new Error(
      "Configurează BETTER_AUTH_SECRET și BETTER_AUTH_URL înainte de autentificare.",
    );
  return betterAuth({
    appName: "Makeon Service",
    baseURL,
    secret,
    plugins: dashboardKey ? [dash({ apiKey: dashboardKey })] : [],
    database: drizzleAdapter(await getDb(), { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, window: 60, max: 30 },
    advanced: { database: { generateId: () => randomUUID() } },
    logger: {
      level: "error",
      log: (level) =>
        console.error(`[auth] ${level}: operațiunea de autentificare a eșuat.`),
    },
  });
}

export function getAuth() {
  return (authPromise ??= createAuth().catch((error: unknown) => {
    authPromise = undefined;
    throw error;
  }));
}
