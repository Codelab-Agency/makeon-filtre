"use client";

import { useEffect, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { bucharestSectors, isBucharest } from "./billing-address";
import type { BillingInput, LocationInput } from "./validation";

type FieldError = (field: string) => string | undefined;

export function newLocation(id: string): LocationInput {
  return { id, label: "", address: "", city: "", isNew: true };
}

export function CustomerLocationFields({
  values,
  onChange,
  error,
}: {
  values: LocationInput[];
  onChange: (locations: LocationInput[]) => void;
  error: FieldError;
}) {
  const newId = useRef<string>(null);
  useEffect(() => {
    if (newId.current) {
      document.getElementById(`location-${newId.current}-label`)?.focus();
      newId.current = null;
    }
  }, [values.length]);

  return (
    <div className="grid gap-4">
      <input type="hidden" name="locations" value={JSON.stringify(values)} />
      {error("locations") && (
        <p className="field-error">{error("locations")}</p>
      )}
      {values.map((location, index) => (
        <fieldset key={location.id} className="filter-input-card">
          <legend>
            {index === 0 ? "Locația principală" : `Locația ${index + 1}`}
          </legend>
          {location.isNew && values.length > 1 && (
            <div className="filter-card-actions">
              <button
                type="button"
                className="icon-button danger"
                aria-label={`Elimină locația ${index + 1}`}
                onClick={() => {
                  onChange(values.filter(({ id }) => id !== location.id));
                  document.getElementById("add-location")?.focus();
                }}
              >
                <Trash2 size={17} />
              </button>
            </div>
          )}
          <div className="form-grid">
            {(
              [
                ["label", "Denumire locație", 120],
                ["address", "Adresă", 250],
                ["city", "Localitate", 100],
              ] as const
            ).map(([field, label, maxLength]) => {
              const id = `location-${location.id}-${field}`;
              const message = error(`locations.${index}.${field}`);
              return (
                <div
                  className={`field ${field !== "city" ? "full-width" : ""}`}
                  key={field}
                >
                  <label htmlFor={id}>
                    {label}
                    {field !== "label" && (
                      <span className="required-mark"> *</span>
                    )}
                  </label>
                  <input
                    id={id}
                    value={location[field]}
                    maxLength={maxLength}
                    required={field !== "label"}
                    aria-invalid={!!message}
                    aria-describedby={message ? `${id}-error` : undefined}
                    onChange={(event) => {
                      const value = event.target.value;
                      onChange(
                        values.map((item) =>
                          item.id === location.id
                            ? { ...item, [field]: value }
                            : item,
                        ),
                      );
                    }}
                  />
                  {message && (
                    <p id={`${id}-error`} className="field-error">
                      {message}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
      <button
        id="add-location"
        type="button"
        className="button button-secondary justify-self-start"
        onClick={() => {
          const id = crypto.randomUUID();
          newId.current = id;
          onChange([...values, newLocation(id)]);
        }}
      >
        <Plus size={17} />
        Adaugă locație
      </button>
    </div>
  );
}

export type BillingDraft = { [Field in keyof BillingInput]: string };

export const emptyBillingDraft: BillingDraft = {
  cui: "",
  billingAddress: "",
  billingCity: "",
  billingCounty: "",
  billingCountry: "",
};

const shortBillingFields = [
  ["cui", "CUI", 32, undefined],
  ["billingCountry", "Țară", 100, "billing country-name"],
  ["billingCounty", "Județ", 100, "billing address-level1"],
  ["billingCity", "Localitate", 100, "billing address-level2"],
] as const;

export function CustomerBillingFields({
  values,
  onChange,
  error,
}: {
  values: BillingDraft;
  onChange: (values: BillingDraft) => void;
  error: FieldError;
}) {
  const hasSectors = isBucharest(values.billingCounty);

  return (
    <div className="form-grid">
      {shortBillingFields.map(([name, label, maxLength, autoComplete]) => {
        const message = error(name);
        const props = {
          id: name,
          name,
          value: values[name],
          autoComplete,
          "aria-invalid": !!message,
          "aria-describedby": message ? `${name}-error` : undefined,
        };
        function change(value: string) {
          const next = { ...values, [name]: value };
          if (name === "billingCounty" && isBucharest(value) !== hasSectors)
            next.billingCity = "";
          onChange(next);
        }
        return (
          <div className="field min-w-0" key={name}>
            <label htmlFor={name}>{label}</label>
            {name === "billingCity" && hasSectors ? (
              <select
                {...props}
                required
                onChange={(event) => change(event.target.value)}
              >
                <option value="">Alege sectorul</option>
                {bucharestSectors.map((sector) => (
                  <option key={sector} value={sector}>
                    {sector}
                  </option>
                ))}
              </select>
            ) : (
              <input
                {...props}
                maxLength={maxLength}
                onChange={(event) => change(event.target.value)}
              />
            )}
            {message && (
              <p id={`${name}-error`} className="field-error">
                {message}
              </p>
            )}
          </div>
        );
      })}
      <div className="field full-width">
        <label htmlFor="billingAddress">Adresă de facturare</label>
        <textarea
          id="billingAddress"
          name="billingAddress"
          autoComplete="billing street-address"
          rows={2}
          maxLength={500}
          value={values.billingAddress}
          onChange={(event) =>
            onChange({ ...values, billingAddress: event.target.value })
          }
          aria-invalid={!!error("billingAddress")}
          aria-describedby={
            error("billingAddress") ? "billingAddress-error" : undefined
          }
        />
        {error("billingAddress") && (
          <p id="billingAddress-error" className="field-error">
            {error("billingAddress")}
          </p>
        )}
      </div>
    </div>
  );
}
