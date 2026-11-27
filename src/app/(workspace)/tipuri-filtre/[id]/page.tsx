import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { getFilterType } from "@/modules/filter-types/repository";
import { FilterTypeForm } from "@/modules/filter-types/type-form";
import { PageHeading } from "@/components/ui";

export const metadata = { title: "Editează tipul de filtru" };

export default async function EditFilterTypePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const type = await getFilterType(await getDb(), id);
  if (!type) notFound();
  return (
    <>
      <Link href="/tipuri-filtre" className="breadcrumb">
        Tipuri filtre / Editare
      </Link>
      <PageHeading
        title="Editează tipul de filtru"
        description="Actualizează denumirea, valabilitatea și observațiile."
      />
      <FilterTypeForm type={type} />
    </>
  );
}
