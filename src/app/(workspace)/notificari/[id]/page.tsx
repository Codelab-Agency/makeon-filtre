import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeading } from "@/components/ui";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import {
  customerReminderUrl,
  getReminderConfig,
} from "@/modules/notifications/config";
import { renderReminderEmails } from "@/modules/notifications/email-templates";
import { getPreparedReminder } from "@/modules/notifications/service";

export const metadata = { title: "Previzualizare emailuri" };

export default async function ReminderPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const reminder = await getPreparedReminder(
    await getDb(),
    id,
    undefined,
    getReminderConfig().teamEmail,
  );
  if (!reminder) notFound();

  const emails = renderReminderEmails({
    ...reminder,
    customerUrl: customerReminderUrl(reminder.customerId),
  });
  const previews = [
    ...(reminder.recipient
      ? [{ title: "Email către client", email: emails.customer }]
      : []),
    { title: "Email către echipă", email: emails.team },
  ];

  return (
    <>
      <Link href="/notificari" className="breadcrumb">
        Notificări
      </Link>
      <PageHeading
        title="Previzualizare emailuri"
        description={reminder.customer}
      />
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        {previews.map(({ title, email }) => (
          <section className="panel min-w-0 overflow-hidden" key={title}>
            <div className="panel-heading">
              <div>
                <h2>{title}</h2>
                <p className="muted">{email.subject}</p>
              </div>
            </div>
            <iframe
              className="block h-[780px] w-full border-0"
              title={title}
              srcDoc={email.html}
              sandbox=""
            />
          </section>
        ))}
      </div>
    </>
  );
}
