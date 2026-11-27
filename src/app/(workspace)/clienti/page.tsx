import Link from "next/link";
import { Plus, Search, Users } from "lucide-react";
import { getDb } from "@/db";
import { listCustomers } from "@/modules/customers/repository";
import { requireUser } from "@/lib/session";
import { ButtonLink, EmptyState, PageHeading } from "@/components/ui";

export const metadata = { title: "Clienți" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string }>;
}) {
  await requireUser();
  const { q = "", pagina } = await searchParams;
  const page = Math.min(
    10000,
    Math.max(1, Number.parseInt(pagina ?? "1", 10) || 1),
  );
  const db = await getDb();
  const matches = await listCustomers(db, q, page);
  const query = q.trim();
  return (
    <>
      <PageHeading
        title="Clienți"
        description="Date de contact, locații și filtre, organizate într-un singur loc."
        action={
          <ButtonLink href="/clienti/nou">
            <Plus size={18} />
            Adaugă client
          </ButtonLink>
        }
      />
      <section className="panel">
        <div className="list-toolbar">
          <form className="search-form" action="/clienti">
            <Search size={18} aria-hidden="true" />
            <label className="sr-only" htmlFor="customer-search">
              Caută după nume, telefon sau email
            </label>
            <input
              id="customer-search"
              name="q"
              placeholder="Caută un client…"
              defaultValue={q}
            />
            <button type="submit" className="search-submit">
              Caută
            </button>
          </form>
          <span className="muted">
            {matches.length} {matches.length === 1 ? "client" : "clienți"}
          </span>
        </div>
        {matches.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Contact</th>
                  <th>Filtre</th>
                  <th>Stare</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <Link
                        className="table-primary"
                        href={`/clienti/${customer.id}`}
                      >
                        {customer.name}
                      </Link>
                      <span className="table-secondary">
                        {customer.type === "company"
                          ? "Persoană juridică"
                          : "Persoană fizică"}
                      </span>
                    </td>
                    <td>
                      <span>{customer.phone}</span>
                      <span className="table-secondary">
                        {customer.email || "Fără email"}
                      </span>
                    </td>
                    <td>{customer.filterCount} filtre</td>
                    <td>
                      <span
                        className={`badge ${customer.active ? "badge-healthy" : "badge-neutral"}`}
                      >
                        {customer.active ? "Activ" : "Inactiv"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Users size={26} />}
            title={query ? "Niciun client găsit" : "Primul client începe aici"}
          >
            {query
              ? "Încearcă un alt nume sau număr de telefon."
              : "Adaugă clientul, locația și filtrele pe care vrei să le urmărești."}
          </EmptyState>
        )}
      </section>
      <nav className="pagination" aria-label="Pagini clienți">
        {page > 1 && (
          <Link
            className="button button-secondary"
            href={`/clienti?q=${encodeURIComponent(q)}&pagina=${page - 1}`}
          >
            Pagina anterioară
          </Link>
        )}
        {matches.length === 25 && (
          <Link
            className="button button-secondary"
            href={`/clienti?q=${encodeURIComponent(q)}&pagina=${page + 1}`}
          >
            Pagina următoare
          </Link>
        )}
      </nav>
    </>
  );
}
