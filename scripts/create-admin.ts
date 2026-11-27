import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { getConnection } from "../src/db";
import { account, user } from "../src/db/schema";

config({ path: ".env.local", quiet: true });

async function main() {
  const input = z
    .object({
      name: z.string().trim().min(2),
      email: z.email().transform((value) => value.toLowerCase()),
      password: z.string().min(12).max(128),
    })
    .safeParse({
      name: process.env.BOOTSTRAP_ADMIN_NAME,
      email: process.env.BOOTSTRAP_ADMIN_EMAIL,
      password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    });
  if (!input.success)
    throw new Error(
      "Configurează privat BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL și BOOTSTRAP_ADMIN_PASSWORD (minimum 12 caractere) în .env.local.",
    );
  const connection = await getConnection();
  try {
    const [existing] = await connection.db
      .select()
      .from(user)
      .where(eq(user.email, input.data.email))
      .limit(1);
    if (existing)
      throw new Error("Contul există deja. Parola sa nu a fost modificată.");
    const password = await hashPassword(input.data.password);
    const id = randomUUID();
    await connection.db.transaction(async (tx) => {
      await tx.insert(user).values({
        id,
        name: input.data.name,
        email: input.data.email,
        emailVerified: true,
      });
      await tx.insert(account).values({
        id: randomUUID(),
        userId: id,
        accountId: id,
        providerId: "credential",
        password,
      });
    });
    console.log(
      "Contul intern a fost creat. Elimină variabilele BOOTSTRAP_ADMIN din .env.local.",
    );
  } finally {
    await connection.close();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error && /Configurează|Contul există/.test(error.message)
      ? error.message
      : "Contul nu a putut fi creat. Verifică baza de date.",
  );
  process.exitCode = 1;
});
