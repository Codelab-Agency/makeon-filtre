import { timingSafeEqual } from "node:crypto";

export function rejectUnauthorizedCron(request: Request) {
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
  return null;
}
