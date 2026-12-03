import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { PageHeading } from "@/components/ui";
import { ApplianceEditor } from "@/modules/customers/appliance-editor";
import { getCustomer } from "@/modules/customers/repository";
import { listFilterTypes } from "@/modules/filter-types/repository";

export const metadata = { title: "Adaugă aparat" };

export default async function NewAppliancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await getDb();
  const [customer, types] = await Promise.all([
    getCustomer(db, id),
    listFilterTypes(db),
  ]);
  if (!customer) notFound();
  return (
    <>
      <Link href={`/clienti/${id}`} className="breadcrumb">
        Înapoi la fișa clientului
      </Link>
      <PageHeading title="Adaugă aparat" description={customer.name} />
      <ApplianceEditor
        customerId={id}
        applianceId={randomUUID()}
        types={types}
        locations={customer.locations}
        initial={{
          name: "",
          installedOn: "",
          sanitationOn: "",
          filters: [{ key: "initial", filterTypeId: "", installedOn: "" }],
        }}
      />
    </>
  );
}
