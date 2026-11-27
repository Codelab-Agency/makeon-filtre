import { describe, expect, it } from "vitest";
import {
  calculateExpiry,
  daysUntil,
  getFilterStatus,
  todayInBucharest,
} from "../src/modules/maintenance/dates";
import { applianceSchema } from "../src/modules/customers/validation";

describe("calculul expirării din tip și instalare", () => {
  it.each([
    ["2026-11-20", 2, "2027-01-20"],
    ["2026-11-20", 4, "2027-03-20"],
    ["2026-11-20", 6, "2027-05-20"],
    ["2026-12-31", 2, "2027-02-28"],
    ["2027-12-31", 2, "2028-02-29"],
    ["2028-02-29", 12, "2029-02-28"],
    ["2026-08-31", 1, "2026-09-30"],
  ])("%s + %i luni = %s", (installed, months, expected) =>
    expect(calculateExpiry(installed, months)).toBe(expected),
  );

  it.each([
    ["2026-02-30", 2],
    ["2026-13-01", 2],
    ["2026-01-01", 0],
    ["2026-01-01", 1.5],
  ])("respinge intrări imposibile: %s / %i", (date, months) =>
    expect(() => calculateExpiry(String(date), Number(months))).toThrow(),
  );

  it("folosește ziua României la limita de miezul nopții", () => {
    expect(todayInBucharest(new Date("2026-11-26T22:30:00Z"))).toBe(
      "2026-11-27",
    );
    expect(todayInBucharest(new Date("2026-07-01T21:30:00Z"))).toBe(
      "2026-07-02",
    );
  });

  it("tratează termenul de azi ca apropiat, fără decalaj DST", () => {
    expect(getFilterStatus("2026-03-29", "2026-03-29")).toBe("upcoming");
    expect(getFilterStatus("2026-03-28", "2026-03-29")).toBe("overdue");
    expect(daysUntil("2026-03-30", "2026-03-28")).toBe(2);
    expect(getFilterStatus("2026-04-13", "2026-03-29")).toBe("healthy");
  });

  it("verifică data fiecărui filtru și permite configurații de mărimi diferite", () => {
    const filter = {
      filterTypeId: crypto.randomUUID(),
      filterTypeVersion: 1,
      installedOn: "2026-11-20",
    };
    const draft = {
      name: "Aparat test",
      installedOn: "2026-11-20",
      sanitationOn: "",
      filters: [filter],
    };
    expect(applianceSchema.parse(draft).filters).toHaveLength(1);
    expect(
      applianceSchema.parse({ ...draft, filters: Array(7).fill(filter) })
        .filters,
    ).toHaveLength(7);
    expect(
      applianceSchema.safeParse({
        ...draft,
        filters: [{ ...filter, installedOn: "2026-11-31" }],
      }).success,
    ).toBe(false);
  });
});
