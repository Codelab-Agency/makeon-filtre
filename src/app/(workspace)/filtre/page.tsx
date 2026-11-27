import Link from "next/link";
import { getDb } from "@/db";
import { getOverview, listFilters } from "@/modules/customers/repository";
import { todayInBucharest } from "@/modules/maintenance/dates";
import { FilterTable } from "@/components/filter-table";
import { PageHeading } from "@/components/ui";
import { cn } from "@/lib/utils";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Filtre" };

export default async function FiltersPage({
  searchParams,
}: {
  searchParams: Promise<{ stare?: string; pagina?: string }>;
}) {
  await requireUser();
  const { stare, pagina } = await searchParams;
  const page = Math.min(
    10000,
    Math.max(1, Number.parseInt(pagina ?? "1", 10) || 1),
  );
  const selected = ["overdue", "upcoming", "healthy"].includes(stare ?? "")
    ? stare
    : "all";
  const today = todayInBucharest();
  const db = await getDb();
  const [overview, rows] = await Promise.all([
    getOverview(db, today),
    listFilters(db, { status: selected, today, page }),
  ]);
  const totals: Record<string, number> = {
    all: overview.total,
    overdue: overview.overdue,
    upcoming: overview.upcoming,
    healthy: overview.healthy,
  };
  return (
    <>
      <PageHeading
        title="Filtre"
        description="Fiecare filtru, cu termenul lui. Începe cu cele care au nevoie de atenție."
      />
      <section className="panel">
        <nav className="filter-tabs" aria-label="Filtrează după stare">
          {[
            { id: "all", label: "Toate filtrele" },
            { id: "overdue", label: "Expirate" },
            { id: "upcoming", label: "Expiră curând" },
            { id: "healthy", label: "În termen" },
          ].map((tab) => (
            <Link
              href={tab.id === "all" ? "/filtre" : `/filtre?stare=${tab.id}`}
              key={tab.id}
              className={cn("filter-tab", selected === tab.id && "selected")}
              aria-current={selected === tab.id ? "page" : undefined}
            >
              {tab.label}
              <span>{totals[tab.id]}</span>
            </Link>
          ))}
        </nav>
        <FilterTable rows={rows} today={today} />
      </section>
      <nav className="pagination" aria-label="Pagini filtre">
        {page > 1 && (
          <Link
            className="button button-secondary"
            href={`/filtre?stare=${selected}&pagina=${page - 1}`}
          >
            Pagina anterioară
          </Link>
        )}
        {page * 25 < totals[selected!] && (
          <Link
            className="button button-secondary"
            href={`/filtre?stare=${selected}&pagina=${page + 1}`}
          >
            Pagina următoare
          </Link>
        )}
      </nav>
    </>
  );
}
