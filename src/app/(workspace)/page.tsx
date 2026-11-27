import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  Plus,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { getDb } from "@/db";
import { getOverview, listFilters } from "@/modules/customers/repository";
import { addDays, todayInBucharest } from "@/modules/maintenance/dates";
import { requireUser } from "@/lib/session";
import { ButtonLink, PageHeading } from "@/components/ui";
import { FilterTable } from "@/components/filter-table";

export default async function Dashboard() {
  await requireUser();
  const db = await getDb();
  const today = todayInBucharest();
  const [overview, attention] = await Promise.all([
    getOverview(db, today),
    listFilters(db, { dueBefore: addDays(today, 14), limit: 8 }),
  ]);
  const stats = [
    {
      label: "Clienți",
      value: overview.customers,
      icon: Users,
      color: "teal",
    },
    {
      label: "Filtre active",
      value: overview.total,
      icon: SlidersHorizontal,
      color: "blue",
    },
    {
      label: "Expiră în 14 zile",
      value: overview.upcoming,
      icon: CalendarDays,
      color: "amber",
    },
    {
      label: "Filtre expirate",
      value: overview.overdue,
      icon: AlertCircle,
      color: "red",
    },
  ];
  return (
    <>
      <PageHeading
        title="Panou"
        action={
          <ButtonLink href="/clienti/nou">
            <Plus size={18} />
            Adaugă client
          </ButtonLink>
        }
      />
      <section className="stats-grid" aria-label="Situația mentenanței">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <article className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <span className={`stat-icon ${color}`}>
                <Icon size={20} />
              </span>
            </div>
            <strong className="stat-value">{value}</strong>
          </article>
        ))}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Filtre de schimbat</h2>
          </div>
          <Link href="/filtre" className="text-link">
            Vezi toate filtrele
          </Link>
        </div>
        <FilterTable
          rows={attention}
          today={today}
          emptyTitle="Niciun filtru de schimbat"
        />
      </section>
    </>
  );
}
