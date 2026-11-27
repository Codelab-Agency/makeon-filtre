"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveFilterType } from "./actions";
import type { FilterType } from "./repository";
import type { FilterTypeState } from "./validation";

export function FilterTypeForm({ type }: { type?: FilterType }) {
  const [values, setValues] = useState({
    name: type?.name ?? "",
    validityMonths: String(type?.validityMonths ?? ""),
    description: type?.description ?? "",
  });
  const [state, action, pending] = useActionState<FilterTypeState, FormData>(
    saveFilterType,
    {},
  );
  return (
    <form action={action} className="catalog-form">
      <section className="panel form-panel">
        {type && (
          <>
            <input type="hidden" name="id" value={type.id} />
            <input type="hidden" name="version" value={type.version} />
          </>
        )}
        <div className="field">
          <label htmlFor="filter-type-name">Denumire tip *</label>
          <input
            id="filter-type-name"
            name="name"
            required
            minLength={2}
            maxLength={120}
            value={values.name}
            onChange={(event) =>
              setValues((previous) => ({
                ...previous,
                name: event.target.value,
              }))
            }
            placeholder="Ex. Filtru sedimente"
          />
        </div>
        <div className="field">
          <label htmlFor="filter-type-months">
            Perioadă de valabilitate, în luni *
          </label>
          <input
            id="filter-type-months"
            name="validityMonths"
            type="number"
            min={1}
            max={120}
            step={1}
            required
            value={values.validityMonths}
            onChange={(event) =>
              setValues((previous) => ({
                ...previous,
                validityMonths: event.target.value,
              }))
            }
            placeholder="Ex. 6"
            aria-describedby="validity-help"
          />
          <p className="table-secondary" id="validity-help">
            Expirarea se calculează în luni calendaristice de la instalare sau
            ultimul schimb.
          </p>
        </div>
        <div className="field">
          <label htmlFor="filter-type-description">
            Descriere / observații
          </label>
          <textarea
            id="filter-type-description"
            name="description"
            rows={4}
            maxLength={1000}
            value={values.description}
            onChange={(event) =>
              setValues((previous) => ({
                ...previous,
                description: event.target.value,
              }))
            }
            placeholder="Detalii despre tipul filtrului și utilizare."
          />
        </div>
        {state.error && (
          <p role="alert" className="field-error">
            {state.error}
          </p>
        )}
        {type && (
          <p className="catalog-note">
            Modificarea intervalului se aplică instalărilor viitoare. Filtrele
            deja montate își păstrează valabilitatea înregistrată.
          </p>
        )}
        <div className="form-actions">
          <Link href="/tipuri-filtre" className="button button-secondary">
            Renunță
          </Link>
          <button className="button" disabled={pending}>
            {pending ? "Se salvează…" : "Salvează tipul"}
          </button>
        </div>
      </section>
    </form>
  );
}
