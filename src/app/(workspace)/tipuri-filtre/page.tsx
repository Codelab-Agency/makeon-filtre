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
        action={
          <ButtonLink href="/tipuri-filtre/nou">
            <Plus size={18} />
            Adaugă tip de filtru
          </ButtonLink>
        }
      />
      {types.length ? (
        <div className="catalog-grid">
          {types.map((type) => (
            <article className="panel catalog-card" key={type.id}>
              <span className="catalog-icon">
                <Layers3 size={23} />
              </span>
              <h2>{type.name}</h2>
              <p className="catalog-validity">
                <Timer size={17} />
                <strong>{type.validityMonths}</strong>{" "}
                {type.validityMonths === 1
                  ? "lună valabilitate"
                  : "luni valabilitate"}
              </p>
              {type.description && (
                <p className="muted catalog-description">{type.description}</p>
              )}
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
            title="Niciun tip de filtru"
          />
        </section>
      )}
    </>
  );
}
