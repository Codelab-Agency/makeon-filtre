import { randomUUID } from "node:crypto";
import Link from "next/link";
import { CustomerForm } from "@/modules/customers/customer-form";
import { PageHeading } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getDb } from "@/db";
import { listFilterTypes } from "@/modules/filter-types/repository";

export const metadata = { title: "Adaugă client" };

export default async function NewCustomerPage() {
  await requireUser();
  const types = await listFilterTypes(await getDb());
  return (
    <>
      <Link href="/clienti" className="breadcrumb">
        Clienți / Client nou
      </Link>
      <PageHeading
        title="Adaugă un client"
        description="Completează datele clientului, apoi adaugă aparatele și filtrele fiecăruia."
      />
      <CustomerForm submissionId={randomUUID()} types={types} />
    </>
  );
}
