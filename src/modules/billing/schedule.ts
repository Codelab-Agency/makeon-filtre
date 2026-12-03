export function billingPeriod(today: string) {
  const [year, month, day] = today.split("-").map(Number);
  return {
    period: `${today.slice(0, 7)}-01`,
    monthEnd: new Date(Date.UTC(year, month, 0)).getUTCDate(),
    day,
  };
}

export function scheduledBillingOn(today: string, billingDay: number) {
  const { monthEnd } = billingPeriod(today);
  return `${today.slice(0, 7)}-${String(Math.min(billingDay, monthEnd)).padStart(2, "0")}`;
}

export function billingMonthLabel(period: string) {
  return new Intl.DateTimeFormat("ro-RO", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${period}T12:00:00Z`));
}
