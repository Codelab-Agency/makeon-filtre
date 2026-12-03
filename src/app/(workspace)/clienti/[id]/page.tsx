import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MapPin, Phone, SlidersHorizontal } from "lucide-react";
import { z } from "zod";
import { getDb } from "@/db";
import { getCustomer } from "@/modules/customers/repository";
import { formatDate, todayInBucharest } from "@/modules/maintenance/dates";
import { FilterReplacement } from "@/components/filter-replacement";
import { RecordDeletion } from "@/components/record-deletion";
import { FilterBadge, FilterDeadline, PageHeading } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Fișă client" };

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ creat?: string; aparat?: string; date?: string }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const customer = await getCustomer(await getDb(), id);
  if (!customer) notFound();
  const { creat, aparat, date } = await searchParams;
  const locationsById = new Map(
    customer.locations.map((location) => [location.id, location]),
  );
  const today = todayInBucharest();
  const mountedFilters = customer.filters.filter(
    (filter) => filter.applianceId,
  );
  const billingRegion = [
    customer.billingCity,
    customer.billingCounty,
    customer.billingCountry,
  ]
    .filter(Boolean)
    .join(", ");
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
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              className="button button-secondary"
              href={`/clienti/${id}/editare`}
            >
              Editează datele
            </Link>
            <Link
              className="button button-secondary"
              href={`/clienti/${id}/abonament`}
            >
              Abonament și facturi
            </Link>
            <RecordDeletion
              target={{ kind: "customer", customerId: id }}
              name={customer.name}
            />
          </div>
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
      {aparat === "sters" && (
        <p role="status" className="success-notice">
          Aparat șters.
        </p>
      )}
      {date === "salvate" && (
        <p role="status" className="success-notice">
          Date salvate.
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
          {(customer.cui || customer.billingAddress || billingRegion) && (
            <div className="mt-5 grid gap-1">
              <h3>Date de facturare</h3>
              {customer.cui && <div>CUI {customer.cui}</div>}
              {customer.billingAddress && (
                <div className="whitespace-pre-wrap break-words">
                  {customer.billingAddress}
                </div>
              )}
              {billingRegion && (
                <div className="break-words">{billingRegion}</div>
              )}
            </div>
          )}
        </section>
        <section className="panel contact-card">
          <h2>Locații</h2>
          {customer.locations.map((location) => (
            <p key={location.id}>
              <MapPin size={18} />
              <span>
                <strong>{location.label}</strong>
                <span className="table-secondary">
                  {location.address}, {location.city}
                </span>
              </span>
            </p>
          ))}
          <Link
            href={`/clienti/${id}/editare#locatii`}
            className="text-link mt-4 inline-block"
          >
            Adaugă locație
          </Link>
        </section>
        <section className="panel contact-card">
          <h2>Filtre</h2>
          <p>
            <SlidersHorizontal size={21} />
            <strong className="customer-count">{mountedFilters.length}</strong>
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
        {!customer.appliances.length && <p className="muted">Niciun aparat.</p>}
        {customer.appliances.map((appliance) => {
          const location = locationsById.get(appliance.locationId);
          const slots = mountedFilters
            .filter((filter) => filter.applianceId === appliance.id)
            .sort((a, b) => a.position! - b.position!);
          return (
            <article
              className="panel"
              key={appliance.id}
              aria-labelledby={`appliance-${appliance.id}`}
            >
              <div className="panel-heading">
                <div>
                  <h3 id={`appliance-${appliance.id}`}>{appliance.name}</h3>
                  {location && (
                    <p className="muted">
                      {location.label} · {location.address}, {location.city}
                    </p>
                  )}
                  <p className="muted">
                    Instalat la {formatDate(appliance.installedOn)}
                  </p>
                  {appliance.sanitationOn && (
                    <p className="muted">
                      Igienizare {formatDate(appliance.sanitationOn)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/clienti/${id}/aparate/${appliance.id}`}
                    className="text-link"
                    aria-label={`Editează ${appliance.name}`}
                  >
                    Editează aparatul
                  </Link>
                  <RecordDeletion
                    target={{
                      kind: "appliance",
                      customerId: id,
                      applianceId: appliance.id,
                    }}
                    name={appliance.name}
                    context={location?.label}
                  />
                </div>
              </div>
              <div className="table-scroll">
                <table aria-label={`Filtrele aparatului ${appliance.name}`}>
                  <thead>
                    <tr>
                      <th>Filtru</th>
                      <th>Instalare / ultimul schimb</th>
                      <th>Termen</th>
                      <th>Stare</th>
                      <th className="filter-action-cell">Acțiuni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!slots.length && (
                      <tr>
                        <td colSpan={5} className="muted">
                          Niciun filtru.
                        </td>
                      </tr>
                    )}
                    {slots.map((filter) => (
                      <tr key={filter.id}>
                        <td>
                          <strong>{filter.name}</strong>
                          {filter.validityMonths && (
                            <span className="table-secondary">
                              {filter.validityMonths} luni
                            </span>
                          )}
                        </td>
                        <td>{serviceDate(filter.installedOn)}</td>
                        <td>
                          <FilterDeadline
                            expiresOn={filter.expiresOn}
                            today={today}
                          />
                        </td>
                        <td>
                          <FilterBadge
                            installedOn={filter.installedOn}
                            expiresOn={filter.expiresOn}
                            today={today}
                          />
                        </td>
                        <td className="filter-action-cell">
                          <div className="record-row-actions">
                            <FilterReplacement
                              filterId={filter.id}
                              filterName={filter.name}
                              cycleId={filter.cycleId}
                              installedOn={filter.installedOn}
                              today={today}
                              showUnavailable
                            />
                            <RecordDeletion
                              target={{
                                kind: "filter",
                                customerId: id,
                                filterId: filter.id,
                              }}
                              name={filter.name}
                              context={`${appliance.name} · Filtrul ${filter.position}`}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          );
        })}
      </section>
      {customer.notes && (
        <section className="panel notes-panel">
          <h2>Observații</h2>
          <p className="whitespace-pre-wrap">{customer.notes}</p>
        </section>
      )}
    </>
  );
}
