"use client";

import { CalendarCheck } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { recordFilterReplacementAction } from "@/modules/customers/actions";
import { addDays, formatDate } from "@/modules/maintenance/dates";

export function FilterReplacement({
  filterId,
  filterName,
  cycleId,
  installedOn,
  today,
  showUnavailable = false,
}: {
  filterId: string;
  filterName: string;
  cycleId: string;
  installedOn: string | null;
  today: string;
  showUnavailable?: boolean;
}) {
  const dateId = useId();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const [selectedDate, setSelectedDate] = useState({ cycleId, value: today });
  const [state, action, pending] = useActionState(
    recordFilterReplacementAction.bind(null, filterId, cycleId),
    {},
  );
  const [stateAtOpen, setStateAtOpen] = useState<typeof state>();
  const canReplace = !!installedOn && installedOn < today;
  const unavailableReason = !installedOn
    ? "Data instalării nu este completată"
    : installedOn > today
      ? "Filtrul nu a fost încă instalat"
      : "Instalat sau schimbat azi";

  useEffect(() => {
    if (!state.expiresOn) return;
    dialog.current?.close();
    if (!canReplace) feedback.current?.focus();
  }, [state, canReplace]);

  return (
    <>
      {(canReplace || showUnavailable) && (
        <button
          type="button"
          className="filter-replacement-trigger"
          disabled={!canReplace}
          aria-haspopup={canReplace ? "dialog" : undefined}
          title={canReplace ? "Înregistrează schimbul" : unavailableReason}
          onClick={() => {
            setSelectedDate({ cycleId, value: today });
            setStateAtOpen(state);
            dialog.current?.showModal();
          }}
        >
          <CalendarCheck size={17} aria-hidden="true" />
          <span className="max-[700px]:sr-only">Schimb filtru</span>
        </button>
      )}
      {installedOn === today && !state.expiresOn && (
        <span className="table-secondary filter-replacement-feedback">
          Instalat sau schimbat azi
        </span>
      )}
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="filter-replacement-dialog"
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        {canReplace && installedOn && (
          <>
            <h2 id={titleId}>Înregistrează schimbul</h2>
            <p className="table-secondary">{filterName}</p>
            <form action={action} className="filter-replacement-form">
              <div className="field">
                <label htmlFor={dateId}>Data schimbului</label>
                <input
                  id={dateId}
                  name="changedOn"
                  type="date"
                  value={
                    selectedDate.cycleId === cycleId
                      ? selectedDate.value
                      : today
                  }
                  onChange={(event) =>
                    setSelectedDate({ cycleId, value: event.target.value })
                  }
                  min={addDays(installedOn, 1)}
                  max={today}
                  required
                />
              </div>
              {state !== stateAtOpen && state.error && (
                <p role="alert" className="field-error">
                  {state.error}
                </p>
              )}
              <div className="filter-replacement-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={pending}
                  onClick={() => dialog.current?.close()}
                >
                  Renunță
                </button>
                <button className="button" disabled={pending}>
                  {pending ? "Se salvează…" : "Confirmă schimbul"}
                </button>
              </div>
            </form>
          </>
        )}
      </dialog>
      {state.expiresOn && (
        <p
          ref={feedback}
          role="status"
          tabIndex={-1}
          className="table-secondary filter-replacement-feedback"
        >
          Termen nou: {formatDate(state.expiresOn)}
        </p>
      )}
    </>
  );
}
