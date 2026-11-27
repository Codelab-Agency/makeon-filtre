import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MapPin, Phone, SlidersHorizontal } from "lucide-react";
import { z } from "zod";
import { getDb } from "@/db";
import { getCustomer } from "@/modules/customers/repository";
import { formatDate, todayInBucharest } from "@/modules/maintenance/dates";
import { FilterTable } from "@/components/filter-table";
import { FilterReplacement } from "@/components/filter-replacement";
import { PageHeading } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Fișă client" };

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ creat?: string; aparat?: string }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const customer = await getCustomer(await getDb(), id);
  if (!customer) notFound();
  const { creat, aparat } = await searchParams;
  const today = todayInBucharest();
  const standalone = customer.filters.filter((filter) => !filter.applianceId);
  const serviceDate = (date: string | null) =>
    date ? formatDate(date) : "De stabilit";
  return (
    <>
      <Link href="/clienti" className="breadcrumb">
        Clienți / Fișă client
      </Link>
      <PageHeading
        title={customer.name}
        description={
          customer.type === "company" ? "Persoană juridică" : "Persoană fizică"
        }
      />
      {creat === "1" && (
        <p role="status" className="success-notice">
          Client salvat.
        </p>
      )}
      {aparat === "actualizat" && (
        <p role="status" className="success-notice">
          Aparat actualizat.
        </p>
      )}
      {aparat === "adaugat" && (
        <p role="status" className="success-notice">
          Aparat adăugat.
        </p>
      )}
      <div className="customer-overview">
        <section className="panel contact-card">
          <h2>Date de contact</h2>
          <p>
            <Phone size={17} />
            <a href={`tel:${customer.phone.replace(/[^+\d]/g, "")}`}>
              {customer.phone}
            </a>
          </p>
          <p>
            <Mail size={17} />
            {customer.email ? (
              <a href={`mailto:${customer.email}`}>{customer.email}</a>
            ) : (
              <span className="muted">Email necompletat</span>
            )}
          </p>
        </section>
        <section className="panel contact-card">
          <h2>Locație</h2>
          {customer.locations.map((location) => (
            <p key={location.id}>
              <MapPin size={18} />
              <span>
                {location.address}
                <span className="table-secondary">{location.city}</span>
              </span>
            </p>
          ))}
        </section>
        <section className="panel contact-card">
          <h2>Filtre</h2>
          <p>
            <SlidersHorizontal size={21} />
            <strong className="customer-count">
              {customer.filters.length}
            </strong>
          </p>
        </section>
      </div>
      <section className="grid gap-5" aria-labelledby="customer-appliances">
        <div className="flex items-center justify-between gap-4">
          <h2 id="customer-appliances">Aparate și filtre</h2>
          <Link
            href={`/clienti/${id}/aparate/nou`}
            className="button button-secondary"
          >
            Adaugă aparat
          </Link>
        </div>
        {customer.appliances.map((appliance) => {
          const slots = customer.filters
            .filter((filter) => filter.applianceId === appliance.id)
            .sort((a, b) => a.position! - b.position!);
          return (
            <article className="panel" key={appliance.id}>
              <div className="panel-heading">
                <div>
                  <h3>{appliance.name}</h3>
                  <p className="muted">
                    Instalat la {formatDate(appliance.installedOn)}
                  </p>
                  {appliance.sanitationOn && (
                    <p className="muted">
                      Igienizare {formatDate(appliance.sanitationOn)}
                    </p>
                  )}
                </div>
                <Link
                  href={`/clienti/${id}/aparate/${appliance.id}`}
                  className="text-link"
                  aria-label={`Editează ${appliance.name}`}
                >
                  Editează aparatul
                </Link>
              </div>
              <div className="table-scroll">
                <table aria-label={`Filtrele aparatului ${appliance.name}`}>
                  <thead>
                    <tr>
                      <th>Filtru</th>
                      <th>Instalare / ultimul schimb</th>
                      <th>Termen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slots.map((filter) => (
                      <tr key={filter.id}>
                        <td>
                          <strong>{filter.name}</strong>
                          {filter.validityMonths && (
                            <span className="table-secondary">
                              {filter.validityMonths} luni
                            </span>
                          )}
                          <FilterReplacement
                            filterId={filter.id}
                            cycleId={filter.cycleId}
                            installedOn={filter.installedOn}
                            today={today}
                          />
                        </td>
                        <td>{serviceDate(filter.installedOn)}</td>
                        <td>{serviceDate(filter.expiresOn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          );
        })}
      </section>
      {standalone.length > 0 && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Filtrele clientului</h2>
            </div>
          </div>
          <FilterTable rows={standalone} today={today} showReplacement />
        </section>
      )}
      {customer.notes && (
        <section className="panel notes-panel">
          <h2>Observații</h2>
          <p className="whitespace-pre-wrap">{customer.notes}</p>
        </section>
      )}
    </>
  );
}
