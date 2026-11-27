"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  MapPin,
  Plus,
  SlidersHorizontal,
  Trash2,
  UserRound,
} from "lucide-react";
import { createCustomerAction } from "./actions";
import type { CustomerFormState } from "./validation";
import {
  ApplianceFields,
  newAppliance,
  serializeAppliance,
  type FilterOption,
} from "./appliance-fields";

export function CustomerForm({
  submissionId,
  types,
}: {
  submissionId: string;
  types: FilterOption[];
}) {
  const [state, action, pending] = useActionState<CustomerFormState, FormData>(
    createCustomerAction,
    {},
  );
  const [appliances, setAppliances] = useState([
    { key: 0, draft: newAppliance("Aparat 1") },
  ]);
  const [values, setValues] = useState<Record<string, string>>({
    name: "",
    type: "person",
    phone: "",
    email: "",
    address: "",
    city: "",
    notes: "",
  });
  const key = useRef(1);
  const errorSummary = useRef<HTMLDivElement>(null);
  const lastAdded = useRef<number | null>(null);
  useEffect(() => {
    if (state.message) errorSummary.current?.focus();
  }, [state]);
  useEffect(() => {
    if (lastAdded.current !== null) {
      document.getElementById(`appliance-${lastAdded.current}-name`)?.focus();
      lastAdded.current = null;
    }
  }, [appliances.length]);
  function error(field: string) {
    return state.errors?.[field]?.[0];
  }
  function field(
    name: string,
    label: string,
    options: {
      type?: string;
      placeholder?: string;
      autoComplete?: string;
      required?: boolean;
      className?: string;
      maxLength?: number;
    } = {},
  ) {
    return (
      <div className={`field ${options.className ?? ""}`}>
        <label htmlFor={name}>
          {label}
          {options.required && <span className="required-mark"> *</span>}
        </label>
        <input
          id={name}
          name={name}
          value={values[name]}
          onChange={(event) =>
            setValues((previous) => ({
              ...previous,
              [name]: event.target.value,
            }))
          }
          type={options.type ?? "text"}
          placeholder={options.placeholder}
          autoComplete={options.autoComplete}
          required={options.required}
          maxLength={options.maxLength ?? 250}
          aria-invalid={!!error(name)}
          aria-describedby={error(name) ? `${name}-error` : undefined}
        />
        {error(name) && (
          <p id={`${name}-error`} className="field-error">
            {error(name)}
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="customer-form" noValidate>
      <input type="hidden" name="submissionId" value={submissionId} />
      <input
        type="hidden"
        name="appliances"
        value={JSON.stringify(
          appliances.map(({ draft }) => serializeAppliance(draft, types)),
        )}
      />
      {state.message && (
        <div
          className="form-error"
          role="alert"
          tabIndex={-1}
          ref={errorSummary}
        >
          {state.message}
        </div>
      )}
      <div className="form-main">
        <section className="panel form-panel">
          <div className="form-section-heading">
            <span>
              <UserRound size={20} />
            </span>
            <div>
              <h2>Datele clientului</h2>
              <p className="muted">
                Informațiile de contact pentru mentenanță.
              </p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="type">Tip client</label>
            <select
              id="type"
              name="type"
              value={values.type}
              onChange={(event) =>
                setValues((previous) => ({
                  ...previous,
                  type: event.target.value,
                }))
              }
            >
              <option value="person">Persoană fizică</option>
              <option value="company">Persoană juridică</option>
            </select>
          </div>
          <div className="form-grid">
            {field("name", "Nume client sau firmă", {
              required: true,
              placeholder: "Ex. Client Exemplu",
              autoComplete: "name",
              className: "full-width",
              maxLength: 150,
            })}
            {field("phone", "Telefon", {
              type: "tel",
              required: true,
              placeholder: "07xx xxx xxx",
              autoComplete: "tel",
              maxLength: 30,
            })}
            {field("email", "Email", {
              type: "email",
              placeholder: "client@exemplu.ro",
              autoComplete: "email",
            })}
          </div>
        </section>
        <section className="panel form-panel">
          <div className="form-section-heading">
            <span>
              <MapPin size={20} />
            </span>
            <div>
              <h2>Locația filtrelor</h2>
              <p className="muted">Adresa la care se face intervenția.</p>
            </div>
          </div>
          <div className="form-grid">
            {field("address", "Adresă", {
              required: true,
              placeholder: "Stradă, număr, bloc, apartament",
              autoComplete: "street-address",
              className: "full-width",
            })}
            {field("city", "Localitate", {
              required: true,
              placeholder: "Ex. Brașov",
              autoComplete: "address-level2",
              className: "full-width",
              maxLength: 100,
            })}
          </div>
        </section>
        <section className="panel form-panel">
          <div className="form-section-heading">
            <span>
              <SlidersHorizontal size={20} />
            </span>
            <div>
              <h2>Aparate și filtre</h2>
              <p className="muted">
                Adaugă filtrele instalate în fiecare aparat.
              </p>
            </div>
          </div>
          {error("appliances") && (
            <p className="field-error">{error("appliances")}</p>
          )}
          <div className="filter-input-list">
            {appliances.map(({ key, draft }, index) => (
              <fieldset className="filter-input-card" key={key}>
                <legend>Aparatul {index + 1}</legend>
                {appliances.length > 1 && (
                  <div className="filter-card-actions">
                    <button
                      type="button"
                      className="icon-button danger"
                      aria-label={`Elimină aparatul ${index + 1}`}
                      onClick={() => {
                        setAppliances((previous) =>
                          previous.filter((item) => item.key !== key),
                        );
                        requestAnimationFrame(() =>
                          document.getElementById("add-appliance")?.focus(),
                        );
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                )}
                <ApplianceFields
                  id={`appliance-${key}`}
                  value={draft}
                  types={types}
                  onChange={(value) =>
                    setAppliances((previous) =>
                      previous.map((item) =>
                        item.key === key ? { key, draft: value } : item,
                      ),
                    )
                  }
                  error={(field) => error(`appliances.${index}.${field}`)}
                />
              </fieldset>
            ))}
          </div>
          <button
            id="add-appliance"
            type="button"
            className="button button-secondary add-filter"
            onClick={() => {
              const nextKey = key.current++;
              lastAdded.current = nextKey;
              setAppliances((previous) => [
                ...previous,
                { key: nextKey, draft: newAppliance(`Aparat ${nextKey + 1}`) },
              ]);
            }}
          >
            <Plus size={17} />
            Adaugă încă un aparat
          </button>
        </section>
        <section className="panel form-panel">
          <div className="field">
            <label htmlFor="notes">
              Observații <span className="optional">(opțional)</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              value={values.notes}
              onChange={(event) =>
                setValues((previous) => ({
                  ...previous,
                  notes: event.target.value,
                }))
              }
              rows={3}
              maxLength={2000}
              placeholder="Detalii utile despre client sau accesul la locație."
            />
          </div>
        </section>
        <div className="form-actions">
          <Link href="/clienti" className="button button-secondary">
            Renunță
          </Link>
          <button className="button" type="submit" disabled={pending}>
            {pending ? "Se salvează…" : "Salvează clientul"}
          </button>
        </div>
      </div>
      <aside className="form-aside">
        <div className="aside-card">
          <span className="aside-icon">
            <CalendarDays size={25} />
          </span>
          <h3>Termene pe fiecare filtru</h3>
          <p>
            Termenul se calculează din data instalării sau schimbului și
            valabilitatea tipului ales.
          </p>
        </div>
      </aside>
    </form>
  );
}
