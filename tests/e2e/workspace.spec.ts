import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  addDays,
  calculateExpiry,
  formatDate,
  todayInBucharest,
} from "../../src/modules/maintenance/dates";

let authenticatedCookies:
  Awaited<ReturnType<BrowserContext["cookies"]>> | undefined;

const browserErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page) ?? []).toEqual([]);
});

async function login(page: Page) {
  if (authenticatedCookies) {
    await page.context().addCookies(authenticatedCookies);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Panou", exact: true }),
    ).toBeVisible();
    return;
  }
  await page.goto("/autentificare");
  await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
  await page.getByLabel("Parolă", { exact: true }).fill("Demo-local-2026!");
  await page
    .getByRole("button", { name: "Autentificare", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Panou", exact: true }),
  ).toBeVisible();
  authenticatedCookies = await page.context().cookies();
}

test("acces intern, parolă greșită și înscriere publică închisă", async ({
  page,
  request,
}) => {
  await page.goto("/clienti");
  await expect(page).toHaveURL(/autentificare/);
  await expect(
    page.getByRole("heading", { name: "Autentificare" }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Makeon" })).toHaveJSProperty(
    "naturalWidth",
    1200,
  );
  await expect(page.getByText(/demo|mediu local/i)).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Clienți", exact: true }),
  ).not.toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
  await page.getByLabel("Parolă", { exact: true }).fill("Parola-gresita-123");
  await page
    .getByRole("button", { name: "Autentificare", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Emailul sau parola" }),
  ).toContainText("Emailul sau parola nu sunt corecte");
  const signUp = await request.post("/api/auth/sign-up/email", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: {
      name: "Test extern",
      email: "external@example.test",
      password: "Not-a-real-password-2026!",
    },
  });
  expect(signUp.ok()).toBe(false);
  expect((await request.get("/api/jobs/reminders")).status()).toBe(503);
});

