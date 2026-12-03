export const bucharestSectors = [
  "Sector 1",
  "Sector 2",
  "Sector 3",
  "Sector 4",
  "Sector 5",
  "Sector 6",
] as const;

export function isBucharest(county: string | null) {
  const normalized = county
    ?.trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  return normalized === "bucuresti" || normalized === "municipiul bucuresti";
}
