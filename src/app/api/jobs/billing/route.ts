import { getDb } from "@/db";
import { rejectUnauthorizedCron } from "@/lib/cron";
import {
  getBillingNoticeConfig,
  sendBillingNotices,
} from "@/modules/billing/notices";
import { todayInBucharest } from "@/modules/maintenance/dates";
import { resendSender } from "@/modules/notifications/resend";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const denied = rejectUnauthorizedCron(request);
  if (denied) return denied;
  const config = getBillingNoticeConfig();
  if (!config) return Response.json({ enabled: false });
  try {
    return Response.json({
      enabled: true,
      ...(await sendBillingNotices(
        await getDb(),
        resendSender(config),
        config,
        todayInBucharest(),
      )),
    });
  } catch {
    return Response.json(
      { error: "Notificările de facturare nu au putut fi verificate." },
      { status: 500 },
    );
  }
}
