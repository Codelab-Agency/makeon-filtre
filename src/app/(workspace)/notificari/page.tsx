import { revalidatePath } from "next/cache";
import { Bell, RefreshCw } from "lucide-react";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import {
  listNotifications,
  prepareReminders,
} from "@/modules/notifications/service";
import { EmptyState, PageHeading } from "@/components/ui";
import { formatDate } from "@/modules/maintenance/dates";

export const metadata = { title: "Notificări" };

async function prepareAction() {
  "use server";
  await requireUser();
  await prepareReminders(await getDb());
  revalidatePath("/notificari");
}

export default async function NotificationsPage() {
  await requireUser();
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
        description="Verifică mesajele pregătite pentru termenele filtrelor."
        action={
          <form action={prepareAction}>
            <button className="button button-secondary">
              <RefreshCw size={17} />
              Actualizează lista
            </button>
          </form>
        }
      />
      <div className="notice">
        <Bell size={20} />
        <div>
          <strong>Trimiterea emailurilor nu este încă activată.</strong>
          <p>
            Poți verifica lista mesajelor pentru filtrele care expiră în cel
            mult 7 zile sau au expirat deja. Niciun email nu este trimis.
          </p>
        </div>
      </div>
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
                    <td>{row.recipient}</td>
                    <td>
                      {row.expiresOn
                        ? formatDate(row.expiresOn)
                        : "De stabilit"}
                    </td>
                    <td>
                      <span className="badge badge-neutral">
                        {statuses[row.status]}
                      </span>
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
          >
            Actualizează lista pentru a vedea filtrele cu termen apropiat și
            email de contact completat.
          </EmptyState>
        )}
      </section>
    </>
  );
}
