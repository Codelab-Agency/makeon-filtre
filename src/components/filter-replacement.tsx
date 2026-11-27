"use client";

import { useActionState, useId, useState } from "react";
import { recordFilterReplacementAction } from "@/modules/customers/actions";
import { addDays, formatDate } from "@/modules/maintenance/dates";

export function FilterReplacement({
  filterId,
  cycleId,
  installedOn,
  today,
}: {
  filterId: string;
  cycleId: string;
  installedOn: string | null;
  today: string;
}) {
  const dateId = useId();
  const [selectedDate, setSelectedDate] = useState({ cycleId, value: today });
  const [state, action, pending] = useActionState(
    recordFilterReplacementAction.bind(null, filterId, cycleId),
    {},
  );

  return (
    <>
      {installedOn && installedOn < today ? (
        <details key={cycleId} className="filter-replacement">
          <summary className="button button-secondary">
            Înregistrează schimbul
          </summary>
          <form action={action} className="filter-replacement-form">
            <div className="field">
              <label htmlFor={dateId}>Data schimbului</label>
              <input
                id={dateId}
                name="changedOn"
                type="date"
                value={
                  selectedDate.cycleId === cycleId ? selectedDate.value : today
                }
                onChange={(event) =>
                  setSelectedDate({ cycleId, value: event.target.value })
                }
                min={addDays(installedOn, 1)}
                max={today}
                required
              />
            </div>
            {state.error && (
              <p role="alert" className="field-error">
                {state.error}
              </p>
            )}
            <button className="button" disabled={pending}>
              {pending ? "Se salvează…" : "Confirmă schimbul"}
            </button>
          </form>
        </details>
      ) : (
        installedOn === today &&
        !state.expiresOn && (
          <span className="table-secondary">Instalat sau schimbat azi</span>
        )
      )}
      {state.expiresOn && (
        <p role="status" className="table-secondary">
          Termen nou: {formatDate(state.expiresOn)}
        </p>
      )}
    </>
  );
}
