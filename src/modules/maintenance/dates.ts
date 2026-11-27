export function todayInBucharest(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (name: string) => parts.find((part) => part.type === name)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function daysUntil(expiresOn: string, today = todayInBucharest()) {
  return Math.round(
    (Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86400000,
  );
}

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function calculateExpiry(installedOn: string, validityMonths: number) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(installedOn) ||
    !Number.isInteger(validityMonths) ||
    validityMonths < 1 ||
    validityMonths > 120
  )
    throw new Error("Date de calcul invalide.");
  const [year, month, day] = installedOn.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day, 12));
  if (start.toISOString().slice(0, 10) !== installedOn)
    throw new Error("Data instalării nu este validă.");
  const target = new Date(Date.UTC(year, month - 1 + validityMonths, 1, 12));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

export function getFilterStatus(expiresOn: string, today = todayInBucharest()) {
  const days = daysUntil(expiresOn, today);
  return days < 0 ? "overdue" : days <= 14 ? "upcoming" : "healthy";
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("ro-RO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00Z`));
}
