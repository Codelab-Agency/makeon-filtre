import { getAuth } from "@/lib/auth";

async function handler(request: Request) {
  try {
    return await (await getAuth()).handler(request);
  } catch {
    return Response.json(
      {
        message:
          "Autentificarea nu este configurată. Contactează administratorul.",
      },
      { status: 503 },
    );
  }
}

export { handler as GET, handler as POST };
