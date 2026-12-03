import { revalidatePath } from "next/cache";
import Link from "next/link";
import { Bell, RefreshCw } from "lucide-react";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { getReminderConfig } from "@/modules/notifications/config";
import {
  listNotifications,
  prepareReminders,
  teamKind,
} from "@/modules/notifications/service";
import { EmptyState, PageHeading } from "@/components/ui";
import { formatDate } from "@/modules/maintenance/dates";

export const metadata = { title: "Notificări" };

async function prepareAction() {
  "use server";
  await requireUser();
  await prepareReminders(
    await getDb(),
    undefined,
    getReminderConfig().teamEmail,
  );
  revalidatePath("/notificari");
}

export default async function NotificationsPage() {
  await requireUser();
  const { delivery } = getReminderConfig();
  const rows = await listNotifications(await getDb());
  const statuses: Record<string, string> = {
    prepared: "Pregătit",
    processing: "În procesare",
    accepted: "Acceptat",
    delivered: "Livrat",
    failed: "Eșuat",
    cancelled: "Anulat",
    uncertain: "De verificat",
  };
  return (
    <>
      <PageHeading
        title="Notificări"
        action={
          <form action={prepareAction}>
            <button className="button button-secondary">
              <RefreshCw size={17} />
              Actualizează lista
            </button>
          </form>
        }
      />
      {!delivery && (
        <div className="notice">
          <Bell size={20} />
          <div>
            <strong>Trimiterea emailurilor este dezactivată.</strong>
          </div>
        </div>
      )}
      <section className="panel">
        {rows.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Client / filtru</th>
                  <th>Destinatar</th>
                  <th>Termen</th>
                  <th>Stare</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong className="table-primary">{row.customer}</strong>
                      <span className="table-secondary">{row.name}</span>
                    </td>
                    <td>
                      {row.recipient}
                      <span className="table-secondary">
                        {row.kind === teamKind ? "Echipă" : "Client"}
                      </span>
                    </td>
                    <td>
                      {row.expiresOn
                        ? formatDate(row.expiresOn)
                        : "De stabilit"}
                    </td>
                    <td>
                      <span className="badge badge-neutral">
                        {statuses[row.status]}
                      </span>
                      {row.status === "prepared" && (
                        <Link
                          className="text-link mt-2 block"
                          href={`/notificari/${row.id}`}
                        >
                          Vezi emailurile
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Bell size={26} />}
            title="Nicio notificare pregătită"
          />
        )}
      </section>
    </>
  );
}
