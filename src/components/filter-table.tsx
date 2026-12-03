import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import type { FilterRow } from "@/modules/customers/repository";
import { formatDate } from "@/modules/maintenance/dates";
import { EmptyState, FilterBadge, FilterDeadline } from "./ui";
import { FilterReplacement } from "./filter-replacement";
import { RecordDeletion } from "./record-deletion";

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
            {showReplacement && <th className="filter-action-cell">Acțiuni</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((filter) => (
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
              </td>
              <td>
                <span>{filter.city}</span>
                <span className="table-secondary">{filter.address}</span>
              </td>
              <td>
                <FilterDeadline expiresOn={filter.expiresOn} today={today} />
              </td>
              <td>
                <FilterBadge expiresOn={filter.expiresOn} today={today} />
              </td>
              {showReplacement && (
                <td className="filter-action-cell">
                  <div className="record-row-actions">
                    <FilterReplacement
                      filterId={filter.id}
                      filterName={filter.name}
                      cycleId={filter.cycleId}
                      installedOn={filter.installedOn}
                      today={today}
                    />
                    <RecordDeletion
                      target={{
                        kind: "filter",
                        customerId: filter.customerId,
                        filterId: filter.id,
                      }}
                      name={filter.name}
                      context={[
                        filter.customerName,
                        filter.equipment,
                        filter.position ? `Filtrul ${filter.position}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
