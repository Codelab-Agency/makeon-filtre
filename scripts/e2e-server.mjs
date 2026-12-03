import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";

const runId = randomUUID();
const env = {
  ...process.env,
  NODE_ENV: "development",
  DATABASE_URL: "",
  DATABASE_URL_UNPOOLED: "",
  VERCEL: "",
  LOCAL_DATABASE_PATH: `.dev/e2e/${runId}/data`,
  NEXT_DIST_DIR: ".next-e2e",
  BETTER_AUTH_URL: "http://127.0.0.1:3100",
  BETTER_AUTH_SECRET: "isolated-e2e-fixture-secret-not-for-production-2026",
  BETTER_AUTH_API_KEY: "",
  CRON_SECRET: "",
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
  REMINDER_TEAM_EMAIL: "team@example.test",
  REMINDER_EMAIL_DELIVERY_ENABLED: "false",
  OBLIO_CLIENT_ID: "",
  OBLIO_CLIENT_SECRET: "",
  OBLIO_COMPANY_CIF: "",
  OBLIO_INVOICE_SERIES: "",
  OBLIO_SUBSCRIPTION_PRODUCT_CODE: "",
  BILLING_REMINDER_EMAIL: "",
};

const seed = spawn(
  process.execPath,
  ["node_modules/tsx/dist/cli.mjs", "scripts/seed.ts"],
  { env, stdio: "inherit", windowsHide: true },
);
seed.on("exit", (code) => {
  if (code !== 0) {
    process.exitCode = code ?? 1;
    return;
  }
  const app = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--webpack",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3100",
    ],
    { env, stdio: "inherit", windowsHide: true },
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.on(signal, () => app.kill(signal));
  app.on("exit", (code) => {
    process.exitCode = code ?? 0;
  });
});
