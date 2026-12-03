import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { PageHeading } from "@/components/ui";
import { ApplianceEditor } from "@/modules/customers/appliance-editor";
import {
  getAppliance,
  listCustomerLocations,
} from "@/modules/customers/repository";
import { listFilterTypes } from "@/modules/filter-types/repository";

export const metadata = { title: "Editează aparatul" };

export default async function EditAppliancePage({
  params,
}: {
  params: Promise<{ id: string; applianceId: string }>;
}) {
  await requireUser();
  const { id, applianceId } = await params;
  if (
    !z.uuid().safeParse(id).success ||
    !z.uuid().safeParse(applianceId).success
  )
    notFound();
  const db = await getDb();
  const [appliance, types, locations] = await Promise.all([
    getAppliance(db, id, applianceId),
    listFilterTypes(db),
    listCustomerLocations(db, id),
  ]);
  if (!appliance) notFound();
  return (
    <>
      <Link href={`/clienti/${id}`} className="breadcrumb">
        Înapoi la fișa clientului
      </Link>
      <PageHeading title={`Editează ${appliance.name}`} />
      <ApplianceEditor
        customerId={id}
        applianceId={applianceId}
        version={appliance.version}
        types={types}
        locations={locations}
        initial={{
          name: appliance.name,
          locationId: appliance.locationId,
          installedOn: appliance.installedOn,
          filters: appliance.filters.map((filter) => ({
            key: filter.id,
            id: filter.id,
            filterTypeId: filter.filterTypeId ?? "",
            installedOn: filter.installedOn ?? "",
            previous: filter,
          })),
          sanitationOn: appliance.sanitationOn ?? "",
        }}
      />
    </>
  );
}
