import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { PageHeading } from "@/components/ui";
import { getBillingCustomer } from "@/modules/billing/repository";
import { SubscriptionForm } from "@/modules/billing/subscription-form";
import {
  getOblioConfig,
  getOblioIssuingConfig,
  listOblioInvoices,
  OblioError,
  type OblioInvoice,
} from "@/modules/billing/oblio";
import { formatDate, todayInBucharest } from "@/modules/maintenance/dates";
import {
  billingMonthLabel,
  billingPeriod,
  scheduledBillingOn,
} from "@/modules/billing/schedule";
import { listBillingCycles } from "@/modules/billing/workflow";
import {
  CollectInvoiceForm,
  IssueInvoiceForm,
  ReconcileInvoiceForm,
} from "@/modules/billing/transaction-forms";

export const metadata = { title: "Abonament și facturi" };

function invoiceStatus(invoice: OblioInvoice, today: string) {
  switch (invoice.state) {
    case "paid":
      return { label: "Încasată", color: "healthy" };
    case "partial":
      return { label: "Încasată parțial", color: "upcoming" };
    case "cancelled":
      return { label: "Anulată", color: "neutral" };
    case "adjustment":
      return { label: "Regularizare", color: "neutral" };
    case "unknown":
      return { label: "De verificat", color: "neutral" };
    case "unpaid":
      return invoice.dueOn && invoice.dueOn < today
        ? { label: "Restantă", color: "overdue" }
        : { label: "Neîncasată", color: "neutral" };
  }
}