test("catalogul are șase tipuri și se pot adăuga și edita altele", async ({
  page,
}, testInfo) => {
  await login(page);
  await page
    .getByRole("link", { name: "Tipuri de filtre", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tipuri de filtre", exact: true }),
  ).toBeVisible();
  const initialTypes = [
    "Sedimente",
    "Carbon activ",
    "Postcarbon",
    "Membrană osmoză",
    "Carbon bloc",
    "Remineralizare",
  ];
  for (const name of initialTypes) {
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByText(/demo|mediu local/i)).toHaveCount(0);
  await page.screenshot({
    path: `.dev/catalog-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Adaugă tip de filtru" }).click();
  const name = `Tip E2E ${testInfo.project.name}`;
  await page.getByLabel("Denumire tip").fill(name);
  await page.getByLabel("Perioadă de valabilitate").fill("3");
  await page.getByRole("button", { name: "Salvează tipul" }).click();
  await expect(page).toHaveURL(/\/tipuri-filtre$/);
  const card = page
    .locator(".catalog-card")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(card).toContainText("3 luni");
  await card.getByRole("link", { name: "Editează tipul" }).click();
  await page.getByLabel("Perioadă de valabilitate").fill("5");
  await page.getByRole("button", { name: "Salvează tipul" }).click();
  await expect(
    page.locator(".catalog-card").filter({ hasText: name }),
  ).toContainText("5 luni");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("client cu aparate diferite și date individuale pe filtre", async ({
  page,
}, testInfo) => {
  await login(page);
  await page.getByRole("link", { name: "Adaugă client", exact: true }).click();
  const name = `Client E2E ${testInfo.project.name}`;
  await page.getByLabel("Nume client sau firmă").fill(name);
  await page.getByLabel("Telefon").fill("0700000000");
  await page.getByLabel("Email", { exact: true }).fill("e2e@example.test");
  await page.getByLabel("Adresă").fill("Strada Test 22");
  await page.getByLabel("Localitate").fill("Oraș Test");
  const first = page.getByRole("group", { name: "Aparatul 1", exact: true });
  await first.getByLabel("Data instalării aparatului").fill("2026-11-20");
  await first
    .getByLabel("Tip filtru")
    .selectOption({ label: "Sedimente · 2 luni" });
  await first
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .fill("2026-12-31");
  await expect(first.locator(".expiry-preview")).toContainText("28 feb. 2027");
  await first
    .getByRole("button", { name: "Adaugă filtru", exact: true })
    .click();
  await expect(first.getByLabel("Tip filtru").nth(1)).toBeFocused();
  await first
    .getByLabel("Tip filtru")
    .nth(1)
    .selectOption({ label: "Postcarbon · 6 luni" });
  await page.getByRole("button", { name: "Adaugă încă un aparat" }).click();
  const second = page.getByRole("group", { name: "Aparatul 2", exact: true });
  await expect(second.getByLabel("Denumire aparat")).toBeFocused();
  await second.getByLabel("Data instalării aparatului").fill("2026-12-01");
  await second
    .getByLabel("Tip filtru")
    .selectOption({ label: "Carbon activ · 4 luni" });
  await second
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .fill("2026-12-02");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Salvează clientul" }).click();
  await expect(page.getByRole("status")).toContainText("Client salvat.");
  const appliance1 = page.getByRole("table", {
    name: "Filtrele aparatului Aparat 1",
  });
  const appliance2 = page.getByRole("table", {
    name: "Filtrele aparatului Aparat 2",
  });
  await expect(appliance1.locator("tbody tr")).toHaveCount(2);
  await expect(appliance2.locator("tbody tr")).toHaveCount(1);
  await expect(appliance1).toContainText("28 feb. 2027");
  await expect(appliance1).toContainText("20 mai 2027");
  await expect(appliance2).toContainText("02 apr. 2027");

  await page.getByRole("link", { name: "Editează Aparat 1" }).click();
  await page
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .first()
    .fill("2027-01-05");
  await page.getByRole("button", { name: "Salvează aparatul" }).click();
  await expect(page.getByRole("status")).toContainText("Aparat actualizat.");
  await page.reload();
  await expect(appliance1).toContainText("05 mar. 2027");
  await expect(appliance1).toContainText("20 mai 2027");
  await expect(appliance2).toContainText("02 apr. 2027");

  await page.getByRole("link", { name: "Adaugă aparat", exact: true }).click();
  await page.getByLabel("Denumire aparat").fill("Aparat 3");
  await page.getByLabel("Data instalării aparatului").fill("2027-01-07");
  await page
    .getByLabel("Tip filtru")
    .selectOption({ label: "Sedimente · 2 luni" });
  await page
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .fill("2027-01-07");
  await page.getByRole("button", { name: "Salvează aparatul" }).click();
  await expect(page.getByRole("status")).toContainText("Aparat adăugat.");
  await expect(
    page.getByRole("table", { name: "Filtrele aparatului Aparat 3" }),
  ).toContainText("07 mar. 2027");
  await page.getByRole("link", { name: "Clienți", exact: true }).click();
  await page.getByLabel("Caută după nume").fill(name);
  await page.getByRole("button", { name: "Caută", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.getByRole("cell", { name: "4 filtre" })).toBeVisible();
});

test("înregistrează schimbul din lista de filtre și din fișa clientului", async ({
  page,
}, testInfo) => {
  await login(page);
  const today = todayInBucharest();
  const installed = addDays(today, -150);
  const name = `Client schimb ${testInfo.project.name}`;
  await page.goto("/clienti/nou");
  await page.getByLabel("Nume client sau firmă").fill(name);
  await page.getByLabel("Telefon").fill("0700000000");
  await page.getByLabel("Adresă").fill("Strada Test 22");
  await page.getByLabel("Localitate").fill("Oraș Test");
  await page.getByLabel("Data instalării aparatului").fill(installed);
  await page
    .getByLabel("Tip filtru")
    .selectOption({ label: "Sedimente · 2 luni" });
  await page
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .fill(installed);
  await page
    .getByRole("button", { name: "Adaugă filtru", exact: true })
    .click();
  await page
    .getByLabel("Tip filtru")
    .nth(1)
    .selectOption({ label: "Carbon activ · 4 luni" });
  await page
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .nth(1)
    .fill(installed);
  await page.getByRole("button", { name: "Salvează clientul" }).click();
  await expect(page.getByRole("status")).toContainText("Client salvat.");

  await page.goto("/filtre?stare=overdue");
  const rows = page.getByRole("row").filter({ hasText: name });
  const sediment = rows.filter({ hasText: "Sedimente" });
  await sediment.getByText("Înregistrează schimbul", { exact: true }).click();
  await expect(sediment.getByLabel("Data schimbului")).toHaveValue(today);
  await sediment.getByRole("button", { name: "Confirmă schimbul" }).click();
  await expect(sediment).toHaveCount(0);
  await expect(rows).toHaveCount(1);
  await rows.getByRole("link", { name, exact: true }).click();

  const appliance = page.getByRole("table", {
    name: "Filtrele aparatului Aparat 1",
  });
  const carbon = appliance.getByRole("row").filter({ hasText: "Carbon activ" });
  await expect(carbon).toContainText(formatDate(calculateExpiry(installed, 4)));
  await carbon.getByText("Înregistrează schimbul", { exact: true }).click();
  const yesterday = addDays(today, -1);
  await carbon.getByLabel("Data schimbului").fill(yesterday);
  await carbon.getByRole("button", { name: "Confirmă schimbul" }).click();
  await expect(carbon.getByRole("status")).toContainText(
    formatDate(calculateExpiry(yesterday, 4)),
  );
  await carbon.getByText("Înregistrează schimbul", { exact: true }).click();
  await expect(carbon.getByLabel("Data schimbului")).toHaveValue(today);
  await page.reload();
  await expect(carbon).toContainText(formatDate(calculateExpiry(yesterday, 4)));
  await expect(
    appliance.getByRole("row").filter({ hasText: "Sedimente" }),
  ).toContainText(formatDate(calculateExpiry(today, 2)));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("validarea păstrează datele formularului", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: "Adaugă client", exact: true }).click();
  await page.getByLabel("Nume client sau firmă").fill("Client de verificare");
  await page.getByRole("button", { name: "Salvează clientul" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Verifică informațiile" }),
  ).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "Verifică informațiile" }),
  ).toBeFocused();
  await expect(page.getByLabel("Nume client sau firmă")).toHaveValue(
    "Client de verificare",
  );
  await expect(page.getByLabel("Telefon", { exact: false })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.getByRole("button", { name: "Deconectare", exact: true }).click();
  await expect(page).toHaveURL(/autentificare/);
  await page.goto("/clienti");
  await expect(page).toHaveURL(/autentificare/);
  authenticatedCookies = undefined;
});

test("notificările rămân în pregătire și ambele emailuri se pot vedea", async ({
  page,
}, testInfo) => {
  await login(page);
  await page.getByRole("link", { name: "Notificări", exact: true }).click();
  await expect(
    page.getByText("Trimiterea emailurilor este dezactivată."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Actualizează lista" }).click();
  await expect(
    page.getByText("Pregătit", { exact: true }).first(),
  ).toBeVisible();
  const count = await page.locator("tbody tr").count();
  await page.getByRole("button", { name: "Actualizează lista" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(count);
  const notification = page
    .getByRole("row")
    .filter({ hasText: "Client Nord" })
    .first();
  await notification.getByRole("link", { name: "Vezi emailurile" }).click();
  const customerEmail = page.frameLocator('iframe[title="Email către client"]');
  await expect(
    customerEmail.getByText(
      "Echipa Makeon vă va contacta pentru a programa revizia.",
    ),
  ).toBeVisible();
  await expect(
    customerEmail.getByText("Client Nord", { exact: true }),
  ).toBeVisible();
  const teamEmail = page.frameLocator('iframe[title="Email către echipă"]');
  await expect(
    teamEmail.getByText("Client Nord necesită programare pentru revizie."),
  ).toBeVisible();
  await expect(
    teamEmail.getByText("client1@example.test", { exact: true }),
  ).toBeVisible();
  const customerLink = teamEmail.getByRole("link", {
    name: "Deschide fișa clientului",
  });
  await expect(customerLink).toBeVisible();
  await page.screenshot({
    path: `.dev/reminder-emails-${testInfo.project.name}.png`,
    fullPage: true,
  });
});
