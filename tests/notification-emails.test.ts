import { expect, it } from "vitest";
import { renderReminderEmails } from "../src/modules/notifications/email-templates";

const reminder = {
  customer: 'Client <script> & "Fiu"',
  phone: "0700000000",
  recipient: "client@example.test",
  equipment: "Purificator bucătărie",
  filter: "Sedimente",
  installedOn: "2026-09-24",
  expiresOn: "2026-11-24",
  address: "Strada Exemplului 1",
  city: "Brașov",
  overdue: true,
  customerUrl: "https://example.test/clienti/fixture",
};

it("construiește un email de client și unul de echipă din aceleași date", () => {
  const { customer, team } = renderReminderEmails(reminder);

  expect(customer.text).toContain(
    "Echipa Makeon vă va contacta pentru a programa revizia.",
  );
  expect(customer.text).toContain("Termen de schimb — 24 nov. 2026");
  expect(customer.text).toContain("Strada Exemplului 1, Brașov");
  expect(customer.html).toContain(
    "Client &lt;script&gt; &amp; &quot;Fiu&quot;",
  );
  expect(customer.html).not.toContain("<script>");
  expect(customer.html).not.toContain(reminder.phone);
  expect(customer.html).not.toContain(reminder.customerUrl);

  expect(team.subject).toContain(reminder.customer);
  expect(team.text).toContain("necesită programare pentru revizie");
  expect(team.text).toContain(reminder.phone);
  expect(team.text).toContain(reminder.recipient);
  expect(team.html).toContain(`href="${reminder.customerUrl}"`);
});

it("descrie un termen apropiat și tratează datele opționale", () => {
  const { customer, team } = renderReminderEmails({
    ...reminder,
    equipment: null,
    installedOn: null,
    overdue: false,
    customerUrl: "javascript:alert(1)",
  });

  expect(customer.text).toContain("Se apropie termenul");
  expect(customer.text).not.toContain("Aparat");
  expect(customer.text).not.toContain("Instalare sau ultimul schimb");
  expect(team.html).not.toContain("href=");
});
