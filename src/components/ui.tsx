import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  daysUntil,
  formatDate,
  getFilterStatus,
} from "@/modules/maintenance/dates";

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && (
          <p className="muted heading-description">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function ButtonLink({
  href,
  children,
  secondary = false,
}: {
  href: string;
  children: React.ReactNode;
  secondary?: boolean;
}) {
  return (
    <Link href={href} className={cn("button", secondary && "button-secondary")}>
      {children}
    </Link>
  );
}

export function FilterBadge({
  expiresOn,
  today,
  installedOn,
}: {
  expiresOn: string | null;
  today?: string;
  installedOn?: string | null;
}) {
  if (installedOn && today && installedOn > today)
    return <span className="badge badge-neutral">Instalare viitoare</span>;
  if (!expiresOn)
    return <span className="badge badge-neutral">Fără termen</span>;
  const status = getFilterStatus(expiresOn, today);
  return (
    <span className={cn("badge", `badge-${status}`)}>
      {status === "overdue"
        ? "Expirat"
        : status === "upcoming"
          ? "Expiră curând"
          : "În termen"}
    </span>
  );
}

export function FilterDeadline({
  expiresOn,
  today,
}: {
  expiresOn: string | null;
  today: string;
}) {
  if (!expiresOn) return <strong className="date-cell">De stabilit</strong>;
  const days = daysUntil(expiresOn, today);
  return (
    <>
      <strong className="date-cell">{formatDate(expiresOn)}</strong>
      <span className="table-secondary">
        {days < 0
          ? `${Math.abs(days)} ${Math.abs(days) === 1 ? "zi" : "zile"} întârziere`
          : days === 0
            ? "Astăzi"
            : `Peste ${days} ${days === 1 ? "zi" : "zile"}`}
      </span>
    </>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}
