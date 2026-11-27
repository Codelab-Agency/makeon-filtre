import Link from "next/link";
import { Layers3, Pencil, Plus, Timer } from "lucide-react";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { listFilterTypes } from "@/modules/filter-types/repository";
import { ButtonLink, EmptyState, PageHeading } from "@/components/ui";

export const metadata = { title: "Tipuri de filtre" };

export default async function FilterTypesPage() {
  await requireUser();
  const types = await listFilterTypes(await getDb());
  return (
    <>
      <PageHeading
        title="Tipuri de filtre"
        description="Catalogul de filtre și perioadele de valabilitate folosite la instalare."
        action={
          <ButtonLink href="/tipuri-filtre/nou">
            <Plus size={18} />
            Adaugă tip de filtru
          </ButtonLink>
        }
      />
      {types.some((type) => type.demo) && (
        <div className="notice">
          <Layers3 size={20} />
          <div>
            <strong>
              Patru tipuri demonstrative, pregătite pentru configurare.
            </strong>
            <p>
              Denumirile și intervalele sunt exemple. Editează-le în funcție de
              produsele și regulile firmei înainte de utilizarea reală.
            </p>
          </div>
        </div>
      )}
      {types.length ? (
        <div className="catalog-grid">
          {types.map((type) => (
            <article className="panel catalog-card" key={type.id}>
              <div className="catalog-card-top">
                <span className="catalog-icon">
                  <Layers3 size={23} />
                </span>
                {type.demo && (
                  <span className="badge badge-neutral">Demonstrativ</span>
                )}
              </div>
              <h2>{type.name}</h2>
              <p className="catalog-validity">
                <Timer size={17} />
                <strong>{type.validityMonths}</strong>{" "}
                {type.validityMonths === 1
                  ? "lună valabilitate"
                  : "luni valabilitate"}
              </p>
              <p className="muted catalog-description">
                {type.description || "Fără observații suplimentare."}
              </p>
              <Link href={`/tipuri-filtre/${type.id}`} className="catalog-edit">
                <Pencil size={15} />
                Editează tipul
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel">
          <EmptyState
            icon={<Layers3 size={26} />}
            title="Creează primul tip de filtru"
          >
            Definește denumirea și perioada de valabilitate, apoi îl poți alege
            la adăugarea clientului.
          </EmptyState>
        </section>
      )}
    </>
  );
}
