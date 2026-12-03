import { rejectUnauthorizedCron } from "@/lib/cron";
import { getDb } from "@/db";
import { getReminderConfig } from "@/modules/notifications/config";
import { dispatchReminders } from "@/modules/notifications/delivery";
import { resendSender } from "@/modules/notifications/resend";
import { prepareReminders } from "@/modules/notifications/service";
import { todayInBucharest } from "@/modules/maintenance/dates";

export const runtime = "nodejs";
export const maxDuration = 60;

async function handler(request: Request) {
  const denied = rejectUnauthorizedCron(request);
  if (denied) return denied;
  try {
    const stopAt = Date.now() + 45_000;
    const { teamEmail, delivery } = getReminderConfig();
    const db = await getDb();
    const today = todayInBucharest();
    const result = await prepareReminders(db, today, teamEmail, stopAt);
    return Response.json({
      ...result,
      deliveryEnabled: delivery !== null,
      ...(delivery && {
        dispatch: await dispatchReminders(
          db,
          delivery.teamEmail,
          resendSender(delivery),
          today,
          stopAt,
        ),
      }),
    });
  } catch {
    return Response.json(
      { error: "Procesarea notificărilor a eșuat." },
      { status: 500 },
    );
  }
}

export { handler as GET, handler as POST };
