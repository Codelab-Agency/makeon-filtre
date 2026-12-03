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

async function addSecondaryLocation(page: Page) {
  const secondary = page.getByRole("group", { name: "Locația 2", exact: true });
  const add = page.getByRole("button", { name: "Adaugă locație", exact: true });
  await expect(async () => {
    if (!(await secondary.isVisible())) await add.click();
    await expect(secondary).toBeVisible({ timeout: 750 });
  }).toPass({ timeout: 15_000 });
  return secondary;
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
  const secondary = await addSecondaryLocation(page);
  await expect(secondary.getByLabel("Denumire locație")).toBeFocused();
  const name = `Client E2E ${testInfo.project.name}`;
  await page.getByLabel("Nume client sau firmă").fill(name);
  await page.getByLabel("Telefon").fill("0700000000");
  await page.getByLabel("Email", { exact: true }).fill("e2e@example.test");
  await page.getByLabel("CUI", { exact: true }).fill("RO12345678");
  await page.getByLabel("Țară", { exact: true }).fill("România");
  await page.getByLabel("Județ", { exact: true }).fill("Brașov");
  await page.locator("#billingCity").fill("Râșnov");
  await page.getByLabel("Adresă de facturare").fill("Bulevardul Facturare 3");
  const primary = page.getByRole("group", { name: "Locația principală" });
  await primary.getByLabel("Adresă").fill("Strada Test 22");
  await primary.getByLabel("Localitate").fill("Oraș Test");
  await secondary.getByLabel("Denumire locație").fill("Atelier");
  await secondary.getByLabel("Adresă").fill("Strada Atelierului 5");
  await secondary.getByLabel("Localitate").fill("Oraș Atelier");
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
  await second.getByLabel("Locație aparat").selectOption({
    label: "Atelier · Strada Atelierului 5 · Oraș Atelier",
  });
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
  await expect(page.getByText("CUI RO12345678")).toBeVisible();
  await expect(page.getByText("Bulevardul Facturare 3")).toBeVisible();
  await expect(
    page.getByText("Râșnov, Brașov, România", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("article", { name: "Aparat 1", exact: true }),
  ).toContainText("Strada Test 22");
  await expect(
    page.getByRole("article", { name: "Aparat 2", exact: true }),
  ).toContainText("Strada Atelierului 5");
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
  await expect(
    page.getByLabel("Locație aparat").locator("option:checked"),
  ).toContainText("Strada Test 22");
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

test("adaugă un sediu pe un client existent și mută aparatul", async ({
  page,
}, testInfo) => {
  await login(page);
  const [name, primaryAddress] =
    testInfo.project.name === "desktop"
      ? ["Client Sud", "Aleea Parcului 7"]
      : ["Atelier Vest", "Strada Castanilor 3"];
  await page.goto(`/clienti?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name, exact: true }).click();
  await page.getByRole("link", { name: "Adaugă locație", exact: true }).click();
  const site = await addSecondaryLocation(page);
  await site.getByLabel("Denumire locație").fill("Birou Nord");
  await site.getByLabel("Adresă").fill("Strada Biroului 6");
  await site.getByLabel("Localitate").fill("Oraș Birou");
  await page.getByLabel("CUI", { exact: true }).fill("RO86753210");
  await page.getByLabel("Țară", { exact: true }).fill("România");
  const county = page.getByLabel("Județ", { exact: true });
  await county.fill("Sibiu");
  await page.locator("#billingCity").fill("Sibiu");
  await county.fill("Bucuresti");
  const sector = page.getByRole("combobox", {
    name: "Localitate",
    exact: true,
  });
  await expect(sector).toHaveValue("");
  await expect(sector.locator("option")).toHaveText([
    "Alege sectorul",
    "Sector 1",
    "Sector 2",
    "Sector 3",
    "Sector 4",
    "Sector 5",
    "Sector 6",
  ]);
  await page.getByRole("button", { name: "Salvează datele" }).click();
  await expect(
    page.getByText("Alege un sector din București.", { exact: true }),
  ).toBeVisible();
  await sector.selectOption("Sector 6");
  await page.getByLabel("Adresă de facturare").fill("Strada Facturării 24");
  await page.getByRole("button", { name: "Salvează datele" }).click();
  await expect(page.getByRole("status")).toContainText("Date salvate.");
  await expect(page.getByText("CUI RO86753210")).toBeVisible();
  await expect(page.getByText("Strada Facturării 24")).toBeVisible();
  await expect(
    page.getByText("Sector 6, București, România", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Adaugă aparat", exact: true }).click();
  for (const [firstLabel, secondLabel] of [
    ["Denumire aparat", "Data instalării aparatului"],
    ["Tip filtru", "Data instalării / ultimului schimb al filtrului"],
  ]) {
    const [first, second] = await Promise.all([
      page.getByLabel(firstLabel).boundingBox(),
      page.getByLabel(secondLabel).boundingBox(),
    ]);
    expect(first && second).toBeTruthy();
    if (testInfo.project.name === "desktop")
      expect(second!.y).toBeCloseTo(first!.y, 0);
    else expect(second!.y).toBeGreaterThan(first!.y + first!.height);
  }
  await page.getByLabel("Denumire aparat").fill("Aparat de birou");
  const dropdown = page.getByLabel("Locație aparat");
  await expect(dropdown.locator("option")).toHaveCount(2);
  await dropdown.selectOption({
    label: "Birou Nord · Strada Biroului 6 · Oraș Birou",
  });
  await page.getByLabel("Data instalării aparatului").fill("2026-10-10");
  await page
    .getByLabel("Tip filtru")
    .selectOption({ label: "Sedimente · 2 luni" });
  await page
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .fill("2026-10-10");
  await page.getByRole("button", { name: "Salvează aparatul" }).click();
  await expect(page.getByRole("status")).toContainText("Aparat adăugat.");
  const card = page.getByRole("article", { name: "Aparat de birou" });
  await expect(card).toContainText("Strada Biroului 6");
  const editAppliance = card.getByRole("link", {
    name: "Editează Aparat de birou",
  });
  await expect(editAppliance).toHaveClass(/button-secondary/);
  const editLabel = editAppliance.getByText("Editează aparatul", {
    exact: true,
  });
  if (testInfo.project.name === "mobile") {
    await expect(editLabel).toBeHidden();
    expect(await editAppliance.boundingBox()).toMatchObject({
      width: 44,
      height: 44,
    });
  } else {
    await expect(editLabel).toBeVisible();
  }
  await editAppliance.click();
  await expect(dropdown.locator("option:checked")).toContainText("Birou Nord");
  await dropdown.selectOption({ index: 0 });
  await page.getByRole("button", { name: "Salvează aparatul" }).click();
  await expect(page.getByRole("status")).toContainText("Aparat actualizat.");
  await page.reload();
  await expect(card).toContainText(primaryAddress);
  await expect(card).toContainText("10 dec. 2026");
  await expect(page.getByText("Strada Facturării 24")).toBeVisible();
  if (testInfo.project.name === "mobile")
    await page.locator(".customer-action-summary").click();
  await page
    .getByRole("link", { name: "Editează datele", exact: true })
    .click();
  await expect(county).toHaveValue("București");
  await expect(sector).toHaveValue("Sector 6");
});

test("configurează abonamentul lunar fără a emite facturi", async ({
  page,
}, testInfo) => {
  const fixtureId =
    testInfo.project.name === "desktop"
      ? "00000000-0000-4000-8000-000000000001"
      : "00000000-0000-4000-8000-000000000002";
  const path = `/clienti/${fixtureId}/abonament`;
  await page.goto(path);
  await expect(page).toHaveURL(/\/autentificare/);
  await login(page);
  await page.goto(`/clienti/${fixtureId}`);
  await page
    .getByRole("link", { name: "Abonament și facturi", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Abonament și facturi", exact: true }),
  ).toBeVisible();
  const tariff = page.getByLabel("Tarif lunar total (lei)");
  await tariff.fill("0");
  await page.getByLabel("Data primei facturi").fill("2027-01-15");
  const submit = page.getByRole("button", { name: "Salvează abonamentul" });
  await submit.click();
  await expect(
    page.getByText("Tariful lunar trebuie să fie mai mare ca zero.", {
      exact: true,
    }),
  ).toBeVisible();
  await tariff.fill("149,95");
  await page
    .getByLabel("Cod client în Oblio")
    .fill(`TEST-${testInfo.project.name}`);
  await submit.click();
  await expect(page.getByRole("status")).toContainText("Abonament salvat.");
  await page.goto(path);
  await expect(tariff).toHaveValue("149,95");
  await expect(page.getByLabel("Data primei facturi")).toHaveValue(
    "2027-01-15",
  );
  await expect(page.getByLabel("Cod client în Oblio")).toHaveValue(
    `TEST-${testInfo.project.name}`,
  );
  await expect(
    page.getByText("Oblio neconfigurat.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Vezi facturile" }),
  ).toHaveCount(0);
  await page.getByLabel("Data primei facturi").fill(todayInBucharest());
  await submit.click();
  await expect(page.getByRole("status")).toContainText("Abonament salvat.");
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "De facturat", exact: true }),
  ).toBeVisible();
  await page.locator(`a[href="${path}"]`).click();
  await expect(
    page.getByText("Configurează emiterea în Oblio și codul clientului."),
  ).toBeVisible();
  await page.getByRole("checkbox", { name: "Abonament activ" }).uncheck();
  await submit.click();
  await expect(page.getByRole("status")).toContainText("Abonament salvat.");
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Abonament activ" }),
  ).not.toBeChecked();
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
  const location = page.getByRole("group", { name: "Locația principală" });
  await location.getByLabel("Adresă").fill("Strada Test 22");
  await location.getByLabel("Localitate").fill("Oraș Test");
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
  const futureInstallation = addDays(today, 5);
  await page
    .getByRole("button", { name: "Adaugă filtru", exact: true })
    .click();
  await page
    .getByLabel("Tip filtru")
    .nth(2)
    .selectOption({ label: "Postcarbon · 6 luni" });
  await page
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .nth(2)
    .fill(futureInstallation);
  await page.getByRole("button", { name: "Salvează clientul" }).click();
  await expect(page.getByRole("status")).toContainText("Client salvat.");

  await page.goto("/filtre?stare=overdue");
  const rows = page.getByRole("row").filter({ hasText: name });
  const sediment = rows.filter({ hasText: "Sedimente" });
  const trigger = sediment
    .getByRole("cell")
    .last()
    .getByRole("button", { name: "Schimb filtru", exact: true });
  const dialog = page.getByRole("dialog", { name: "Înregistrează schimbul" });
  await expect(trigger).toBeInViewport();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Data schimbului")).toHaveValue(today);
  await expect(dialog.getByText("Sedimente", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole("button", { name: "Confirmă schimbul" }).click();
  await expect(sediment).toHaveCount(0);
  await expect(rows).toHaveCount(1);
  await rows.getByRole("link", { name, exact: true }).click();

  const appliance = page.getByRole("table", {
    name: "Filtrele aparatului Aparat 1",
  });
  await expect(
    appliance.getByRole("columnheader", { name: "Stare" }),
  ).toBeVisible();
  const planned = appliance.getByRole("row").filter({ hasText: "Postcarbon" });
  await expect(planned).toContainText(formatDate(futureInstallation));
  await expect(planned).toContainText("Instalare viitoare");
  await expect(
    planned.getByRole("button", { name: "Schimb filtru" }),
  ).toBeDisabled();
  const carbon = appliance.getByRole("row").filter({ hasText: "Carbon activ" });
  await expect(carbon).toContainText(formatDate(calculateExpiry(installed, 4)));
  await expect(carbon).toContainText(/\d+ zile întârziere/);
  await expect(carbon.getByText("Expirat", { exact: true })).toBeVisible();
  const carbonTrigger = carbon.getByRole("button", { name: "Schimb filtru" });
  await carbonTrigger.click();
  const yesterday = addDays(today, -1);
  await dialog.getByLabel("Data schimbului").fill(yesterday);
  await dialog.getByRole("button", { name: "Confirmă schimbul" }).click();
  await expect(carbon.getByRole("status")).toContainText(
    formatDate(calculateExpiry(yesterday, 4)),
  );
  await carbonTrigger.click();
  await expect(dialog.getByLabel("Data schimbului")).toHaveValue(today);
  await dialog.getByRole("button", { name: "Renunță", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(carbon).toContainText(formatDate(calculateExpiry(yesterday, 4)));
  await expect(carbon.getByText("În termen", { exact: true })).toBeVisible();
  await expect(
    appliance.getByRole("row").filter({ hasText: "Sedimente" }),
  ).toContainText(formatDate(calculateExpiry(today, 2)));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("elimină filtre în editor și șterge aparatul și clientul cu confirmare", async ({
  page,
}, testInfo) => {
  await login(page);
  const name = `Client ștergere ${testInfo.project.name}`;
  await page.goto("/clienti/nou");
  await page.getByLabel("Nume client sau firmă").fill(name);
  await page.getByLabel("Telefon").fill("0700000000");
  const primary = page.getByRole("group", { name: "Locația principală" });
  await primary.getByLabel("Adresă").fill("Strada Test 9");
  await primary.getByLabel("Localitate").fill("Sibiu");
  const first = page.getByRole("group", { name: "Aparatul 1", exact: true });
  await first.getByLabel("Denumire aparat").fill("Aparat păstrat");
  await first.getByLabel("Data instalării aparatului").fill("2025-01-01");
  await first
    .getByLabel("Tip filtru")
    .selectOption({ label: "Sedimente · 2 luni" });
  await first
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .fill("2025-01-01");
  await first
    .getByRole("button", { name: "Adaugă filtru", exact: true })
    .click();
  await first
    .getByLabel("Tip filtru")
    .nth(1)
    .selectOption({ label: "Postcarbon · 6 luni" });
  await page.getByRole("button", { name: "Adaugă încă un aparat" }).click();
  const second = page.getByRole("group", { name: "Aparatul 2", exact: true });
  await second.getByLabel("Denumire aparat").fill("Aparat de șters");
  await second.getByLabel("Data instalării aparatului").fill("2025-01-01");
  await second
    .getByLabel("Tip filtru")
    .selectOption({ label: "Carbon activ · 4 luni" });
  await second
    .getByLabel("Data instalării / ultimului schimb al filtrului")
    .fill("2025-01-01");
  await page.getByRole("button", { name: "Salvează clientul" }).click();
  await expect(page.getByRole("status")).toContainText("Client salvat.");
  const customerPath = new URL(page.url()).pathname;

  await page.goto("/filtre");
  const customerRows = page.getByRole("row").filter({
    has: page.getByRole("link", { name, exact: true }),
  });
  const targetRow = customerRows.filter({ hasText: "Sedimente" });
  await expect(targetRow).toBeVisible();
  await expect(
    targetRow.getByRole("button", { name: /Șterge filtru/ }),
  ).toHaveCount(0);

  await page.goto(customerPath);
  const retained = page.getByRole("article", {
    name: "Aparat păstrat",
    exact: true,
  });
  const removed = page.getByRole("article", {
    name: "Aparat de șters",
    exact: true,
  });
  const appliancePath = (await removed.getByRole("link").getAttribute("href"))!;
  const edit = retained.getByRole("link", { name: "Editează Aparat păstrat" });
  await expect(retained).toContainText("Postcarbon");
  await expect(retained).toContainText("Sedimente");
  await expect(
    retained.getByRole("button", { name: /Șterge filtru/ }),
  ).toHaveCount(0);

  const removeFirst = page.getByRole("button", { name: "Elimină filtrul 1" });
  await edit.click();
  await removeFirst.click();
  await page.getByRole("link", { name: "Renunță", exact: true }).click();
  await expect(retained).toContainText("Sedimente");
  await edit.click();
  await removeFirst.click();
  await removeFirst.click();
  await expect(page.getByLabel("Tip filtru")).toHaveCount(0);
  await page.getByRole("button", { name: "Salvează aparatul" }).click();
  await expect(page.getByRole("status")).toContainText("Aparat actualizat.");
  await expect(retained).toContainText("Niciun filtru.");
  await page.goto("/filtre");
  await expect(customerRows).toHaveCount(1);
  await expect(customerRows).toContainText("Carbon activ");

  await page.goto(customerPath);
  await removed
    .getByRole("button", { name: "Șterge aparat Aparat de șters" })
    .click();
  await page
    .getByRole("dialog", { name: "Ștergi aparatul?" })
    .getByRole("button", { name: "Șterge", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Aparat șters.");
  await expect(removed).toHaveCount(0);
  await expect(retained).toBeVisible();
  await page.goto(appliancePath);
  await expect(
    page.getByRole("heading", { name: "Pagină negăsită", exact: true }),
  ).toBeVisible();
  await page.goto("/filtre");
  await expect(customerRows).toHaveCount(0);

  await page.goto(customerPath);
  const deleteCustomer = page.getByRole("button", {
    name: `Șterge client ${name}`,
  });
  if (testInfo.project.name === "mobile") {
    const mobileActions = page.locator(".customer-action-summary");
    const billing = page.getByRole("link", { name: "Abonament și facturi" });
    await expect(mobileActions).toHaveAccessibleName("Acțiuni client");
    await expect(billing).toBeVisible();
    await expect(deleteCustomer).toHaveCount(0);
    const [moreBox, billingBox] = await Promise.all([
      mobileActions.boundingBox(),
      billing.boundingBox(),
    ]);
    expect(moreBox?.y).toBe(billingBox?.y);
    await mobileActions.click();
    await expect(
      page.getByRole("link", { name: "Editează datele", exact: true }),
    ).toBeVisible();
    await expect(deleteCustomer).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(deleteCustomer).toHaveCount(0);
    await expect(mobileActions).toBeFocused();
    await mobileActions.click();
    await page.screenshot({ path: ".dev/customer-actions-mobile.png" });
  }
  await deleteCustomer.click();
  const customerDialog = page.getByRole("dialog", { name: "Ștergi clientul?" });
  await expect(customerDialog).toContainText(
    "Istoricul și facturile se păstrează.",
  );
  expect(
    await customerDialog.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.left >= 0 && box.right <= window.innerWidth;
    }),
  ).toBe(true);
  await customerDialog
    .getByRole("button", { name: "Șterge", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Client șters.");
  await page.goto(`/clienti?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("Niciun client găsit")).toBeVisible();
  await page.goto(customerPath);
  await expect(
    page.getByRole("heading", { name: "Pagină negăsită", exact: true }),
  ).toBeVisible();
  await page.goto("/filtre");
  await expect(customerRows).toHaveCount(0);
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
  await expect(
    page.getByRole("cell", { name: /team@example.test Echipă/ }).first(),
  ).toBeVisible();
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
