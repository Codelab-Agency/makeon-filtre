import Link from "next/link";
import { requireUser } from "@/lib/session";
import { FilterTypeForm } from "@/modules/filter-types/type-form";
import { PageHeading } from "@/components/ui";

export const metadata = { title: "Tip nou de filtru" };

export default async function NewFilterTypePage() {
  await requireUser();
  return (
    <>
      <Link href="/tipuri-filtre" className="breadcrumb">
        Tipuri filtre / Tip nou
      </Link>
      <PageHeading
        title="Adaugă un tip de filtru"
        description="Definește valabilitatea o singură dată. Termenele se vor calcula la fiecare instalare."
      />
      <FilterTypeForm />
    </>
  );
}
