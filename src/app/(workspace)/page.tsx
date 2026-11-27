import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  CheckCheck,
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
      label: "Clienți în evidență",
      value: overview.customers,
      hint: "Portofoliul tău de clienți",
      icon: Users,
      color: "teal",
    },
    {
      label: "Filtre active",
      value: overview.total,
      hint: "În evidența clienților",
      icon: SlidersHorizontal,
      color: "blue",
    },
    {
      label: "Expiră în 14 zile",
      value: overview.upcoming,
      hint: "De pregătit pentru schimb",
      icon: CalendarDays,
      color: "amber",
    },
    {
      label: "Filtre expirate",
      value: overview.overdue,
      hint: "Necesită atenția ta",
      icon: AlertCircle,
      color: "red",
    },
  ];
  return (
    <>
      <PageHeading
        eyebrow="SPAȚIUL TĂU DE LUCRU"
        title="Privire de ansamblu"
        description="Vezi ce urmează și păstrează fiecare filtru în atenție."
        action={
          <ButtonLink href="/clienti/nou">
            <Plus size={18} />
            Adaugă client
          </ButtonLink>
        }
      />
      <section className="stats-grid" aria-label="Situația mentenanței">
        {stats.map(({ label, value, hint, icon: Icon, color }) => (
          <article className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <span className={`stat-icon ${color}`}>
                <Icon size={20} />
              </span>
            </div>
            <strong className="stat-value">{value}</strong>
            <p>{hint}</p>
          </article>
        ))}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Filtre care necesită atenție</h2>
            <p className="muted">
              Termene depășite și expirări în următoarele 14 zile.
            </p>
          </div>
          <Link href="/filtre" className="text-link">
            Vezi toate filtrele
          </Link>
        </div>
        <FilterTable rows={attention} today={today} />
      </section>
      <div className="dashboard-bottom">
        <section className="info-card">
          <span className="info-icon">
            <CheckCheck size={23} />
          </span>
          <div>
            <h3>Termene individuale pe filtre</h3>
            <p>
              În fișa clientului găsești aparatele și termenul fiecărui filtru.
            </p>
          </div>
        </section>
        <section className="quick-card">
          <span className="eyebrow">URMĂTORUL PAS</span>
          <h3>Un client nou?</h3>
          <p className="muted">
            Adaugă datele de contact și filtrele într-un singur formular.
          </p>
          <Link href="/clienti/nou" className="text-link">
            Deschide formularul
          </Link>
        </section>
      </div>
    </>
  );
}
