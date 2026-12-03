"use client";

import { useEffect, useRef } from "react";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { calculateExpiry, formatDate } from "@/modules/maintenance/dates";
import type { FilterType } from "@/modules/filter-types/repository";
import type { ApplianceDraft, LocationOption } from "./validation";

export type FilterOption = Pick<
  FilterType,
  "id" | "name" | "validityMonths" | "version" | "active"
>;

export function newAppliance(name: string): ApplianceDraft {
  return {
    name,
    installedOn: "",
    sanitationOn: "",
    filters: [{ key: "initial", filterTypeId: "", installedOn: "" }],
  };
}

export function serializeAppliance(
  value: ApplianceDraft,
  types: FilterOption[],
) {
  return {
    ...value,
    filters: value.filters.map(({ id, filterTypeId, installedOn }) => ({
      id,
      filterTypeId,
      installedOn,
      filterTypeVersion: types.find((type) => type.id === filterTypeId)
        ?.version,
    })),
  };
}

export function ApplianceFields({
  id,
  value,
  onChange,
  error,
  types,
  locations,
  allowEmptyFilters = false,
}: {
  id: string;
  value: ApplianceDraft;
  onChange: (value: ApplianceDraft) => void;
  error: (field: string) => string | undefined;
  types: FilterOption[];
  locations: LocationOption[];
  allowEmptyFilters?: boolean;
}) {
  const added = useRef<string>(null);
  useEffect(() => {
    if (added.current) {
      document.getElementById(`${id}-${added.current}-type`)?.focus();
      added.current = null;
    }
  }, [id, value.filters.length]);

  function field(
    key: string,
    label: string,
    current: string,
    update: (value: string) => void,
    date = false,
    required = false,
    issuePath = key,
  ) {
    const fieldId = `${id}-${key}`;
    const message = error(issuePath);
    return (
      <div className="field">
        <label htmlFor={fieldId}>
          {label}
          {required && <span className="required-mark"> *</span>}
        </label>
        <input
          id={fieldId}
          type={date ? "date" : "text"}
          value={current}
          min={date ? "2000-01-01" : undefined}
          max={date ? "2100-12-31" : undefined}
          maxLength={date ? undefined : 120}
          required={required}
          onChange={(event) => update(event.target.value)}
          aria-invalid={!!message}
          aria-describedby={message ? `${fieldId}-error` : undefined}
        />
        {message && (
          <p id={`${fieldId}-error`} className="field-error">
            {message}
          </p>
        )}
      </div>
    );
  }

  function updateFilter(
    index: number,
    changes: Partial<ApplianceDraft["filters"][number]>,
  ) {
    onChange({
      ...value,
      filters: value.filters.map((filter, i) =>
        i === index ? { ...filter, ...changes } : filter,
      ),
    });
  }

  return (
    <div className="grid gap-5">
      <div className="form-grid">
        {field(
          "name",
          "Denumire aparat",
          value.name,
          (name) => onChange({ ...value, name }),
          false,
          true,
        )}
        {field(
          "installedOn",
          "Data instalării aparatului",
          value.installedOn,
          (installedOn) => onChange({ ...value, installedOn }),
          true,
          true,
        )}
        <div className="field full-width">
          <label htmlFor={`${id}-location`}>Locație aparat</label>
          <select
            id={`${id}-location`}
            value={value.locationId ?? locations[0]?.id ?? ""}
            onChange={(event) =>
              onChange({ ...value, locationId: event.target.value })
            }
            aria-invalid={!!error("locationId")}
            aria-describedby={
              error("locationId") ? `${id}-location-error` : undefined
            }
          >
            {!locations.length && <option value="">Nicio locație</option>}
            {locations.map((location, index) => (
              <option key={location.id} value={location.id}>
                {[
                  location.label || `Locația ${index + 1}`,
                  location.address,
                  location.city,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            ))}
          </select>
          {error("locationId") && (
            <p id={`${id}-location-error`} className="field-error">
              {error("locationId")}
            </p>
          )}
        </div>
      </div>
      {!types.some((type) => type.active) && (
        <p className="field-error">
          <Link className="text-link" href="/tipuri-filtre/nou">
            Adaugă un tip de filtru
          </Link>
        </p>
      )}
      {error("filters") && <p className="field-error">{error("filters")}</p>}
      {value.filters.map((filter, index) => {
        const type = types.find((item) => item.id === filter.filterTypeId);
        const sameInstallation =
          filter.previous &&
          filter.previous.filterTypeId === filter.filterTypeId &&
          filter.previous.installedOn === filter.installedOn;
        const legacy = !!filter.previous && !filter.previous.filterTypeId;
        const typeId = `${id}-${filter.key}-type`;
        const typeError =
          error(`filters.${index}.filterTypeId`) ?? error(`filters.${index}`);
        let expiry =
          sameInstallation || (legacy && !type)
            ? filter.previous?.expiresOn
            : undefined;
        if (!sameInstallation && type && filter.installedOn) {
          try {
            expiry = calculateExpiry(filter.installedOn, type.validityMonths);
          } catch {
            /* The server validates the date. */
          }
        }
        return (
          <fieldset className="filter-input-card" key={filter.key}>
            <legend>Filtru {index + 1}</legend>
            {(allowEmptyFilters || value.filters.length > 1) && (
              <div className="filter-card-actions">
                <button
                  type="button"
                  className="icon-button danger"
                  aria-label={`Elimină filtrul ${index + 1}`}
                  onClick={() => {
                    onChange({
                      ...value,
                      filters: value.filters.filter(
                        (item) => item.key !== filter.key,
                      ),
                    });
                    requestAnimationFrame(() =>
                      document.getElementById(`${id}-add-filter`)?.focus(),
                    );
                  }}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="form-grid">
              <div className="field">
                <label htmlFor={typeId}>
                  Tip filtru{" "}
                  {!legacy && <span className="required-mark">*</span>}
                </label>
                <select
                  id={typeId}
                  value={filter.filterTypeId}
                  required={!legacy}
                  aria-invalid={!!typeError}
                  aria-describedby={typeError ? `${typeId}-error` : undefined}
                  onChange={(event) =>
                    updateFilter(index, { filterTypeId: event.target.value })
                  }
                >
                  <option value="">
                    {legacy
                      ? `Păstrează ${filter.previous?.name}`
                      : "Alege tipul filtrului"}
                  </option>
                  {types
                    .filter(
                      (item) =>
                        item.active ||
                        item.id === filter.previous?.filterTypeId,
                    )
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.validityMonths} luni
                      </option>
                    ))}
                </select>
                {typeError && (
                  <p id={`${typeId}-error`} className="field-error">
                    {typeError}
                  </p>
                )}
              </div>
              {field(
                `${filter.key}-date`,
                "Data instalării / ultimului schimb al filtrului",
                filter.installedOn,
                (installedOn) => updateFilter(index, { installedOn }),
                true,
                !legacy || !!filter.filterTypeId,
                `filters.${index}.installedOn`,
              )}
            </div>
            {expiry && (
              <p className="expiry-preview" aria-live="polite">
                <CalendarDays size={17} />{" "}
                <span>
                  Termen <strong>{formatDate(expiry)}</strong>
                </span>
              </p>
            )}
          </fieldset>
        );
      })}
      <button
        id={`${id}-add-filter`}
        type="button"
        className="button button-secondary justify-self-start"
        onClick={() => {
          const key = crypto.randomUUID();
          added.current = key;
          onChange({
            ...value,
            filters: [
              ...value.filters,
              { key, filterTypeId: "", installedOn: value.installedOn },
            ],
          });
        }}
      >
        <Plus size={17} />
        Adaugă filtru
      </button>
      {field(
        "sanitationOn",
        "Data igienizării (opțional)",
        value.sanitationOn,
        (sanitationOn) => onChange({ ...value, sanitationOn }),
        true,
      )}
    </div>
  );
}
