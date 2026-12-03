"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { updateCustomerDetailsAction } from "./actions";
import {
  CustomerBillingFields,
  CustomerLocationFields,
  type BillingDraft,
} from "./customer-profile-fields";
import type { LocationInput } from "./validation";

export function CustomerDetailsEditor({
  customerId,
  version,
  initialLocations,
  initialBilling,
}: {
  customerId: string;
  version: number;
  initialLocations: LocationInput[];
  initialBilling: BillingDraft;
}) {
  const [locations, setLocations] = useState(initialLocations);
  const [billing, setBilling] = useState(initialBilling);
  const [state, action, pending] = useActionState(
    updateCustomerDetailsAction.bind(null, customerId, version),
    {},
  );
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) errorSummary.current?.focus();
  }, [state]);
  const error = (field: string) => state.errors?.[field]?.[0];

  return (
    <form action={action} className="customer-form" noValidate>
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
        <section id="locatii" className="panel form-panel grid gap-4">
          <h2>Locații</h2>
          <CustomerLocationFields
            values={locations}
            onChange={setLocations}
            error={error}
          />
        </section>
        <section className="panel form-panel grid gap-4">
          <h2>Date de facturare</h2>
          <CustomerBillingFields
            values={billing}
            onChange={setBilling}
            error={error}
          />
        </section>
        <div className="form-actions">
          <Link
            href={`/clienti/${customerId}`}
            className="button button-secondary"
          >
            Renunță
          </Link>
          <button className="button" disabled={pending}>
            {pending ? "Se salvează…" : "Salvează datele"}
          </button>
        </div>
      </div>
    </form>
  );
}
