import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { prepareReminders } from "@/modules/notifications/service";

export const runtime = "nodejs";

async function handler(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32)
    return Response.json(
      { error: "Automatizarea nu este configurată." },
      { status: 503 },
    );
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return Response.json({ error: "Acces neautorizat." }, { status: 401 });
  try {
    return Response.json({
      ...(await prepareReminders(await getDb())),
      deliveryEnabled: false,
    });
  } catch {
    return Response.json(
      { error: "Pregătirea notificărilor a eșuat." },
      { status: 500 },
    );
  }
}

export { handler as GET, handler as POST };
