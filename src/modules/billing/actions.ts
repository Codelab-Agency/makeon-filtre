"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { manualDate } from "@/modules/customers/validation";
import { todayInBucharest } from "@/modules/maintenance/dates";
import { getOblioClient, getOblioConfig, getOblioIssuingConfig } from "./oblio";
import { saveSubscription } from "./repository";
import {
  billingPaymentSchema,
  subscriptionSchema,
  type SubscriptionFormState,
} from "./validation";
import {
  collectMonthlyInvoice,
  issueMonthlyInvoice,
  reconcileBillingCycle,
} from "./workflow";

export async function saveSubscriptionAction(
  customerId: string,
  version: number,
  _state: SubscriptionFormState,
  form: FormData,
): Promise<SubscriptionFormState> {
  await requireUser();
  if (
    !z.uuid().safeParse(customerId).success ||
    !Number.isSafeInteger(version) ||
    version < 0
  )
    return { message: "Clientul nu a putut fi identificat." };

  const parsed = subscriptionSchema.safeParse({
    monthlyFeeCents: form.get("monthlyFeeCents"),
    firstBillingOn: form.get("firstBillingOn"),
    oblioClientCode: form.get("oblioClientCode"),
    active: form.get("active") === "on",
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      errors[issue.path.join(".")] ??= issue.message;
    return { errors, message: "Verifică informațiile marcate." };
  }
  try {
    if (
      !(await saveSubscription(await getDb(), customerId, version, parsed.data))
    )
      return { message: "Abonamentul s-a schimbat. Reîncarcă pagina." };
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : null;
    if (
      cause &&
      typeof cause === "object" &&
      "code" in cause &&
      cause.code === "23505" &&
      "constraint" in cause &&
      cause.constraint === "subscriptions_oblio_client_code_unique"
    )
      return {
        message: "Codul Oblio este deja folosit pentru alt client.",
        errors: { oblioClientCode: "Folosește un cod unic." },
      };
    return { message: "Abonamentul nu a putut fi salvat." };
  }
  const path = `/clienti/${customerId}/abonament`;
  revalidatePath("/");
  revalidatePath(path);
  redirect(`${path}?salvat=1`);
}

export type BillingActionState = { error?: string };

function finishBillingAction(customerId: string, notice: string): never {
  const path = `/clienti/${customerId}/abonament`;
  revalidatePath("/");
  revalidatePath(path);
  redirect(`${path}?rezultat=${notice}`);
}

export async function issueMonthlyInvoiceAction(
  customerId: string,
  version: number,
  period: string,
  _state: BillingActionState,
  form: FormData,
): Promise<BillingActionState> {
  await requireUser();
  const due = manualDate.safeParse(form.get("dueOn"));
  if (!z.uuid().safeParse(customerId).success || !due.success)
    return { error: "Alege o scadență validă." };
  const auth = getOblioConfig();
  const issuing = getOblioIssuingConfig();
  if (!auth || !issuing) return { error: "Configurează emiterea în Oblio." };
  let error: string | null | undefined;
  try {
    error = await issueMonthlyInvoice(
      await getDb(),
      getOblioClient(),
      {
        companyCif: auth.companyCif,
        ...issuing,
      },
      {
        customerId,
        version,
        period,
        today: todayInBucharest(),
        dueOn: due.data,
      },
    );
  } catch {
    error = "Operațiunea nu a putut fi confirmată. Verifică factura în Oblio.";
  }
  if (error) {
    revalidatePath(`/clienti/${customerId}/abonament`);
    return { error };
  }
  finishBillingAction(customerId, "emisa");
}

export async function collectMonthlyInvoiceAction(
  customerId: string,
  cycleId: string,
  _state: BillingActionState,
  form: FormData,
): Promise<BillingActionState> {
  await requireUser();
  if (![customerId, cycleId].every((id) => z.uuid().safeParse(id).success))
    return { error: "Factura nu a putut fi identificată." };
  const input = billingPaymentSchema.safeParse(Object.fromEntries(form));
  if (!input.success)
    return { error: input.error.issues[0]?.message ?? "Verifică încasarea." };
  const auth = getOblioConfig();
  if (!auth) return { error: "Oblio nu este configurat." };
  let error: string | null;
  try {
    error = await collectMonthlyInvoice(
      await getDb(),
      getOblioClient(),
      auth.companyCif,
      customerId,
      cycleId,
      input.data,
      todayInBucharest(),
    );
  } catch {
    error = "Operațiunea nu a putut fi confirmată. Verifică soldul în Oblio.";
  }
  if (error) {
    revalidatePath(`/clienti/${customerId}/abonament`);
    return { error };
  }
  finishBillingAction(customerId, "incasata");
}

export async function reconcileInvoiceAction(
  customerId: string,
  cycleId: string,
  _state: BillingActionState,
  _form: FormData,
): Promise<BillingActionState> {
  await requireUser();
  if (![customerId, cycleId].every((id) => z.uuid().safeParse(id).success))
    return { error: "Factura nu a putut fi identificată." };
  const auth = getOblioConfig();
  if (!auth) return { error: "Oblio nu este configurat." };
  let error: string | null;
  try {
    error = await reconcileBillingCycle(
      await getDb(),
      getOblioClient(),
      auth.companyCif,
      customerId,
      cycleId,
    );
  } catch {
    return { error: "Nu am putut verifica documentul în Oblio." };
  }
  if (error) return { error };
  finishBillingAction(customerId, "verificata");
}
