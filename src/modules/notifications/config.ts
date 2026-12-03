import { z } from "zod";

export function getReminderConfig() {
  const teamEmail = z
    .email()
    .safeParse(process.env.REMINDER_TEAM_EMAIL?.trim());
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  return {
    teamEmail: teamEmail.data,
    delivery:
      process.env.REMINDER_EMAIL_DELIVERY_ENABLED === "true" &&
      teamEmail.success &&
      apiKey &&
      from &&
      (process.env.CRON_SECRET?.length ?? 0) >= 32
        ? { apiKey, from, teamEmail: teamEmail.data }
        : null,
  };
}

export function customerReminderUrl(customerId: string) {
  const path = `/clienti/${customerId}`;
  const base = process.env.BETTER_AUTH_URL;
  return base && URL.canParse(path, base)
    ? new URL(path, base).href
    : undefined;
}
