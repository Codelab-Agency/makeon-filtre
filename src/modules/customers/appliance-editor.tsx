"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { addApplianceAction, updateApplianceAction } from "./actions";
import {
  ApplianceFields,
  serializeAppliance,
  type FilterOption,
} from "./appliance-fields";
import type { ApplianceDraft, LocationOption } from "./validation";

export function ApplianceEditor({
  customerId,
  applianceId,
  version,
  initial,
  types,
  locations,
}: {
  customerId: string;
  applianceId: string;
  version?: number;
  initial: ApplianceDraft;
  types: FilterOption[];
  locations: LocationOption[];
}) {
  const [draft, setDraft] = useState(initial);
  const [state, action, pending] = useActionState(
    version === undefined
      ? addApplianceAction.bind(null, customerId, applianceId)
      : updateApplianceAction.bind(null, customerId, applianceId, version),
    {},
  );
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) errorSummary.current?.focus();
  }, [state]);

  return (
    <form action={action} className="catalog-form" noValidate>
      <input
        type="hidden"
        name="appliance"
        value={JSON.stringify(serializeAppliance(draft, types))}
      />
      <section className="panel form-panel grid gap-5">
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
        <ApplianceFields
          id="edit-appliance"
          value={draft}
          types={types}
          locations={locations}
          allowEmptyFilters={version !== undefined}
          onChange={setDraft}
          error={(field) => state.errors?.[field]?.[0]}
        />
        <div className="form-actions">
          <Link
            href={`/clienti/${customerId}`}
            className="button button-secondary"
          >
            Renunță
          </Link>
          <button className="button" disabled={pending}>
            {pending ? "Se salvează…" : "Salvează aparatul"}
          </button>
        </div>
      </section>
    </form>
  );
}
