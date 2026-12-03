"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import {
  deleteRecordAction,
  type RecordDeletionState,
  type RecordDeletionTarget,
} from "@/modules/customers/actions";

const copy = {
  customer: {
    label: "Șterge client",
    title: "Ștergi clientul?",
    description:
      "Aparatele și filtrele lui dispar și nu se mai trimit notificări noi. Istoricul și facturile se păstrează.",
  },
  appliance: {
    label: "Șterge aparat",
    title: "Ștergi aparatul?",
    description: "Filtrele lui dispar și notificările pregătite se anulează.",
  },
  filter: {
    label: "Șterge filtru",
    title: "Ștergi filtrul?",
    description: "Notificările pregătite pentru acest filtru se anulează.",
  },
};

export function RecordDeletion({
  target,
  name,
  context,
  inMenu = false,
}: {
  target: RecordDeletionTarget;
  name: string;
  context?: string;
  inMenu?: boolean;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(
    deleteRecordAction.bind(null, target),
    {},
  );
  const [stateAtOpen, setStateAtOpen] = useState<RecordDeletionState>();
  const { label, title, description } = copy[target.kind];

  useEffect(() => {
    if (state.deleted) dialog.current?.close();
  }, [state]);

  return (
    <>
      <button
        type="button"
        className={
          inMenu
            ? "customer-action-item record-delete-trigger"
            : target.kind === "customer"
              ? "button button-secondary record-delete-trigger"
              : "record-delete-trigger record-delete-icon"
        }
        aria-label={`${label} ${name}`}
        aria-haspopup="dialog"
        title={label}
        onClick={() => {
          setStateAtOpen(state);
          dialog.current?.showModal();
        }}
      >
        <Trash2 size={17} aria-hidden="true" />
        {target.kind === "customer" && label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="filter-replacement-dialog"
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <h2 id={titleId}>{title}</h2>
        <div id={descriptionId}>
          <p className="table-secondary">
            {name}
            {context && ` · ${context}`}
          </p>
          <p className="mt-2 text-sm">{description}</p>
        </div>
        <form action={action} className="filter-replacement-form">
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
            <button className="button button-danger" disabled={pending}>
              {pending ? "Se șterge…" : "Șterge"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
