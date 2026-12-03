"use client";

import Link from "next/link";
import { Ellipsis, Pencil } from "lucide-react";
import { useEffect, useRef } from "react";
import { RecordDeletion } from "./record-deletion";

export function CustomerActions({
  customerId,
  name,
}: {
  customerId: string;
  name: string;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const edit = `/clienti/${customerId}/editare`;
  const target = { kind: "customer", customerId } as const;

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (menu.current?.open && !event.composedPath().includes(menu.current))
        menu.current.open = false;
    }

    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  return (
    <div className="customer-actions">
      <Link
        className="button button-secondary customer-action-desktop"
        href={edit}
      >
        Editează datele
      </Link>
      <Link
        className="button button-secondary"
        href={`/clienti/${customerId}/abonament`}
      >
        Abonament și facturi
      </Link>
      <div className="customer-action-desktop">
        <RecordDeletion target={target} name={name} />
      </div>
      <details
        ref={menu}
        className="customer-action-menu"
        onKeyDown={(event) => {
          if (
            event.key !== "Escape" ||
            !event.currentTarget.open ||
            (event.target instanceof Element &&
              event.target.closest("dialog[open]"))
          )
            return;
          event.preventDefault();
          event.currentTarget.open = false;
          trigger.current?.focus();
        }}
      >
        <summary
          ref={trigger}
          className="button button-secondary customer-action-summary"
          title="Acțiuni client"
        >
          <Ellipsis size={20} aria-hidden="true" />
          <span className="sr-only">Acțiuni client</span>
        </summary>
        <div className="customer-action-popover">
          <Link className="customer-action-item" href={edit}>
            <Pencil size={17} aria-hidden="true" />
            Editează datele
          </Link>
          <RecordDeletion target={target} name={name} inMenu />
        </div>
      </details>
    </div>
  );
}
