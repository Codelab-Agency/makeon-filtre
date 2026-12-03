import { formatDate } from "@/modules/maintenance/dates";

type Reminder = {
  customer: string;
  phone: string;
  recipient: string | null;
  equipment: string | null;
  filter: string;
  installedOn: string | null;
  expiresOn: string;
  address: string;
  city: string;
  overdue: boolean;
  customerUrl?: string;
};

type Field = [label: string, value: string];

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

function renderEmail({
  subject,
  heading,
  introduction,
  fields,
  nextStep,
  customerUrl,
}: {
  subject: string;
  heading: string;
  introduction: string[];
  fields: Field[];
  nextStep: string;
  customerUrl?: string;
}) {
  const url =
    customerUrl && URL.canParse(customerUrl) ? new URL(customerUrl) : null;
  const link =
    url && (url.protocol === "https:" || url.protocol === "http:")
      ? url.href
      : null;
  const rows = fields
    .map(
      ([label, value]) => `
    <tr>
      <th scope="row" width="38%" style="padding:10px 12px;text-align:left;vertical-align:top;color:#43545c;font-size:13px;border-bottom:1px solid #e1e8ea;">${escapeHtml(label)}</th>
      <td style="padding:10px 12px;vertical-align:top;font-size:14px;overflow-wrap:anywhere;border-bottom:1px solid #e1e8ea;">${escapeHtml(value)}</td>
    </tr>`,
    )
    .join("");
  const text = [
    "Makeon",
    heading,
    ...introduction,
    fields.map(([label, value]) => `${label} — ${value}`).join("\n"),
    nextStep,
    ...(link ? [`Deschide fișa clientului\n${link}`] : []),
  ].join("\n\n");

  const html = `<!doctype html>
<html lang="ro">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;background:#edf2f3;color:#142e3b;font-family:Arial,sans-serif;line-height:1.5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edf2f3;">
    <tr>
      <td align="center" style="padding:20px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e1e8ea;">
          <tr>
            <td style="background:#142e3b;color:#ffffff;padding:20px 24px;border-bottom:3px solid #b49a66;font-size:22px;font-weight:bold;">Makeon</td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <h1 style="margin:0 0 16px;font-size:23px;line-height:1.25;">${escapeHtml(heading)}</h1>
              ${introduction.map((line) => `<p style="margin:0 0 12px;font-size:15px;">${escapeHtml(line)}</p>`).join("")}
              <table width="100%" cellpadding="0" cellspacing="0" aria-label="Datele reviziei" style="background:#f6f8f8;margin-top:18px;">${rows}</table>
              <p style="margin:20px 0 0;padding:12px 14px;background:#eef6f4;color:#174d43;font-size:14px;font-weight:bold;">${escapeHtml(nextStep)}</p>
              ${link ? `<p style="margin:18px 0 0;"><a href="${escapeHtml(link)}" target="_blank" rel="noopener" style="display:inline-block;background:#136d62;color:#ffffff;padding:10px 14px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:bold;">Deschide fișa clientului</a></p>` : ""}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

export function renderReminderEmails(reminder: Reminder) {
  const fields: Field[] = [["Client", reminder.customer]];
  if (reminder.equipment) fields.push(["Aparat", reminder.equipment]);
  fields.push(["Filtru", reminder.filter]);
  if (reminder.installedOn) {
    fields.push([
      "Instalare sau ultimul schimb",
      formatDate(reminder.installedOn),
    ]);
  }
  fields.push(
    ["Termen de schimb", formatDate(reminder.expiresOn)],
    ["Adresa intervenției", `${reminder.address}, ${reminder.city}`],
  );

  return {
    customer: renderEmail({
      subject: "Revizia filtrului de apă",
      heading: "Revizia filtrului de apă",
      introduction: [
        "Bună ziua,",
        reminder.overdue
          ? "Termenul de schimb al filtrului de apă a trecut."
          : "Se apropie termenul de schimb al filtrului de apă.",
      ],
      fields,
      nextStep: "Echipa Makeon vă va contacta pentru a programa revizia.",
    }),
    team: renderEmail({
      subject: `Revizie de programat – ${reminder.customer.replace(/[\r\n]+/g, " ")}`,
      heading: "Revizie de programat",
      introduction: [
        `${reminder.customer} necesită programare pentru revizie.`,
      ],
      fields: [
        ...fields,
        ["Telefon", reminder.phone],
        ["Email", reminder.recipient ?? "—"],
      ],
      nextStep: "Contactează clientul pentru a stabili data reviziei.",
      customerUrl: reminder.customerUrl,
    }),
  };
}
