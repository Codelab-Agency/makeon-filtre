"use client";

import { useActionState, useState } from "react";
import {
  collectMonthlyInvoiceAction,
  issueMonthlyInvoiceAction,
  reconcileInvoiceAction,
  type BillingActionState,
} from "./actions";

function Feedback({ state }: { state: BillingActionState }) {
  return state.error ? (
    <p className="field-error" role="alert">
      {state.error}
    </p>
  ) : null;
}

export function IssueInvoiceForm({
  customerId,
  version,
  period,
  today,
}: {
  customerId: string;
  version: number;
  period: string;
  today: string;
}) {
  const [dueOn, setDueOn] = useState("");
  const [state, action, pending] = useActionState(
    issueMonthlyInvoiceAction.bind(null, customerId, version, period),
    {},
  );
  return (
    <form action={action} className="grid gap-3">
      <div className="field max-w-xs">
        <label htmlFor="invoice-due-on">Scadență</label>
        <input
          id="invoice-due-on"
          name="dueOn"
          type="date"
          min={today}
          value={dueOn}
          onChange={(event) => setDueOn(event.target.value)}
          required
        />
      </div>
      <Feedback state={state} />
      <button className="button justify-self-start" disabled={pending}>
        {pending ? "Se emite…" : "Emite factura în Oblio"}
      </button>
    </form>
  );
}

export function CollectInvoiceForm({
  customerId,
  cycleId,
  totalCents,
  today,
}: {
  customerId: string;
  cycleId: string;
  totalCents: number;
  today: string;
}) {
  const [paymentType, setPaymentType] = useState("");
  const [reference, setReference] = useState("");
  const [value, setValue] = useState(
    (totalCents / 100).toFixed(2).replace(".", ","),
  );
  const [paidOn, setPaidOn] = useState(today);
  const [state, action, pending] = useActionState(
    collectMonthlyInvoiceAction.bind(null, customerId, cycleId),
    {},
  );
  return (
    <details>
      <summary className="text-link cursor-pointer">
        Marchează ca încasată
      </summary>
      <form action={action} className="mt-3 grid gap-2 min-w-48">
        <div className="field">
          <label htmlFor={`payment-type-${cycleId}`}>Tipul încasării</label>
          <select
            id={`payment-type-${cycleId}`}
            name="type"
            value={paymentType}
            onChange={(event) => setPaymentType(event.target.value)}
            required
          >
            <option value="">Alege tipul</option>
            <option value="Ordin de plata">Transfer bancar</option>
            <option value="Card">Card</option>
            <option value="Chitanta">Chitanță</option>
            <option value="Bon fiscal">Bon fiscal</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={`payment-reference-${cycleId}`}>
            {paymentType === "Chitanta"
              ? "Seria chitanței"
              : "Referința plății"}
          </label>
          <input
            id={`payment-reference-${cycleId}`}
            name="reference"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            maxLength={100}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`payment-amount-${cycleId}`}>
            Sumă încasată (lei)
          </label>
          <input
            id={`payment-amount-${cycleId}`}
            name="valueCents"
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={10}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`payment-date-${cycleId}`}>Data încasării</label>
          <input
            id={`payment-date-${cycleId}`}
            name="paidOn"
            type="date"
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
            max={today}
            required
          />
        </div>
        <Feedback state={state} />
        <button
          className="button button-secondary justify-self-start"
          disabled={pending}
        >
          {pending ? "Se confirmă…" : "Confirmă încasarea"}
        </button>
      </form>
    </details>
  );
}

export function ReconcileInvoiceForm({
  customerId,
  cycleId,
}: {
  customerId: string;
  cycleId: string;
}) {
  const [state, action, pending] = useActionState(
    reconcileInvoiceAction.bind(null, customerId, cycleId),
    {},
  );
  return (
    <form action={action} className="grid gap-2">
      <button className="button button-secondary" disabled={pending}>
        {pending ? "Se verifică…" : "Verifică în Oblio"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
