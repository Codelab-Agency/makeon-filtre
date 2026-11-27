import Link from "next/link";
import { cn } from "@/lib/utils";
import { getFilterStatus } from "@/modules/maintenance/dates";

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        <p className="muted heading-description">{description}</p>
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
}: {
  expiresOn: string;
  today?: string;
}) {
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

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p className="muted">{children}</p>
      {action}
    </div>
  );
}