export default async function CustomerSubscriptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    salvat?: string;
    facturi?: string;
    rezultat?: string;
  }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await getDb();
  const billing = await getBillingCustomer(db, id);
  if (!billing) notFound();
  const { customer, subscription } = billing;
  const query = await searchParams;
  const path = `/clienti/${id}/abonament`;
  const config = getOblioConfig();
  const issuing = getOblioIssuingConfig();
  const code = subscription?.oblioClientCode;
  const today = todayInBucharest();
  const { period } = billingPeriod(today);
  const cycles = subscription ? await listBillingCycles(db, id) : [];
  const current = cycles.find((cycle) => cycle.period === period);
  const recorded = cycles.filter((cycle) => cycle.invoice !== "pending");
  const scheduledOn =
    subscription &&
    scheduledBillingOn(
      subscription.firstBillingMonth > period
        ? subscription.firstBillingMonth
        : today,
      subscription.billingDay,
    );
  const due =
    subscription?.active &&
    scheduledOn &&
    scheduledOn <= today &&
    (!current || current.invoice === "pending");
  const notice =
    query.rezultat === "emisa"
      ? "Factură emisă în Oblio."
      : query.rezultat === "incasata"
        ? "Încasare confirmată în Oblio."
        : query.rezultat === "verificata"
          ? "Document verificat în Oblio."
          : undefined;
  let result: Awaited<ReturnType<typeof listOblioInvoices>> | undefined;
  let invoiceError: string | undefined;
  if (config && code && query.facturi === "1") {
    try {
      result = await listOblioInvoices(code);
      result.invoices = result.invoices.filter(
        (invoice) =>
          !recorded.some(
            (cycle) =>
              cycle.companyCif === config.companyCif &&
              cycle.series === invoice.series &&
              cycle.number === invoice.number,
          ),
      );
    } catch (error) {
      invoiceError =
        error instanceof OblioError && error.kind === "rate-limit"
          ? "Oblio limitează cererile. Reîncearcă peste câteva secunde."
          : error instanceof OblioError && error.kind === "access"
            ? "Oblio a refuzat accesul. Verifică setările conexiunii."
            : "Facturile nu au putut fi preluate din Oblio.";
    }
  }

  return (
    <>
      <Link href={`/clienti/${id}`} className="breadcrumb">
        Înapoi la fișa clientului
      </Link>
      <PageHeading title="Abonament și facturi" description={customer.name} />
      {query.salvat === "1" && (
        <p className="success-notice" role="status">
          Abonament salvat.
        </p>
      )}
      {notice && (
        <p className="success-notice" role="status">
          {notice}
        </p>
      )}
      <div className="grid gap-5">
        <SubscriptionForm
          key={subscription?.version ?? 0}
          customerId={id}
          version={subscription?.version ?? 0}
          initial={{
            monthlyFeeCents: subscription
              ? (subscription.monthlyFeeCents / 100)
                  .toFixed(2)
                  .replace(".", ",")
              : "",
            firstBillingOn: subscription
              ? scheduledBillingOn(
                  subscription.firstBillingMonth,
                  subscription.billingDay,
                )
              : "",
            oblioClientCode: code ?? "",
            active: subscription?.active ?? true,
          }}
        />
        {subscription?.active && scheduledOn && (
          <section className="panel form-panel grid gap-3">
            <h2>Facturare lunară</h2>
            <p className="muted text-sm">
              {current?.invoice === "issued"
                ? `Factură emisă pentru ${billingMonthLabel(period)}.`
                : due
                  ? `De facturat · ${billingMonthLabel(period)}`
                  : `Data de facturare · ${formatDate(scheduledOn)}`}
            </p>
            {due &&
              (config && issuing && code ? (
                <IssueInvoiceForm
                  customerId={id}
                  version={subscription.version}
                  period={period}
                  today={today}
                />
              ) : (
                <p className="muted text-sm">
                  Configurează emiterea în Oblio și codul clientului.
                </p>
              ))}
          </section>
        )}
        {recorded.length > 0 && (
          <section className="panel" aria-labelledby="issued-invoices">
            <div className="panel-heading">
              <h2 id="issued-invoices">Facturi emise din Makeon</h2>
            </div>
            <div className="table-scroll">
              <table aria-label="Facturi emise din Makeon">
                <thead>
                  <tr>
                    <th>Factură</th>
                    <th>Scadență</th>
                    <th>Total</th>
                    <th>Stare</th>
                    <th>Acțiuni</th>
                  </tr>
                </thead>
                <tbody>
                  {recorded.map((cycle) => {
                    const reference =
                      cycle.number && `${cycle.series} ${cycle.number}`;
                    const canAccess = config?.companyCif === cycle.companyCif;
                    const needsCheck =
                      cycle.invoice !== "issued" ||
                      ["unknown", "sending"].includes(cycle.payment);
                    return (
                      <tr key={cycle.id}>
                        <td>
                          {reference && cycle.url ? (
                            <a
                              href={cycle.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-link"
                            >
                              {reference}
                            </a>
                          ) : (
                            (reference ?? "—")
                          )}
                          <span className="table-secondary">
                            {billingMonthLabel(cycle.period)}
                          </span>
                        </td>
                        <td>{cycle.dueOn ? formatDate(cycle.dueOn) : "—"}</td>
                        <td>
                          {cycle.totalCents === null
                            ? "—"
                            : new Intl.NumberFormat("ro-RO", {
                                style: "currency",
                                currency: "RON",
                              }).format(cycle.totalCents / 100)}
                        </td>
                        <td>
                          <span
                            className={`badge badge-${cycle.payment === "paid" ? "healthy" : needsCheck ? "upcoming" : "neutral"}`}
                          >
                            {cycle.payment === "paid"
                              ? "Încasată"
                              : needsCheck
                                ? "De verificat"
                                : "Emisă"}
                          </span>
                        </td>
                        <td>
                          {canAccess && needsCheck && (
                            <ReconcileInvoiceForm
                              customerId={id}
                              cycleId={cycle.id}
                            />
                          )}
                          {canAccess &&
                            cycle.invoice === "issued" &&
                            cycle.payment === "pending" &&
                            cycle.totalCents !== null && (
                              <CollectInvoiceForm
                                customerId={id}
                                cycleId={cycle.id}
                                totalCents={cycle.totalCents}
                                today={today}
                              />
                            )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <section className="panel" aria-labelledby="oblio-invoices">
          <div className="panel-heading flex-wrap gap-3">
            <h2 id="oblio-invoices">
              {recorded.length ? "Alte facturi Oblio" : "Facturi Oblio"}
            </h2>
            {config && code && (
              <form action={path} method="get">
                <button
                  className="button button-secondary"
                  name="facturi"
                  value="1"
                >
                  {result ? "Actualizează facturile" : "Vezi facturile"}
                </button>
              </form>
            )}
          </div>
          {invoiceError && (
            <p className="field-error px-6 py-5" role="alert">
              {invoiceError}
            </p>
          )}
          {!invoiceError && (!result || !result.invoices.length) && (
            <p className="muted px-6 py-5">
              {!config
                ? "Oblio neconfigurat."
                : !code
                  ? "Salvează codul clientului din Oblio."
                  : result
                    ? "Nu sunt facturi pentru acest client."
                    : "Facturile se preiau din Oblio la cerere."}
            </p>
          )}
          {!!result?.invoices.length && (
            <>
              <div className="table-scroll">
                <table aria-label="Facturi Oblio">
                  <thead>
                    <tr>
                      <th>Factură</th>
                      <th>Scadență</th>
                      <th>Total</th>
                      <th>Stare</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.invoices.map((invoice) => {
                      const status = invoiceStatus(invoice, today);
                      const reference = `${invoice.series} ${invoice.number}`;
                      return (
                        <tr key={invoice.key}>
                          <td>
                            {invoice.url ? (
                              <a
                                href={invoice.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-link"
                              >
                                {reference}
                              </a>
                            ) : (
                              <strong>{reference}</strong>
                            )}
                            <span className="table-secondary">
                              Emisă {formatDate(invoice.issuedOn)}
                            </span>
                          </td>
                          <td>
                            {invoice.dueOn ? formatDate(invoice.dueOn) : "—"}
                          </td>
                          <td>
                            {new Intl.NumberFormat("ro-RO", {
                              style: "currency",
                              currency: invoice.currency,
                              maximumFractionDigits: 4,
                            }).format(Number(invoice.total))}
                          </td>
                          <td>
                            <span className={`badge badge-${status.color}`}>
                              {status.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {result.capped && (
                <p className="muted px-6 py-4">
                  Sunt afișate cel mult 25 de facturi încasate și 25 neîncasate.
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
