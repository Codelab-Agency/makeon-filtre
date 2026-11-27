import { afterAll, afterEach, expect, it, vi } from "vitest";

vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/pglite");
  const { PGlite } = await import("@electric-sql/pglite");
  const schema = await import("@/db/schema");
  const client = new PGlite();
  return {
    getDb: async () => drizzle(client, { schema }),
    isLocalDatabase: () => true,
    close: () => client.close(),
  };
});

afterAll(async () => {
  const { close } = await vi.importMock<{ close: () => Promise<void> }>("@/db");
  await close();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  { key: "", status: 404 },
  { key: "test-fixture-substitute-dashboard-key", status: 401 },
])(
  "returns HTTP $status for an anonymous dashboard verification request",
  async ({ key, status }) => {
    vi.stubEnv("BETTER_AUTH_API_KEY", key);
    vi.stubEnv("BETTER_AUTH_URL", "http://127.0.0.1:3000");
    vi.stubEnv(
      "BETTER_AUTH_SECRET",
      "local-test-secret-for-dashboard-integration",
    );
    const { GET } = await import("../src/app/api/auth/[...all]/route");

    const base = "http://127.0.0.1:3000/api/auth";
    expect((await GET(new Request(`${base}/ok`))).status).toBe(200);
    expect((await GET(new Request(`${base}/dash/validate`))).status).toBe(
      status,
    );
  },
);
