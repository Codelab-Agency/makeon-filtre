import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { PageHeading } from "@/components/ui";
import { CustomerDetailsEditor } from "@/modules/customers/customer-details-editor";
import { getCustomer } from "@/modules/customers/repository";

export const metadata = { title: "Editează datele clientului" };

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const customer = await getCustomer(await getDb(), id);
  if (!customer) notFound();
  return (
    <>
      <Link href={`/clienti/${id}`} className="breadcrumb">
        Înapoi la fișa clientului
      </Link>
      <PageHeading
        title="Editează datele clientului"
        description={customer.name}
      />
      <CustomerDetailsEditor
        customerId={id}
        version={customer.detailsVersion}
        initialLocations={customer.locations.map(
          ({ id, label, address, city }) => ({ id, label, address, city }),
        )}
        initialBilling={{
          cui: customer.cui ?? "",
          billingAddress: customer.billingAddress ?? "",
          billingCity: customer.billingCity ?? "",
          billingCounty: customer.billingCounty ?? "",
          billingCountry: customer.billingCountry ?? "",
        }}
      />
    </>
  );
}
