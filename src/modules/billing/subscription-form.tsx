"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveSubscriptionAction } from "./actions";
import type { SubscriptionFormState } from "./validation";

type Draft = {
  monthlyFeeCents: string;
  firstBillingOn: string;
  oblioClientCode: string;
  active: boolean;
};

const fields = [
  {
    name: "monthlyFeeCents",
    label: "Tarif lunar total (lei)",
    type: "text",
    inputMode: "decimal",
    maxLength: 10,
    required: true,
  },
  {
    name: "firstBillingOn",
    label: "Data primei facturi",
    type: "date",
    required: true,
  },
  {
    name: "oblioClientCode",
    label: "Cod client în Oblio",
    type: "text",
    maxLength: 100,
    required: false,
  },
] as const;

export function SubscriptionForm({
  customerId,
  version,
  initial,
}: {
  customerId: string;
  version: number;
  initial: Draft;
}) {
  const [values, setValues] = useState(initial);
  const [state, action, pending] = useActionState<
    SubscriptionFormState,
    FormData
  >(saveSubscriptionAction.bind(null, customerId, version), {});
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) errorSummary.current?.focus();
  }, [state]);

  return (
    <form action={action} className="panel form-panel grid gap-5" noValidate>
      <h2>Abonament lunar</h2>
      {state.message && (
        <div
          ref={errorSummary}
          className="form-error"
          role="alert"
          tabIndex={-1}
        >
          {state.message}
        </div>
      )}
      <div className="form-grid">
        {fields.map(({ name, label, ...input }) => {
          const error = state.errors?.[name];
          return (
            <div className="field min-w-0" key={name}>
              <label htmlFor={name}>
                {label}
                {input.required && <span className="required-mark"> *</span>}
              </label>
              <input
                {...input}
                id={name}
                name={name}
                value={values[name]}
                onChange={(event) => {
                  const value = event.target.value;
                  setValues((old) => ({ ...old, [name]: value }));
                }}
                aria-invalid={!!error}
                aria-describedby={error ? `${name}-error` : undefined}
              />
              {error && (
                <p className="field-error" id={`${name}-error`}>
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="grid gap-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="active"
            checked={values.active}
            className="size-4"
            aria-describedby="subscription-status-note"
            onChange={(event) => {
              const active = event.target.checked;
              setValues((old) => ({ ...old, active }));
            }}
          />
          Abonament activ
        </label>
        <p id="subscription-status-note" className="muted text-sm">
          Doar abonamentele active apar la facturare.
        </p>
      </div>
      <div className="flex justify-end">
        <button className="button" disabled={pending}>
          {pending ? "Se salvează…" : "Salvează abonamentul"}
        </button>
      </div>
    </form>
  );
}
