import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import type { FilterRow } from "@/modules/customers/repository";
import { formatDate, daysUntil } from "@/modules/maintenance/dates";
import { EmptyState, FilterBadge } from "./ui";
import { FilterReplacement } from "./filter-replacement";

export function FilterTable({
  rows,
  today,
  emptyTitle = "Niciun filtru",
  showReplacement = false,
}: {
  rows: FilterRow[];
  today: string;
  emptyTitle?: string;
  showReplacement?: boolean;
}) {
  if (!rows.length)
    return (
      <EmptyState icon={<SlidersHorizontal size={25} />} title={emptyTitle} />
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Client / filtru</th>
            <th>Locație</th>
            <th>Termen</th>
            <th>Stare</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((filter) => {
            const days = filter.expiresOn
              ? daysUntil(filter.expiresOn, today)
              : null;
            return (
              <tr key={filter.id}>
                <td>
                  <Link
                    href={`/clienti/${filter.customerId}`}
                    className="table-primary"
                  >
                    {filter.customerName}
                  </Link>
                  <span className="table-secondary">
                    {filter.name}
                    {filter.equipment ? ` · ${filter.equipment}` : ""}
                  </span>
                  {filter.installedOn && (
                    <span className="table-secondary">
                      Instalat / schimbat {formatDate(filter.installedOn)} ·{" "}
                      {filter.validityMonths} luni
                    </span>
                  )}
                  {filter.position && (
                    <span className="table-secondary">
                      Filtrul {filter.position}
                    </span>
                  )}
                  {!filter.filterTypeId && !filter.applianceId && (
                    <span className="table-secondary">
                      Dată de instalare necunoscută
                    </span>
                  )}
                  {showReplacement && (
                    <FilterReplacement
                      filterId={filter.id}
                      cycleId={filter.cycleId}
                      installedOn={filter.installedOn}
                      today={today}
                    />
                  )}
                </td>
                <td>
                  <span>{filter.city}</span>
                  <span className="table-secondary">{filter.address}</span>
                </td>
                <td>
                  <strong className="date-cell">
                    {filter.expiresOn
                      ? formatDate(filter.expiresOn)
                      : "De stabilit"}
                  </strong>
                  {days !== null && (
                    <span className="table-secondary">
                      {days < 0
                        ? `${Math.abs(days)} ${Math.abs(days) === 1 ? "zi" : "zile"} întârziere`
                        : days === 0
                          ? "Astăzi"
                          : `Peste ${days} ${days === 1 ? "zi" : "zile"}`}
                    </span>
                  )}
                </td>
                <td>
                  {filter.expiresOn ? (
                    <FilterBadge expiresOn={filter.expiresOn} today={today} />
                  ) : (
                    <span className="badge badge-neutral">Fără termen</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
